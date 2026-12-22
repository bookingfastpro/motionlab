import AVFoundation
import CoreImage
import CryptoKit
import Metal
import Vision
import UIKit
import ImageIO

func toolError(_ text: String) -> NSError {
    NSError(domain:"MotionLab.Vision",code:1,userInfo:[NSLocalizedDescriptionKey:text])
}

// Les appels se font sur une file dédiée. Un réglage abandonné n'annule pas
// celui du clip suivant, même si les deux préparations se chevauchent.
final class AnalysisJobs {
    private let lock = NSLock()
    private var jobs: [String:Progress] = [:]
    func start(_ id: String) -> Progress {
        lock.lock(); defer { lock.unlock() }
        let job = Progress(totalUnitCount:1000)
        jobs[id] = job
        return job
    }
    func get(_ id: String) -> Progress? {
        lock.lock(); defer { lock.unlock() }
        return jobs[id]
    }
    func finish(_ id: String) {
        lock.lock(); defer { lock.unlock() }
        jobs[id] = nil
    }
}

// Vision reçoit des rectangles orientés, avec origine en bas à gauche.
func subjectPath(_ uri:String,_ from:Double,_ to:Double,_ box:[Double],_ token:Progress) throws -> [[Double]] {
    guard let url = URL(string:uri), url.isFileURL, from >= 0, to > from, box.count == 4,
          box.allSatisfy({ $0.isFinite && $0 >= 0 && $0 <= 1 }), box[2]>0, box[3]>0 else {
        throw toolError("Sélection invalide.")
    }
    let asset = AVURLAsset(url:url)
    guard let track = asset.tracks(withMediaType:.video).first else { throw toolError("Vidéo introuvable.") }
    let m = track.preferredTransform
    let orientation:CGImagePropertyOrientation
    if abs(m.b)>abs(m.a) {
        orientation = m.b>0 ? (m.c<0 ? .right : .leftMirrored) : (m.c>0 ? .left : .rightMirrored)
    } else {
        orientation = m.a>0 ? (m.d>0 ? .up : .downMirrored) : (m.d<0 ? .down : .upMirrored)
    }
    let reader = try AVAssetReader(asset:asset)
    let output = AVAssetReaderTrackOutput(track:track,outputSettings:[
        kCVPixelBufferPixelFormatTypeKey as String:kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange])
    output.alwaysCopiesSampleData = false
    guard reader.canAdd(output) else { throw toolError("Décodage indisponible.") }
    reader.add(output)
    reader.timeRange = CMTimeRange(start:CMTime(seconds:from,preferredTimescale:60000),
                                   end:CMTime(seconds:to,preferredTimescale:60000))
    guard reader.startReading() else { throw reader.error ?? toolError("Vidéo illisible.") }
    defer { reader.cancelReading() }
    let seed = CGRect(x:box[0],y:max(0,1-box[1]-box[3]),width:box[2],height:box[3])
    let request = VNTrackObjectRequest(detectedObjectObservation:VNDetectedObjectObservation(boundingBox:seed))
    request.trackingLevel = .accurate
    let handler = VNSequenceRequestHandler()
    var rows = [[Double]]()
    var lost = false
    while !lost, let frame = output.copyNextSampleBuffer() {
        try check(token)
        try autoreleasepool {
            let t = CMSampleBufferGetPresentationTimeStamp(frame).seconds
            guard t.isFinite, (t < to), t > (rows.last?.first ?? -1) else { return }
            guard let buffer = CMSampleBufferGetImageBuffer(frame) else { throw toolError("Image illisible.") }
            try handler.perform([request],on:buffer,orientation:orientation)
            guard let object = request.results?.first as? VNDetectedObjectObservation,
                  object.confidence >= 0.4 else { lost = true; return }
            let b = object.boundingBox
            let x = Double(b.midX), y = 1-Double(b.midY)
            guard (0...1).contains(x), (0...1).contains(y) else { lost = true; return }
            if let last = rows.last, hypot(x-last[1],y-last[2]) > 0.25 { lost = true; return }
            let scale = sqrt(Double((b.width*b.height)/(seed.width*seed.height)))
            rows.append([rows.isEmpty ? from : t,x,y,scale])
            request.inputObservation = object
            token.completedUnitCount = Int64(max(0,min(1000,1000*(t-from)/(to-from))))
        }
    }
    if let error = reader.error { throw error }
    return rows
}

