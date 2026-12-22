import ExpoModulesCore
import AVFoundation
import UIKit
import ImageIO

private let invalid = NSError(domain:"MotionLab",code:1,userInfo:[NSLocalizedDescriptionKey:"Montage ou média illisible"])
private func decode(_ text:String) throws -> JSObject {
    guard let dict = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? JSObject else { throw invalid }
    return dict
}

private final class Movie {
    let source: LiveComposition
    let bitrate: Int
    let clock = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString+".mp4")
    deinit { try? FileManager.default.removeItem(at:clock) }

    init(_ json:String,_ token:Progress) throws {
        var plan = try decode(json)
        bitrate = plan["bitrate"] as? Int ?? 12_000_000
        guard let path = plan["root"] as? String, let dir = URL(string:path), dir.isFileURL,
              let w = plan["width"] as? Int, let h = plan["height"] as? Int,
              let fps = plan["fps"] as? Int, var layers = plan["visual"] as? [JSObject] else { throw invalid }
        let size = CGSize(width:w,height:h)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        for i in layers.indices {
            if token.isCancelled { throw invalid }
            if layers[i]["texture"] == nil, let text = layers[i]["title"] as? String {
                let rgb = UInt32((layers[i]["color"] as? String ?? "#ffffff").dropFirst(),radix:16) ?? 0xffffff
                let color = UIColor(red:CGFloat(rgb>>16)/255,green:CGFloat((rgb>>8)&255)/255,blue:CGFloat(rgb&255)/255,alpha:1)
                let style = NSMutableParagraphStyle()
                style.alignment = .center
                let font = UIFont.boldSystemFont(ofSize:CGFloat(layers[i]["size"] as? Double ?? 40))
                let line = NSAttributedString(string:text,attributes:[.foregroundColor:color,.font:font,.paragraphStyle:style])
                let bounds = line.boundingRect(with:size,options:[.usesLineFragmentOrigin],context:nil)
                layers[i]["data"] = UIGraphicsImageRenderer(size:size,format:format).pngData { _ in
                    line.draw(with:CGRect(x:0,y:(size.height-bounds.height)/2,width:size.width,height:size.height),
                              options:[.usesLineFragmentOrigin],context:nil)
                }.base64EncodedString()
            }
        }
        plan["visual"] = layers
        guard let path = plan["workspace"] as? String, let workspace = URL(string:path), workspace.isFileURL else { throw invalid }
        source = try LiveComposition(plan,dir,token,exportFPS:Int32(fps),workspace:workspace)
        if source.needsClock {
            let comp = source.composition
            let length = comp.duration
            let asset = try makeClock(clock,length)
            guard let src = asset.tracks(withMediaType:.video).first,
                  let lane = comp.addMutableTrack(withMediaType:.video,preferredTrackID:kCMPersistentTrackID_Invalid) else { throw invalid }
            try lane.insertTimeRange(src.timeRange,of:src,at:.zero)
            lane.scaleTimeRange(CMTimeRange(start:.zero,duration:src.timeRange.duration),toDuration:length)
        }
    }
}

private let interruptedKey = ProgressUserInfoKey("motion.interrupted")

// iOS refuse la carte graphique et l'encodeur aux apps en arrière-plan. L'export s'arrête
// alors proprement et l'app le relance au retour. L'écran reste allumé pendant l'encodage.
@MainActor private final class ExportGuard {
    private let token: Progress
    private var task = UIBackgroundTaskIdentifier.invalid
    private var watch: NSObjectProtocol?

    init(_ token: Progress) {
        self.token = token
        UIApplication.shared.isIdleTimerDisabled = true
        task = UIApplication.shared.beginBackgroundTask(withName:"MotionLab export") { [weak self] in
            DispatchQueue.main.async { self?.release() }
        }
        watch = NotificationCenter.default.addObserver(forName:UIApplication.didEnterBackgroundNotification,object:nil,queue:.main) { _ in
            token.setUserInfoObject(true,forKey:interruptedKey)
            token.cancel()
        }
    }
    private func release() {
        guard task != .invalid else { return }
        UIApplication.shared.endBackgroundTask(task)
        task = .invalid
    }
    func end() {
        if let watch { NotificationCenter.default.removeObserver(watch) }
        watch = nil
        UIApplication.shared.isIdleTimerDisabled = false
        release()
    }
}

