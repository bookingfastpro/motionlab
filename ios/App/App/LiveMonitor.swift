import AVFoundation
import Capacitor
import CoreImage
import Metal
import UIKit
import WebKit

private let badPreview = NSError(domain: "MotionLab.Preview", code: 1)
private func stamp(_ t: Double) -> CMTime { CMTime(seconds: t, preferredTimescale: 60000) }
private func num(_ c: JSObject, _ key: String) -> Double { (c[key] as? NSNumber)?.doubleValue ?? 0 }
private func ink(_ value: String, _ alpha: CGFloat = 1) -> CIColor {
    let rgb = UInt32(value.dropFirst(), radix: 16) ?? 0
    return CIColor(red: CGFloat(rgb >> 16)/255, green: CGFloat((rgb >> 8)&255)/255,
                   blue: CGFloat(rgb&255)/255, alpha: alpha)
}

private struct Visual {
    let id: CMPersistentTrackID
    let orientation: CGAffineTransform
    let image: CIImage?
    let poses: [[CGFloat]]
    let start, end, overlap, fps, cutAt, cutDuration, poseStart: Double
    let transition: String
    let style: JSObject

    init(_ c: JSObject, _ track: CMPersistentTrackID, _ transform: CGAffineTransform, _ fps: Int32,
         still: CIImage? = nil) throws {
        self.fps = Double(fps)
        guard let frames = c["poses"] as? [[NSNumber]], !frames.isEmpty else { throw badPreview }
        poses = frames.map { $0.map { CGFloat($0.doubleValue) } }
        start = num(c,"start")
        end = num(c,"end")
        overlap = num(c,"overlap")
        cutAt = num(c,"cutAt")
        cutDuration = num(c,"cutDuration")
        poseStart = num(c,"poseStart")
        transition = c["transition"] as? String ?? ""
        id = track
        orientation = transform
        style = c
        if let still = still {
            image = still
        } else if let text = c["data"] as? String {
            guard let data = Data(base64Encoded: text), let pic = CIImage(data: data) else { throw badPreview }
            image = pic
        } else { image = nil }
    }

    func draw(_ input: CIImage, _ t: Double, _ size: CGSize) -> CIImage? {
        let height = size.height
        let unit = min(size.width, height) / 1000
        let boundary = cutAt + cutDuration
        let local = cutDuration > 0 ? (t < boundary ? (t+boundary)/2 : t) - poseStart : t-start
        let p = poses[min(poses.count-1, max(0,Int(local*fps+0.0001)))]
        guard p.count == 15, p[0] > 0, abs(p[4]) > 0.0001, abs(p[5]) > 0.0001, p[8] > 0, p[9] > 0 else { return nil }
        // Les poses du montage sont en coordonnées haut-gauche. Core Image part du bas.
        var pic = input.transformed(by: orientation)
        let box = pic.extent
        let rect = CGRect(x:p[6], y:-p[7]-p[9], width:p[8], height:p[9])
        pic = pic.transformed(by: CGAffineTransform(translationX:p[11], y:-p[12]-p[14])
            .scaledBy(x:p[13]/box.width, y:p[14]/box.height).translatedBy(x:-box.minX, y:-box.minY))
        let br = num(style,"brightness"), sat = num(style,"saturation"), contrast = num(style,"contrast")
        if br != 0 { pic = pic.applyingFilter("CIExposureAdjust",parameters:["inputEV":log2(max(0.001,1+br/100))]) }
        if sat != 0 || contrast != 0 {
            pic = pic.applyingFilter("CIColorControls",parameters:["inputSaturation":max(0,1+sat/100),"inputContrast":max(0,1+contrast/100)])
        }
        if num(style,"hue") != 0 { pic = pic.applyingFilter("CIHueAdjust",parameters:["inputAngle":-num(style,"hue")*Double.pi/100]) }
        if num(style,"sepia") != 0 { pic = pic.applyingFilter("CISepiaTone",parameters:["inputIntensity":num(style,"sepia")/100]) }
        if num(style,"blur") > 0 { pic = pic.clampedToExtent().applyingGaussianBlur(sigma:CGFloat(num(style,"blur"))*2*unit) }
        let line = CGFloat(num(style,"line")), shadow = CGFloat(num(style,"shadow"))
        func shape(_ color: CIColor, _ inset: CGFloat = 0) -> CIImage {
            let r = rect.insetBy(dx:inset,dy:inset)
            if p[10] <= 0.5 { return CIImage(color:color).cropped(to:r) }
            return CIFilter(name:"CIRoundedRectangleGenerator",parameters:[
                "inputExtent":CIVector(cgRect:r),"inputRadius":max(0,p[10]-inset),"inputColor":color
            ])?.outputImage?.cropped(to:r) ?? CIImage(color:color).cropped(to:r)
        }
        pic = pic.cropped(to:rect)
        if p[10] > 0.5 || line > 0 {
            let mask = shape(.white, min(line,min(rect.width,rect.height)*0.45))
            let base = line > 0 ? shape(ink(style["stroke"] as? String ?? "#ffffff")) : CIImage(color:ink("#000000",0)).cropped(to:rect)
            pic = pic.applyingFilter("CIBlendWithAlphaMask", parameters:["inputMaskImage":mask,"inputBackgroundImage":base])
        }
        if shadow > 0 {
            let glow = style["glow"] as? String ?? ""
            let shade = shape(glow.isEmpty ? ink("#000000",0.55*shadow) : ink(glow))
                .applyingGaussianBlur(sigma:25*unit*shadow).transformed(by:CGAffineTransform(translationX:0,y:glow.isEmpty ? -18*unit*shadow : 0))
            pic = pic.composited(over:shade)
        }
        let matrix = CGAffineTransform(translationX:p[1],y:height-p[2]).rotated(by:-p[3]).scaledBy(x:p[4],y:p[5])
        return opacity(pic.transformed(by:matrix),p[0])
    }
}