private func check(_ token: Progress) throws {
    if token.isCancelled { throw toolError("Analyse annulée.") }
}

func analyzeFrames(_ uri:String, _ task:String, _ from:Double, _ to:Double, _ photo:Bool, _ token:Progress) throws -> [[Double]] {
    guard let file=URL(string:uri), file.isFileURL, from.isFinite, to.isFinite, to>from else { throw toolError("Durée invalide.") }
    if task == "stabilize" { return try cameraPath(file,from,to,token) }
    guard task == "face" else { throw toolError("Analyse inconnue.") }
    let step = 0.4
    let count = photo ? 1 : max(1,Int(ceil((to-from)/step)))
    let generator = AVAssetImageGenerator(asset:AVURLAsset(url:file))
    let side:CGFloat = 640
    generator.maximumSize=CGSize(width:side,height:side)
    generator.appliesPreferredTrackTransform=true
    generator.requestedTimeToleranceBefore=CMTime(seconds:step*0.49,preferredTimescale:60000)
    generator.requestedTimeToleranceAfter=CMTime(seconds:step*0.49,preferredTimescale:60000)
    var result=[[Double]]()
    for i in 0..<count {
        try check(token)
        try autoreleasepool {
            let time = from + step*Double(i)
            let image:CGImage
            if photo {
                guard let src=CGImageSourceCreateWithURL(file as CFURL,nil),
                      let pic=CGImageSourceCreateThumbnailAtIndex(src,0,[
                        kCGImageSourceCreateThumbnailFromImageAlways:true,
                        kCGImageSourceCreateThumbnailWithTransform:true,
                        kCGImageSourceThumbnailMaxPixelSize:640] as CFDictionary) else { throw toolError("Photo illisible.") }
                image=pic
            } else {
                image=try generator.copyCGImage(at:CMTime(seconds:time,preferredTimescale:60000),actualTime:nil)
            }
            do {
                let detect=VNDetectFaceRectanglesRequest()
                try VNImageRequestHandler(cgImage:image,options:[:]).perform([detect])
                let boxes=(detect.results ?? []).map { $0.boundingBox }
                if let b=boxes.max(by:{ a,b in a.width * a.height < b.width * b.height }) {
                    result.append([time,Double(b.midX),1-Double(b.midY)])
                } else { result.append([time]) }
            }
            token.completedUnitCount=Int64((i+1)*1000/count)
        }
    }
    return result
}

// Le réseau de Vision travaille sur une paire réduite. Le rééchantillonnage
// Metal conserve la définition des rushs et utilise les deux sens du flux.
private let interpolationShader = """
#include <metal_stdlib>
using namespace metal;
kernel void motionInterpolate(texture2d<float, access::sample> a [[texture(0)]],
    texture2d<float, access::sample> b [[texture(1)]],
    texture2d<float, access::sample> forwardMap [[texture(2)]],
    texture2d<float, access::sample> reverseMap [[texture(3)]],
    texture2d<float, access::write> result [[texture(4)]],
    constant float2 &params [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
    if(xy.x>=result.get_width() || xy.y>=result.get_height()) return;
    constexpr sampler lin(coord::normalized, address::clamp_to_edge, filter::linear);
    float2 uv=(float2(xy)+0.5)/float2(result.get_width(),result.get_height());
    float t=params.x;
    float2 u=uv,v=uv;
    float weight=t;
    if(params.y>0.5){
        constexpr sampler point(coord::normalized, address::clamp_to_edge, filter::nearest);
        float2 dim=float2(forwardMap.get_width(),forwardMap.get_height());
        for(int i=0;i<2;++i){
            u=uv-t*forwardMap.sample(point,u).xy/dim;
            v=uv-(1.0-t)*reverseMap.sample(point,v).xy/dim;
        }
        float error=length(forwardMap.sample(point,u).xy+reverseMap.sample(point,v).xy);
        weight=mix(t,step(0.5,t),smoothstep(2.0,8.0,error));
        if(!all(isfinite(u)) || !all(isfinite(v)) || !isfinite(weight)){
            u=uv; v=uv; weight=t;
        }
    }
    result.write(mix(a.sample(lin,u),b.sample(lin,v),weight),xy);
}
"""