public final class MotionEngineModule: Module {
    private let layers=LayerStore()
    private let layerQueue=DispatchQueue(label:"motion.native.layers",qos:.userInitiated)
    private let analysis=AnalysisJobs()
    private let processing=DispatchQueue(label:"motion.native.vision",qos:.userInitiated)
    private let exportLock = NSLock()
    private var running: Progress?
    private var exporting: Progress? {
        get { exportLock.lock(); defer { exportLock.unlock() }; return running }
        set { exportLock.lock(); running = newValue; exportLock.unlock() }
    }
    public func definition() -> ModuleDefinition {
        Name("MotionEngine")
        OnCreate {
            // Exports, sons et images temporaires laissés par les sessions précédentes.
            DispatchQueue.global(qos:.utility).async {
                let fm = FileManager.default, limit = Date().addingTimeInterval(-86400)
                let files = (try? fm.contentsOfDirectory(at:fm.temporaryDirectory,includingPropertiesForKeys:[.contentModificationDateKey])) ?? []
                for file in files where ["mp4","pcm","caf"].contains(file.pathExtension) {
                    let date = (try? file.resourceValues(forKeys:[.contentModificationDateKey]))?.contentModificationDate
                    if let date, date < limit { try? fm.removeItem(at:file) }
                }
            }
        }
        AsyncFunction("findLayers") { (keys:[String]) -> [String] in
            self.layers.lookup(keys)
        }.runOnQueue(layerQueue)
        AsyncFunction("keepLayer") { (key:String,name:String,frames:[Int],bytes:Int) -> Bool in
            self.layers.keep(key,name,frames,bytes)
        }.runOnQueue(layerQueue)
        Function("narrators") { () -> [[String:String]] in
            AVSpeechSynthesisVoice.speechVoices().map { ["id":$0.identifier,"label":$0.name,"language":$0.language] }
        }
        AsyncFunction("narrate") { (text:String,voice:String,rate:Double,promise:Promise) in
            DispatchQueue.main.async {
                Narration().start(text,voice,rate) { result in
                    switch result {
                    case .success(let url): promise.resolve(url.absoluteString)
                    case .failure(let error): promise.reject("VOICE",error.localizedDescription)
                    }
                }
            }
        }
        Function("analysisProgress") { (id:String) -> Double in
            self.analysis.get(id)?.fractionCompleted ?? 0
        }
        Function("cancelAnalysis") { (id:String) -> Void in self.analysis.get(id)?.cancel() }
        AsyncFunction("trackSubject") { (id:String,uri:String,from:Double,to:Double,box:[Double],promise:Promise) in
            let jobs=self.analysis, token=jobs.start(id)
            self.processing.async {
                defer { jobs.finish(id) }
                do { promise.resolve(try subjectPath(uri,from,to,box,token)) }
                catch { promise.reject("TRACK",error.localizedDescription) }
            }
        }
        AsyncFunction("analyze") { (id:String,uri:String,task:String,from:Double,to:Double,photo:Bool,promise:Promise) in
            let jobs=self.analysis, token=jobs.start(id)
            self.processing.async {
                defer { jobs.finish(id) }
                do { promise.resolve(try analyzeFrames(uri,task,from,to,photo,token)) }
                catch { promise.reject("VISION",error.localizedDescription) }
            }
        }
        AsyncFunction("retime") { (id:String,uri:String,dir:String,range:[Double],optical:Bool,promise:Promise) in
            guard range.count==4 else { promise.reject("RETIME","Durée invalide."); return }
            let jobs=self.analysis, token=jobs.start(id)
            self.processing.async {
                defer { jobs.finish(id) }
                do { promise.resolve(try retimeFrames(uri,dir,range[0],range[1],range[2],Int(range[3]),optical,token)) }
                catch { promise.reject("RETIME",error.localizedDescription) }
            }
        }
        AsyncFunction("proxy") { (uri:String, cacheUri:String, name:String, fps:Int) throws in
            guard let url = URL(string:uri), url.isFileURL, let folder = URL(string:cacheUri), folder.isFileURL,
                  name.hasPrefix("source-preview-"), (name as NSString).lastPathComponent == name,
                  fps == 30 || fps == 60 else { throw invalid }
            let asset = AVURLAsset(url:url)
            guard let track = asset.tracks(withMediaType:.video).first else { throw invalid }
            // L'export est prioritaire : pas deux encodages 4K en même temps.
            while self.exporting != nil { Thread.sleep(forTimeInterval:0.5) }
            try fastProxy(asset:asset,track:track,dest:folder.appendingPathComponent(name),
                          maxSide:1280,srcPath:uri,fps:fps)
        }.runOnQueue(DispatchQueue(label:"motion.native.proxies",qos:.utility))
        Function("progress") { [weak self] () -> Float in Float(self?.exporting?.fractionCompleted ?? 0) }
        Function("cancel") { [weak self] in self?.exporting?.cancel() }
        // Mode Image : sujet détouré (PNG transparent), voir Cutout.swift
        AsyncFunction("cutout") { (uri:String) throws -> String in
            guard let url = URL(string:uri), url.isFileURL else { throw invalid }
            return try cutoutSubject(url).absoluteString
        }.runOnQueue(DispatchQueue(label:"motion.native.cutout",qos:.userInitiated))
        AsyncFunction("photo") { (uri:String) throws -> [String:Any] in
            guard let url = URL(string:uri), url.isFileURL,
                  let image = CGImageSourceCreateWithURL(url as CFURL,nil),
                  let pic = CGImageSourceCreateThumbnailAtIndex(image,0,[
                    kCGImageSourceCreateThumbnailFromImageAlways:true,
                    kCGImageSourceThumbnailMaxPixelSize:420,
                    kCGImageSourceCreateThumbnailWithTransform:true] as CFDictionary),
                  let data = UIImage(cgImage:pic).jpegData(compressionQuality:0.8) else { throw invalid }
            return ["thumb":"data:image/jpeg;base64,"+data.base64EncodedString(),"width":pic.width,"height":pic.height]
        }
        AsyncFunction("pcm") { (uri:String,from:Double,to:Double,rate:Int) throws -> String in
            guard let url = URL(string:uri), url.isFileURL, [16000,48000].contains(rate), to > from else { throw invalid }
            let asset = AVURLAsset(url:url)
            guard let track = asset.tracks(withMediaType:.audio).first else { throw invalid }
            let reader = try AVAssetReader(asset:asset)
            reader.timeRange = CMTimeRange(start:CMTime(seconds:from,preferredTimescale:60000),end:CMTime(seconds:to,preferredTimescale:60000))
            let stream = AVAssetReaderTrackOutput(track:track,outputSettings:[
                AVFormatIDKey:kAudioFormatLinearPCM, AVSampleRateKey:rate, AVNumberOfChannelsKey:1,
                AVLinearPCMBitDepthKey:16,AVLinearPCMIsFloatKey:false,AVLinearPCMIsBigEndianKey:false,
                AVLinearPCMIsNonInterleaved:false])
            guard reader.canAdd(stream) else { throw invalid }
            reader.add(stream)
            guard reader.startReading() else { throw reader.error ?? invalid }
            let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString+".pcm")
            guard FileManager.default.createFile(atPath:file.path,contents:nil) else { throw invalid }
            var complete = false
            defer { if !complete { try? FileManager.default.removeItem(at:file) } }
            let output = try FileHandle(forWritingTo:file)
            defer { try? output.close() }
            while let sample = stream.copyNextSampleBuffer() {
                guard let block = CMSampleBufferGetDataBuffer(sample) else { throw invalid }
                let size = CMBlockBufferGetDataLength(block)
                if size == 0 { continue }
                var bytes = Data(count:size)
                let status = bytes.withUnsafeMutableBytes { raw in
                    CMBlockBufferCopyDataBytes(block,atOffset:0,dataLength:size,destination:raw.baseAddress!)
                }
                guard status == noErr else { throw invalid }
                try output.write(contentsOf:bytes)
            }
            guard reader.status == .completed else { throw reader.error ?? invalid }
            complete = true
            return file.absoluteString
        }.runOnQueue(DispatchQueue(label:"motion.native.pcm",qos:.utility))
        // Une seule image à la position source. Indépendant du décodeur de lecture.
        AsyncFunction("still") { (uri:String, seconds:Double, side:Int) throws -> String in
            guard let url = URL(string:uri), url.isFileURL, seconds.isFinite else { throw invalid }
            let asset = AVURLAsset(url:url)
            let generator = AVAssetImageGenerator(asset:asset)
            let limit = CGFloat(min(1280,max(128,side)))
            generator.maximumSize = CGSize(width:limit,height:limit)
            generator.appliesPreferredTrackTransform = true
            generator.requestedTimeToleranceBefore = CMTime(value:1,timescale:30)
            generator.requestedTimeToleranceAfter = .zero
            let time = CMTime(seconds:max(0,seconds),preferredTimescale:60000)
            guard let image = try? generator.copyCGImage(at:time,actualTime:nil),
                  let data = UIImage(cgImage:image).jpegData(compressionQuality:0.88) else { throw invalid }
            return "data:image/jpeg;base64,"+data.base64EncodedString()
        }.runOnQueue(DispatchQueue(label:"motion.native.still",qos:.userInitiated))
        // Image figée : pleine définition, à l'instant exact, dans un fichier à importer.
        AsyncFunction("frame") { (uri:String, seconds:Double) throws -> String in
            guard let url = URL(string:uri), url.isFileURL, seconds.isFinite else { throw invalid }
            let generator = AVAssetImageGenerator(asset:AVURLAsset(url:url,options:[AVURLAssetPreferPreciseDurationAndTimingKey:true]))
            generator.appliesPreferredTrackTransform = true
            generator.requestedTimeToleranceBefore = .zero
            generator.requestedTimeToleranceAfter = .zero
            let time = CMTime(seconds:max(0,seconds),preferredTimescale:60000)
            var image = try? generator.copyCGImage(at:time,actualTime:nil)
            if image == nil {
                generator.requestedTimeToleranceBefore = CMTime(value:1,timescale:5)
                image = try? generator.copyCGImage(at:time,actualTime:nil)
            }
            guard let image, let data = UIImage(cgImage:image).jpegData(compressionQuality:0.96) else { throw invalid }
            let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString+".jpg")
            try data.write(to:file)
            return file.absoluteString
        }.runOnQueue(DispatchQueue(label:"motion.native.frame",qos:.userInitiated))
        AsyncFunction("probe") { (uri:String) throws -> [String:Any] in
            guard let url = URL(string:uri), url.isFileURL else { throw invalid }
            let asset = AVURLAsset(url:url)
            let video = asset.tracks(withMediaType:.video).first
            let size = video.map { $0.naturalSize.applying($0.preferredTransform) } ?? .zero
            guard asset.duration.seconds.isFinite else { throw invalid }
            var result: [String:Any] = ["duration":asset.duration.seconds,"hasAudio":!asset.tracks(withMediaType:.audio).isEmpty,
                    "fps":video?.nominalFrameRate ?? 0,"width":abs(size.width),"height":abs(size.height)]
            if video != nil {
                let generator = AVAssetImageGenerator(asset:asset)
                generator.appliesPreferredTrackTransform = true
                generator.maximumSize = CGSize(width:320,height:320)
                let at = CMTime(seconds:min(0.35,asset.duration.seconds/3),preferredTimescale:600)
                if let pic = (try? generator.copyCGImage(at:at,actualTime:nil)) ?? (try? generator.copyCGImage(at:.zero,actualTime:nil)),
                   let data = UIImage(cgImage:pic).jpegData(compressionQuality:0.72) {
                    result["thumb"] = "data:image/jpeg;base64,"+data.base64EncodedString()
                }
            }
            return result
        }.runOnQueue(DispatchQueue(label:"motion.native.probe",qos:.userInitiated))
        AsyncFunction("render") { [weak self] (plan:String,promise:Promise) in
            let token = Progress(totalUnitCount:1000)
            self?.exporting = token
            DispatchQueue.main.async {
                guard UIApplication.shared.applicationState != .background else {
                    if self?.exporting === token { self?.exporting = nil }
                    promise.reject("INTERRUPTED","Export interrompu en arrière-plan.")
                    return
                }
                let shield = ExportGuard(token)
                DispatchQueue.global(qos:.userInitiated).async {
                    defer {
                        if self?.exporting === token { self?.exporting = nil }
                        DispatchQueue.main.async { shield.end() }
                    }
                    let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString+".mp4")
                    do {
                        let movie = try Movie(plan,token)
                        try withExtendedLifetime(movie) {
                            try encodeMP4(movie.source,file,token,movie.bitrate)
                        }
                        promise.resolve(file.absoluteString)
                    } catch {
                        try? FileManager.default.removeItem(at:file)
                        let left = token.userInfo[interruptedKey] != nil
                        promise.reject(left ? "INTERRUPTED" : "EXPORT",left ? "Export interrompu en arrière-plan." : error.localizedDescription)
                    }
                }
            }
        }
        View(Monitor.self) {
            Events("onTick","onFailure","onDisplay")
            Prop("plan") { (view:Monitor,value:String) in view.load(value) }
            Prop("command") { (view:Monitor,value:String) in view.control(value) }
        }
    }
}