private func opacity(_ image: CIImage, _ a: CGFloat) -> CIImage {
    if a >= 1 { return image }
    return image.applyingFilter("CIColorMatrix",parameters:["inputAVector":CIVector(x:0,y:0,z:0,w:max(0,a))])
}

private final class Slice: NSObject, AVVideoCompositionInstructionProtocol, @unchecked Sendable {
    let timeRange: CMTimeRange
    let layers: [Visual]
    let overlayStart: Int
    let background: CIColor
    let enablePostProcessing = false
    let containsTweening = true
    let passthroughTrackID = kCMPersistentTrackID_Invalid
    var requiredSourceTrackIDs: [NSValue]? { layers.filter { $0.image == nil }.map { NSNumber(value:$0.id) } }
    init(_ range: CMTimeRange, _ layers: [Visual], _ background: CIColor) {
        self.timeRange = range
        let mid = range.start.seconds + range.duration.seconds/2
        if let join = layers.first(where: { mid < $0.cutAt }) {
            let z = num(join.style,"cutZ")
            let outgoing = join.style["cutFrom"] as? String
            var scene = [Visual](), overlays = [Visual]()
            for layer in layers {
                let part = outgoing != nil && (layer.style["group"] as? String) == outgoing
                if mid >= layer.cutAt && !part && num(layer.style,"z") > z {
                    overlays.append(layer)
                } else { scene.append(layer) }
            }
            self.layers = scene + overlays
            overlayStart = scene.count
        } else {
            self.layers = layers
            overlayStart = layers.count
        }
        self.background = background
    }
}