private final class Interpolator {
    let device:MTLDevice
    let queue:MTLCommandQueue
    let kernel:MTLComputePipelineState
    let cache:CVMetalTextureCache
    let context:CIContext
    var forward:MTLTexture?
    var reverse:MTLTexture?
    init() throws {
        guard let gpu=MTLCreateSystemDefaultDevice(), let commands=gpu.makeCommandQueue() else { throw toolError("Metal indisponible.") }
        let library=try gpu.makeLibrary(source:interpolationShader,options:nil)
        var storage:CVMetalTextureCache?
        guard let fn=library.makeFunction(name:"motionInterpolate"),
              CVMetalTextureCacheCreate(nil,nil,gpu,nil,&storage)==kCVReturnSuccess, let storage else { throw toolError("Impossible de préparer Metal.") }
        device=gpu; queue=commands; cache=storage
        kernel=try gpu.makeComputePipelineState(function:fn)
        context=CIContext(mtlDevice:gpu,options:[.cacheIntermediates:false])
    }
    func reduced(_ source:CVPixelBuffer) throws -> CVPixelBuffer {
        let w=CVPixelBufferGetWidth(source), h=CVPixelBufferGetHeight(source)
        let ratio=min(1.0,768.0/Double(max(w,h)))
        if ratio==1 { return source }
        let width=Int(Double(w)*ratio)/2*2, height=Int(Double(h)*ratio)/2*2
        var tmp:CVPixelBuffer?
        let attrs=[kCVPixelBufferMetalCompatibilityKey as String:true] as CFDictionary
        guard CVPixelBufferCreate(nil,width,height,kCVPixelFormatType_32BGRA,attrs,&tmp)==kCVReturnSuccess,let tmp else { throw toolError("Mémoire insuffisante pour le flux.") }
        let scale=CGAffineTransform(scaleX:CGFloat(width)/CGFloat(w),y:CGFloat(height)/CGFloat(h))
        context.render(CIImage(cvPixelBuffer:source).transformed(by:scale),to:tmp)
        return tmp
    }
    func vectors(_ a:CVPixelBuffer,_ b:CVPixelBuffer) throws -> MTLTexture {
        try autoreleasepool {
            let req=VNGenerateOpticalFlowRequest(targetedCVPixelBuffer:b,options:[:])
            req.computationAccuracy = .medium
            req.outputPixelFormat=kCVPixelFormatType_TwoComponent32Float
            try VNImageRequestHandler(cvPixelBuffer:a,options:[:]).perform([req])
            guard let map=req.results?.first?.pixelBuffer else { throw toolError("Flux indisponible. Essaie le fondu d’images.") }
            let w=CVPixelBufferGetWidth(map),h=CVPixelBufferGetHeight(map)
            let spec=MTLTextureDescriptor.texture2DDescriptor(pixelFormat:.rg32Float,width:w,height:h,mipmapped:false)
            spec.storageMode = .shared
            spec.usage = .shaderRead
            guard let texture=device.makeTexture(descriptor:spec) else { throw toolError("Carte de mouvement indisponible.") }
            guard CVPixelBufferGetPixelFormatType(map)==kCVPixelFormatType_TwoComponent32Float,
                  CVPixelBufferLockBaseAddress(map,.readOnly)==kCVReturnSuccess else { throw toolError("Format du flux incompatible.") }
            defer { CVPixelBufferUnlockBaseAddress(map,.readOnly) }
            guard let data=CVPixelBufferGetBaseAddress(map) else { throw toolError("Carte de mouvement vide.") }
            texture.replace(region:MTLRegionMake2D(0,0,w,h),mipmapLevel:0,withBytes:data,bytesPerRow:CVPixelBufferGetBytesPerRow(map))
            return texture
        }
    }
    func texture(_ buffer:CVPixelBuffer) throws -> CVMetalTexture {
        var wrapped:CVMetalTexture?
        guard CVMetalTextureCacheCreateTextureFromImage(nil,cache,buffer,nil,.bgra8Unorm,CVPixelBufferGetWidth(buffer),
                CVPixelBufferGetHeight(buffer),0,&wrapped)==kCVReturnSuccess, let wrapped else { throw toolError("Image incompatible avec Metal.") }
        return wrapped
    }
    func render(_ a:CVPixelBuffer,_ b:CVPixelBuffer,_ t:Double,_ optical:Bool,_ dst:CVPixelBuffer) throws {
        if optical && forward==nil {
            let left=try reduced(a),right=try reduced(b)
            forward=try vectors(left,right)
            reverse=try vectors(right,left)
        }
        let inputA=try texture(a),inputB=try texture(b),output=try texture(dst)
        defer { withExtendedLifetime((inputA,inputB,output)) {} }
        guard let cmd=queue.makeCommandBuffer(),let encoder=cmd.makeComputeCommandEncoder(),
              let left=CVMetalTextureGetTexture(inputA),let right=CVMetalTextureGetTexture(inputB),
              let target=CVMetalTextureGetTexture(output) else { throw toolError("Impossible de préparer l’interpolation.") }
        var values=SIMD2<Float>(Float(t),optical ? 1:0)
        encoder.setComputePipelineState(kernel)
        encoder.setTexture(left,index:0);encoder.setTexture(right,index:1)
        encoder.setTexture(forward ?? left,index:2);encoder.setTexture(reverse ?? right,index:3)
        encoder.setTexture(target,index:4)
        encoder.setBytes(&values,length:MemoryLayout<SIMD2<Float>>.stride,index:0)
        let grid=MTLSize(width:target.width,height:target.height,depth:1)
        encoder.dispatchThreadgroups(MTLSize(width:(grid.width+15)/16,height:(grid.height+15)/16,depth:1),
            threadsPerThreadgroup:MTLSize(width:16,height:16,depth:1))
        encoder.endEncoding()
        cmd.commit();cmd.waitUntilCompleted()
        if let error=cmd.error { throw error }
    }
}