private final class Monitor: ExpoView {
    let onTick = EventDispatcher()
    let onFailure = EventDispatcher()
    let onDisplay = EventDispatcher()
    private var display:NSKeyValueObservation?
    private let av = AVPlayer()
    private let screen = AVPlayerLayer()
    private let queue = DispatchQueue(label:"motion.native.prepare",qos:.userInitiated)
    private var movie:Movie?
    private var job:Progress?
    private var tick:Any?
    private var end:NSObjectProtocol?
    private var status:NSKeyValueObservation?
    private var position = 0.0
    private var seeking = false
    private var request = 0
    private var playing = false
    // Vrai entre une modification du montage et l'arrivée de sa nouvelle version.
    private var loading = false
    private var announce = false

    required init(appContext:AppContext? = nil) {
        super.init(appContext:appContext)
        display = screen.observe(\.isReadyForDisplay,options:[.new]) { [weak self] screen,_ in
            if screen.isReadyForDisplay {
                DispatchQueue.main.async { self?.onDisplay([:]) }
            }
        }
        screen.player = av
        screen.videoGravity = .resize
        layer.addSublayer(screen)
        tick = av.addPeriodicTimeObserver(forInterval:CMTime(value:1,timescale:30),queue:.main) { [weak self] time in
            guard let self, self.playing, self.av.rate>0, time.seconds.isFinite else { return }
            self.position = time.seconds
            self.onTick(["time":time.seconds])
        }
    }
    override func layoutSubviews(){
        super.layoutSubviews()
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        screen.frame = bounds
        CATransaction.commit()
    }
    deinit {
        job?.cancel()
        if let tick { av.removeTimeObserver(tick) }
        if let end { NotificationCenter.default.removeObserver(end) }
        av.pause()
    }
    func control(_ raw:String){
        guard let cmd = try? decode(raw) else { return }
        playing = cmd["play"] as? Bool ?? false
        position = cmd["time"] as? Double ?? 0
        apply()
    }
    private func apply(){
        request += 1
        guard !loading, !seeking else { return }
        guard let item = av.currentItem else { return }
        let current = request
        seeking = true
        av.pause()
        let t = CMTime(seconds:position,preferredTimescale:60000)
        av.seek(to:t,toleranceBefore:.zero,toleranceAfter:.zero) { [weak self] done in
            DispatchQueue.main.async {
                // Réponse d'un montage déjà remplacé : la recherche en cours n'est pas la sienne.
                guard let self, self.av.currentItem === item else { return }
                self.seeking = false
                if self.loading { return }
                if current != self.request { self.apply(); return }
                if self.announce {
                    self.announce = false
                    self.onDisplay(["updated":true])
                }
                if done && self.playing { self.av.play() }
            }
        }
    }
    func load(_ plan:String){
        job?.cancel()
        av.pause()
        // L'image affichée reste en place pendant la préparation, sans passage au noir.
        loading = true
        let token = Progress(totalUnitCount:1)
        job = token
        queue.async { [weak self] in
            guard !token.isCancelled else { return }
            let result = Result { try Movie(plan,token) }
            DispatchQueue.main.async {
                guard let self, !token.isCancelled else { return }
                self.loading = false
                self.seeking = false
                self.status = nil
                if let end = self.end { NotificationCenter.default.removeObserver(end) }
                self.end = nil
                do {
                    let movie = try result.get()
                    let item = AVPlayerItem(asset:movie.source.composition)
                    item.audioMix = movie.source.audio
                    item.videoComposition = movie.source.video
                    self.status = item.observe(\.status,options:[.new]) { [weak self] item,_ in
                        if item.status == .failed { self?.onFailure(["message":item.error?.localizedDescription ?? "Lecture impossible"]) }
                    }
                    self.end = NotificationCenter.default.addObserver(forName:.AVPlayerItemDidPlayToEndTime,object:item,queue:.main) { [weak self] _ in
                        self?.playing = false
                        self?.onTick(["ended":true,"time":item.duration.seconds])
                    }
                    self.av.replaceCurrentItem(with:item)
                    self.movie = movie
                    self.announce = true
                    self.apply()
                } catch {
                    self.av.replaceCurrentItem(with:nil)
                    self.movie = nil
                    self.onFailure(["message":error.localizedDescription])
                }
            }
        }
    }
}