// Un seul passage Core Image sur Metal, sans copie des pixels vers JavaScript.
private final class PreviewRenderer: NSObject, AVVideoCompositing, @unchecked Sendable {
    private let queue = DispatchQueue(label:"motionlab.render",qos:.userInteractive)
    private let gpu: CIContext = {
        if let device = MTLCreateSystemDefaultDevice() { return CIContext(mtlDevice:device,options:[.cacheIntermediates:false]) }
        return CIContext(options:[.cacheIntermediates:false])
    }()
    private let lock = NSLock()
    private var epoch = 0
    private func generation(_ cancel: Bool = false) -> Int {
        lock.lock(); defer { lock.unlock() }
        if cancel { epoch += 1 }
        return epoch
    }
    var sourcePixelBufferAttributes: [String:any Sendable]? {
        [kCVPixelBufferPixelFormatTypeKey as String:[kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,kCVPixelFormatType_420YpCbCr8BiPlanarFullRange,kCVPixelFormatType_32BGRA],
         kCVPixelBufferMetalCompatibilityKey as String:true]
    }
    var requiredPixelBufferAttributesForRenderContext: [String:any Sendable] {
        [kCVPixelBufferPixelFormatTypeKey as String:kCVPixelFormatType_32BGRA,kCVPixelBufferMetalCompatibilityKey as String:true]
    }
    func renderContextChanged(_ newRenderContext: AVVideoCompositionRenderContext) {}
    func cancelAllPendingVideoCompositionRequests() { _ = generation(true) }
    func startRequest(_ request: AVAsynchronousVideoCompositionRequest) {
        let token = generation()
        queue.async { [self] in
            autoreleasepool {
                guard token == generation() else { request.finishCancelledRequest(); return }
                guard let slice = request.videoCompositionInstruction as? Slice,
                      let dst = request.renderContext.newPixelBuffer() else { request.finish(with:badPreview); return }
                let t = request.compositionTime.seconds
                let bounds = CGRect(origin:.zero,size:request.renderContext.size)
                let bg = CIImage(color:slice.background).cropped(to:bounds)
                var output = bg
                var incoming = bg
                var join: Visual?
                func finishJoin() {
                    guard let effect = join else { return }
                    let p = CGFloat(max(0,min(1,1-(effect.cutAt-t)/effect.cutDuration)))
                    output = self.mix(output,incoming.cropped(to:bounds),effect.transition,p,bounds)
                    join = nil
                }
                for (index,l) in slice.layers.enumerated() {
                    if index == slice.overlayStart { finishJoin() }
                    let grouped = t < l.cutAt
                    if grouped { join = l }
                    let source = l.image ?? request.sourceFrame(byTrackID:l.id).map { CIImage(cvPixelBuffer:$0) }
                    guard let source = source else { continue }
                    guard let image = l.draw(source,t,bounds.size) else { continue }
                    if grouped {
                        incoming = image.composited(over:incoming)
                    } else if t < l.start && l.overlap > 0 && l.cutDuration == 0 {
                        let p = CGFloat(max(0,min(1,1-(l.start-t)/l.overlap)))
                        output = self.mix(output,image.composited(over:bg).cropped(to:bounds),l.transition,p,bounds)
                    } else { output = image.composited(over:output) }
                }
                // Tous les cadres et décors du modèle passent ensemble dans un seul effet.
                finishJoin()
                gpu.render(output.cropped(to:bounds),to:dst,bounds:bounds,colorSpace:CGColorSpace(name:CGColorSpace.sRGB))
                request.finish(withComposedVideoFrame:dst)
            }
        }
    }

    private func mix(_ a: CIImage, _ b: CIImage, _ kind: String, _ p: CGFloat, _ r: CGRect) -> CIImage {
        let q = p < 0.5 ? 4*p*p*p : 1-4*(1-p)*(1-p)*(1-p)
        let w = r.width, h = r.height
        func shift(_ img: CIImage,_ x: CGFloat,_ y: CGFloat) -> CIImage {
            img.cropped(to:r).transformed(by:CGAffineTransform(translationX:x*w,y:y*h))
        }
        switch kind {
        case "black","white":
            let color: CIColor = kind == "black" ? .black : .white
            let alpha = pow(1-abs(p*2-1),kind == "white" ? CGFloat(1.5) : CGFloat(1))
            return opacity(CIImage(color:color).cropped(to:r),alpha).composited(over:p < 0.5 ? a : b)
        case "slideLeft": return shift(b,1-q,0).composited(over:shift(a,-q,0))
        case "slideRight": return shift(b,q-1,0).composited(over:shift(a,q,0))
        case "slideUp": return shift(b,0,q-1).composited(over:shift(a,0,q))
        case "slideDown": return shift(b,0,1-q).composited(over:shift(a,0,-q))
        case "wipe": return b.cropped(to:CGRect(x:0,y:0,width:w*q,height:h)).composited(over:a)
        case "circle":
            let radius = hypot(w,h)*q/2
            if radius < 0.1 { return a }
            guard let mask = CIFilter(name:"CIRoundedRectangleGenerator",parameters:[
                "inputExtent":CIVector(cgRect:CGRect(x:w/2-radius,y:h/2-radius,width:2*radius,height:2*radius)),
                "inputRadius":radius,"inputColor":CIColor.white])?.outputImage else { return a }
            return b.applyingFilter("CIBlendWithAlphaMask",parameters:["inputMaskImage":mask,"inputBackgroundImage":a])
        case "zoom":
            let scale = 0.6+0.4*q
            let transform = CGAffineTransform(translationX:w/2,y:h/2).scaledBy(x:scale,y:scale).translatedBy(x:-w/2,y:-h/2)
            return opacity(b.transformed(by:transform),q).composited(over:a)
        case "blur":
            let radius = min(w,h) * (14.0 / 360.0) * (1-abs(2*p-1))
            return (p < 0.5 ? a : b).cropped(to:r).clampedToExtent().applyingGaussianBlur(sigma:radius)
        default: return opacity(b,q).composited(over:a)
        }
    }
}