// Calcul hors lecture, deux images source en mémoire. La piste audio reste
// dans le plan original pour conserver le mix, les coupes et les fondus.
func retimeFrames(_ uri:String,_ dir:String,_ from:Double,_ to:Double,_ speed:Double,_ fps:Int,_ optical:Bool,_ job:Progress) throws -> String {
    guard let file=URL(string:uri),file.isFileURL,let folder=URL(string:dir),folder.isFileURL,
          from.isFinite,to.isFinite,to>from,from>=0,speed>=0.25,speed<1,(24...120).contains(fps) else { throw toolError("Paramètres de ralenti invalides.") }
    let source=AVURLAsset(url:file)
    guard let track=source.tracks(withMediaType:.video).first else { throw toolError("Piste vidéo absente.") }
    let bytes=try file.resourceValues(forKeys:[.fileSizeKey]).fileSize ?? 0
    let identity="v1|\(file.lastPathComponent)|\(bytes)|\(from)|\(to)|\(speed)|\(fps)|\(optical)"
    let key=SHA256.hash(data:Data(identity.utf8)).map{ String(format:"%02x",$0) }.joined()
    let name="source-retime-"+key+".mp4"
    let output=folder.appendingPathComponent(name)
    if FileManager.default.fileExists(atPath:output.path) { return name }
    let temp=folder.appendingPathComponent(UUID().uuidString+".mp4")
    let reader=try AVAssetReader(asset:source)
    let stream=AVAssetReaderTrackOutput(track:track,outputSettings:[
        kCVPixelBufferPixelFormatTypeKey as String:Int(kCVPixelFormatType_32BGRA),
        kCVPixelBufferMetalCompatibilityKey as String:true,
        kCVPixelBufferIOSurfacePropertiesKey as String:[String:Any]()])
    stream.alwaysCopiesSampleData=false
    guard reader.canAdd(stream) else { throw toolError("Décodage indisponible.") }
    let preroll=max(0,from-0.15)
    reader.timeRange=CMTimeRange(start:CMTime(seconds:preroll,preferredTimescale:60000),
        end:CMTime(seconds:to,preferredTimescale:60000))
    reader.add(stream)
    let writer=try AVAssetWriter(outputURL:temp,fileType:.mp4)
    defer {
        if reader.status == .reading { reader.cancelReading() }
        if writer.status == .writing { writer.cancelWriting() }
        try? FileManager.default.removeItem(at:temp)
    }
    guard reader.startReading() else { throw reader.error ?? toolError("Décodage impossible.") }
    func next() throws -> (Double,CVPixelBuffer)? {
        guard let sample=stream.copyNextSampleBuffer() else {
            if let error=reader.error { throw error }
            return nil
        }
        guard let image=CMSampleBufferGetImageBuffer(sample) else { throw toolError("Image vidéo illisible.") }
        return (CMSampleBufferGetPresentationTimeStamp(sample).seconds,image)
    }
    guard var first=try next() else { throw toolError("Extrait vide.") }
    let w=CVPixelBufferGetWidth(first.1),h=CVPixelBufferGetHeight(first.1)
    var selected:AVAssetWriterInput?
    for codec in [AVVideoCodecType.hevc,.h264] {
        let config:[String:Any]=[AVVideoCodecKey:codec,AVVideoWidthKey:w,AVVideoHeightKey:h,
            AVVideoCompressionPropertiesKey:[AVVideoAverageBitRateKey:min(100000000,max(6000000,w*h*fps/6)),
                AVVideoExpectedSourceFrameRateKey:fps,AVVideoMaxKeyFrameIntervalKey:max(10,fps/2)]]
        if writer.canApply(outputSettings:config,forMediaType:.video) {
            selected=AVAssetWriterInput(mediaType:.video,outputSettings:config)
            break
        }
    }
    guard let lane=selected,writer.canAdd(lane) else { throw toolError("Définition incompatible avec l’encodeur.") }
    lane.transform=track.preferredTransform
    let adaptor=AVAssetWriterInputPixelBufferAdaptor(assetWriterInput:lane,sourcePixelBufferAttributes:[
        kCVPixelBufferPixelFormatTypeKey as String:Int(kCVPixelFormatType_32BGRA),
        kCVPixelBufferMetalCompatibilityKey as String:true,
        kCVPixelBufferWidthKey as String:w,kCVPixelBufferHeightKey as String:h,
        kCVPixelBufferIOSurfacePropertiesKey as String:[String:Any]()])
    writer.add(lane)
    guard writer.startWriting() else { throw writer.error ?? toolError("Encodage indisponible.") }
    writer.startSession(atSourceTime:.zero)
    let interpolator=try Interpolator()
    let duration=(to-from)/speed
    let total=max(1,Int(ceil(duration*Double(fps)-0.000001)))
    var second=try next()
    for i in 0..<total {
        try check(job)
        try autoreleasepool {
            let at=from+Double(i)*speed/Double(fps)
            while let b=second,b.0<=at+0.000001 {
                first=b
                second=try next()
                interpolator.forward=nil
                interpolator.reverse=nil
            }
            let deadline=Date().addingTimeInterval(30)
            while !lane.isReadyForMoreMediaData {
                try check(job)
                guard writer.status == .writing,Date()<deadline else { throw writer.error ?? toolError("L’encodeur ne répond plus.") }
                Thread.sleep(forTimeInterval:0.004)
            }
            var image=first.1
            if let b=second,at>first.0+0.000001,b.0>first.0 {
                var out:CVPixelBuffer?
                guard let pool=adaptor.pixelBufferPool,CVPixelBufferPoolCreatePixelBuffer(nil,pool,&out)==kCVReturnSuccess,let out else { throw toolError("Mémoire insuffisante.") }
                try interpolator.render(first.1,b.1,(at-first.0)/(b.0-first.0),optical,out)
                image=out
            }
            let pts=CMTime(value:Int64(i),timescale:Int32(fps))
            guard adaptor.append(image,withPresentationTime:pts) else { throw writer.error ?? toolError("Écriture interrompue.") }
            job.completedUnitCount=Int64((i+1)*980/total)
        }
    }
    guard writer.status == .writing else { throw writer.error ?? toolError("Écriture interrompue.") }
    writer.endSession(atSourceTime:CMTime(seconds:duration,preferredTimescale:60000))
    lane.markAsFinished()
    let done=DispatchSemaphore(value:0)
    writer.finishWriting { done.signal() }
    guard done.wait(timeout:.now()+60) == .success,writer.status == .completed else { throw writer.error ?? toolError("Finalisation impossible.") }
    try check(job)
    try FileManager.default.moveItem(at:temp,to:output)
    return name
}