struct LiveComposition {
    let composition = AVMutableComposition()
    let video: AVMutableVideoComposition?
    let audio = AVMutableAudioMix()
    init(_ plan: JSObject, _ directory: URL, _ token: Progress, exportFPS: Int32? = nil) throws {
        guard let visuals = plan["visual"] as? [JSObject], let sounds = plan["audio"] as? [JSObject],
              let background = plan["background"] as? String else { throw badPreview }
        let length = stamp(num(plan,"length"))
        let fps: Int32 = exportFPS ?? (num(plan,"fps") == 60 ? 60 : 30)
        let comp = composition
        var sources = [String:AVURLAsset]()
        var lanes = [AVMutableCompositionTrack]()
        var params = [CMPersistentTrackID:AVMutableAudioMixInputParameters]()
        var layers = [Visual]()
        var points = Set<Int64>([0,length.value])
        func insert(_ c: JSObject, _ type: AVMediaType) throws -> (AVMutableCompositionTrack,CGAffineTransform) {
            guard !token.isCancelled, let file = c["file"] as? String, file != ".", file != "..",
                  !file.isEmpty, file == (file as NSString).lastPathComponent else { throw badPreview }
            let asset = sources[file] ?? AVURLAsset(url:directory.appendingPathComponent(file),
                options:[AVURLAssetPreferPreciseDurationAndTimingKey:true])
            sources[file] = asset
            guard let src = asset.tracks(withMediaType:type).first else { throw badPreview }
            let start = stamp(num(c,"start"))
            let overlap = stamp(num(c,"overlap"))
            let first = CMTimeSubtract(start,overlap)
            let from = max(num(c,"from"),src.timeRange.start.seconds)
            let to = min(num(c,"to"),CMTimeRangeGetEnd(src.timeRange).seconds)
            guard to > from, first >= .zero, num(c,"speed") > 0 else { throw badPreview }
            let track: AVMutableCompositionTrack
            if let lane = lanes.first(where:{ $0.mediaType == type && CMTimeRangeGetEnd($0.timeRange) <= first }) {
                track = lane
            } else {
                guard let lane = comp.addMutableTrack(withMediaType:type,preferredTrackID:kCMPersistentTrackID_Invalid) else { throw badPreview }
                track = lane
                lanes.append(lane)
            }
            let segment = CMTimeRange(start:stamp(from),duration:stamp(to-from))
            try track.insertTimeRange(segment,of:src,at:first)
            let target = CMTimeSubtract(stamp(num(c,"end")),start)
            if segment.duration != target {
                track.scaleTimeRange(CMTimeRange(start:first,duration:segment.duration),toDuration:target)
            }
            if overlap > .zero {
                // Étaler le début de l'image sur le raccord et sa sortie. La suite
                // retrouve ses repères exacts, sans rejouer le début ni toucher au son.
                let intro = CMTimeMinimum(overlap,target)
                track.scaleTimeRange(CMTimeRange(start:first,duration:intro),toDuration:CMTimeAdd(intro,overlap))
            }
            var orientation = src.preferredTransform
            if exportFPS != nil && type == .video {
                // Les originaux conservent la rotation de la caméra. Le repère
                // de Core Image est inversé en Y, et draw() recentre l'étendue.
                orientation.b = -orientation.b
                orientation.c = -orientation.c
            }
            return (track,orientation)
        }

        for c in visuals.sorted(by:{ num($0,"start")-num($0,"overlap") < num($1,"start")-num($1,"overlap") }) {
            var id = kCMPersistentTrackID_Invalid
            var transform = CGAffineTransform.identity
            var still: CIImage?
            if exportFPS != nil, let file = c["imageFile"] as? String {
                guard !file.isEmpty, file != ".", file != "..", file == (file as NSString).lastPathComponent,
                      let picture = CIImage(contentsOf: directory.appendingPathComponent(file),
                                            options: [.applyOrientationProperty: true]) else { throw badPreview }
                still = picture
            } else if c["data"] == nil {
                let (track,orientation) = try insert(c,.video)
                id = track.trackID
                transform = orientation
            }
            let layer = try Visual(c,id,transform,fps,still:still)
            if layer.cutDuration > 0 { points.insert(stamp(layer.cutAt).value) }
            points.insert(stamp(layer.start-layer.overlap).value)
            points.insert(stamp(layer.end).value)
            layers.append(layer)
        }
        for c in sounds {
            let (track,_) = try insert(c,.audio)
            let input = params[track.trackID] ?? AVMutableAudioMixInputParameters(track:track)
            let volume = Float(num(c,"volume"))
            let fade = num(c,"fadeIn"), out = num(c,"fadeOut"), start = stamp(num(c,"start"))
            if fade > 0 {
                input.setVolumeRamp(fromStartVolume:0,toEndVolume:volume,timeRange:CMTimeRange(start:start,duration:stamp(fade)))
            } else { input.setVolume(volume,at:start) }
            if out > 0 {
                input.setVolumeRamp(fromStartVolume:volume,toEndVolume:0,timeRange:CMTimeRange(start:stamp(num(c,"end")-out),duration:stamp(out)))
            }
            params[track.trackID] = input
        }
        audio.inputParameters = Array(params.values)
        if comp.duration < length { comp.insertEmptyTimeRange(CMTimeRange(start:comp.duration,end:length)) }
        if layers.isEmpty { video = nil; return }
        let output = AVMutableVideoComposition()
        output.customVideoCompositorClass = PreviewRenderer.self
        output.frameDuration = CMTime(value:1,timescale:fps)
        output.renderSize = CGSize(width:num(plan,"width"),height:num(plan,"height"))
        layers.sort { num($0.style,"z") == num($1.style,"z") ? $0.start < $1.start : num($0.style,"z") < num($1.style,"z") }
        let cuts = points.sorted()
        var slices = [Slice]()
        for (lo,hi) in zip(cuts,cuts.dropFirst()) {
            let mid = Double(lo+hi)/120000
            let active = layers.filter { $0.start-$0.overlap <= mid && mid < $0.end }
            let range = CMTimeRange(start:CMTime(value:lo,timescale:60000),duration:CMTime(value:hi-lo,timescale:60000))
            slices.append(Slice(range,active,ink(background)))
        }
        output.instructions = slices
        video = output
    }
}

final class LiveMonitor {
    private let queue = DispatchQueue(label:"motionlab.playback",qos:.userInitiated)
    private var token: Progress?
    private var session = ""
    private var player: AVPlayer?
    private var layer: AVPlayerLayer?
    private var observer: Any?
    private var finished: NSObjectProtocol?
    private var backgroundObserver: NSObjectProtocol?
    private var status: NSKeyValueObservation?
    private var report: ((JSObject)->Void)?
    private var startTime = 0.0
    private var position: JSObject = [:]
    private var volume: Float = 1
    private var stalls = 0
    private var wasRunning = false
    private var preparing = false
    private var revealed = false
    private var drops = 0, events = 0

    func close() {
        token?.cancel()
        token = nil
        status = nil
        if let handle = observer { player?.removeTimeObserver(handle) }
        if let handle = finished { NotificationCenter.default.removeObserver(handle) }
        if let handle = backgroundObserver { NotificationCenter.default.removeObserver(handle) }
        backgroundObserver = nil
        observer = nil
        finished = nil
        if preparing { player?.cancelPendingPrerolls() }
        preparing = false
        player?.pause()
        layer?.removeFromSuperlayer()
        player = nil
        layer = nil
        report = nil
        session = ""
    }

    private func send(_ event: String) {
        let moving = player?.timeControlStatus == .playing
        if wasRunning && player?.timeControlStatus == .waitingToPlayAtSpecifiedRate { stalls += 1 }
        wasRunning = moving
        let now = player?.currentTime().seconds ?? startTime
        if events % 24 == 0 { drops = player?.currentItem?.accessLog()?.events.last?.numberOfDroppedVideoFrames ?? 0 }
        events += 1
        report?(["id":session,"event":event,"time":now.isFinite ? now : startTime,
                 "running":moving,"stalls":stalls,"drops":drops])
    }

    func control(_ id: String, _ action: String, _ box: JSObject?, _ level: Float?) {
        guard id == session else { return }
        if action == "stop" { close(); return }
        if let level = level { volume = min(1,max(0,level)); player?.volume = volume }
        if let box = box { position = box }
        if let surface = layer, let host = surface.superlayer {
            let k = host.bounds.width / max(1,num(position,"viewport"))
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            surface.frame = CGRect(x:num(position,"x")*k,y:num(position,"y")*k,
                                   width:num(position,"width")*k,height:num(position,"height")*k)
            surface.cornerRadius = 8*k
            CATransaction.commit()
        }
    }

    // Au retour de veille, laisser AVFoundation remplir ses tampons avant
    // de démarrer l'horloge. Une ancienne préparation ne peut pas relancer un seek.
    private func startPrepared(_ job: Progress, timeout: Bool) {
        guard token === job, preparing, let av = player else { return }
        preparing = false
        if timeout { av.cancelPendingPrerolls() }
        av.play()
    }

    func open(_ id: String, _ plan: JSObject, _ dir: URL, _ web: WKWebView,
              _ start: Double, _ box: JSObject, _ level: Float, cold: Bool, _ notify: @escaping (JSObject)->Void) {
        close()
        let job = Progress(totalUnitCount:1)
        token = job
        // La vue web peut déjà être suspendue quand iOS verrouille l'écran.
        backgroundObserver = NotificationCenter.default.addObserver(
            forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main
        ) { [weak self] _ in
            guard let self = self, self.token === job else { return }
            self.close()
        }
        session = id
        startTime = start
        position = box
        volume = min(1,max(0,level))
        report = notify
        stalls = 0
        events = 0
        wasRunning = false
        revealed = false
        queue.async { [weak self,weak web] in
            if cold && !job.isCancelled { try? AVAudioSession.sharedInstance().setActive(true) }
            let result = Result { try LiveComposition(plan,dir,job) }
            DispatchQueue.main.async {
                guard let self = self, self.token === job, !job.isCancelled else { return }
                guard let web = web, case .success(let composition) = result else { self.send("error"); self.close(); return }
                let item = AVPlayerItem(asset:composition.composition)
                item.audioMix = composition.audio
                item.videoComposition = composition.video
                let av = AVPlayer(playerItem:item)
                self.player = av
                av.volume = self.volume
                av.automaticallyWaitsToMinimizeStalling = false
                if composition.video != nil {
                    let screen = AVPlayerLayer(player:av)
                    screen.videoGravity = .resize
                    screen.masksToBounds = true
                    screen.backgroundColor = UIColor.black.cgColor
                    web.isOpaque = false
                    web.backgroundColor = .clear
                    web.superview?.backgroundColor = UIColor(red:23/255,green:22/255,blue:29/255,alpha:1)
                    web.scrollView.backgroundColor = .clear
                    web.layer.insertSublayer(screen,at:0)
                    self.layer = screen
                    self.control(id,"layout",nil,nil)
                }
                self.finished = NotificationCenter.default.addObserver(forName:.AVPlayerItemDidPlayToEndTime,object:item,queue:.main) { [weak self] _ in
                    guard let self = self, self.token === job else { return }
                    self.send("end")
                }
                self.status = item.observe(\.status,options:[.initial,.new]) { [weak self] item,_ in
                    DispatchQueue.main.async {
                        guard let self = self, self.token === job else { return }
                        if item.status == .failed { self.send("error"); self.close(); return }
                        guard item.status == .readyToPlay, self.observer == nil else { return }
                        self.observer = av.addPeriodicTimeObserver(forInterval:CMTime(value:1,timescale:12),queue:.main) { [weak self] time in
                            guard let self = self, self.token === job, time.seconds >= start-0.05 else { return }
                            if !self.revealed && (self.layer?.isReadyForDisplay ?? true) {
                                self.revealed = true
                                self.send("ready")
                            } else if self.revealed { self.send("tick") }
                        }
                        av.seek(to:stamp(start),toleranceBefore:.zero,toleranceAfter:.zero) { ok in
                            DispatchQueue.main.async {
                                guard self.token === job else { return }
                                guard ok else { self.send("error"); self.close(); return }
                                guard cold, av.status == .readyToPlay else { av.play(); return }
                                self.preparing = true
                                av.preroll(atRate: 1) { [weak self] _ in
                                    DispatchQueue.main.async { self?.startPrepared(job, timeout: false) }
                                }
                                DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { [weak self] in
                                    self?.startPrepared(job, timeout: true)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
