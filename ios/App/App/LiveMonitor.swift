import AVFoundation
import Capacitor
import CoreImage
import ImageIO
import Vision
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

// Une requête par calque pour ne pas partager l'historique de deux personnes
// entre deux rushs. Le masque est calculé dans le repère orienté du média.
private final class PersonMatte {
    private let detector = VNGeneratePersonSegmentationRequest()
    private let preview: Bool
    private var photo: CIImage?
    init(_ preview: Bool) {
        self.preview = preview
        detector.qualityLevel = preview ? .fast : .balanced
        detector.outputPixelFormat = kCVPixelFormatType_OneComponent8
    }
    func apply(_ image: CIImage, still: Bool) throws -> CIImage {
        if still, let photo { return photo }
        let r = image.extent
        let scale = min(1, (preview ? CGFloat(384) : CGFloat(896))/max(r.width,r.height))
        let small = image.transformed(by:CGAffineTransform(translationX:-r.minX,y:-r.minY))
            .transformed(by:CGAffineTransform(scaleX:scale,y:scale))
        try VNImageRequestHandler(ciImage:small,options:[:]).perform([detector])
        guard let buffer = detector.results?.first?.pixelBuffer else { throw badPreview }
        let raw = CIImage(cvPixelBuffer:buffer,options:[.colorSpace:NSNull()])
        let matte = raw.transformed(by:CGAffineTransform(translationX:r.minX,y:r.minY)
            .scaledBy(x:r.width/raw.extent.width,y:r.height/raw.extent.height))
        let output = image.applyingFilter("CIBlendWithMask",parameters:[
            "inputMaskImage":matte,"inputBackgroundImage":CIImage(color:ink("#000000",0)).cropped(to:r)])
        if still { photo = output }
        return output
    }
}

private struct Visual {
    let matte: PersonMatte?
    let id: CMPersistentTrackID
    let orientation: CGAffineTransform
    let image: CIImage?
    // Photo lue à la demande, à la plus grande taille réellement affichée.
    let photo: URL?
    let photoSide: Int
    let texture: URL?
    let firstFrame: Int?
    let textureCount: Int
    let textureFrames: [Int]
    let cube: Data?
    let poses: [[CGFloat]]
    let adjustments: [[CGFloat]]
    let start, end, overlap, fps, cutAt, cutDuration, poseStart: Double
    let transition: String
    let designStart: Int
    let designFrames: [[[NSNumber]]]
    let style: JSObject
    // Même rush, décalé d'une demi-image source, le temps du raccord (export seulement).
    var ghost = kCMPersistentTrackID_Invalid
    var ghostEnd = 0.0

    init(_ c: JSObject, _ track: CMPersistentTrackID, _ transform: CGAffineTransform, _ fps: Int32,
         photo: URL? = nil, texture: URL? = nil, cube: Data? = nil) throws {
        self.cube = cube
        self.texture = texture
        firstFrame = (c["firstFrame"] as? NSNumber)?.intValue
        textureCount = (c["textureCount"] as? NSNumber)?.intValue ?? 1
        textureFrames = c["textureFrames"] as? [Int] ?? []
        self.fps = Double(fps)
        guard let frames = c["poses"] as? [[NSNumber]], !frames.isEmpty else { throw badPreview }
        poses = frames.map { $0.map { CGFloat($0.doubleValue) } }
        adjustments = (c["adjustments"] as? [[NSNumber]] ?? []).map { $0.map { CGFloat($0.doubleValue) } }
        start = num(c,"start")
        end = num(c,"end")
        overlap = num(c,"overlap")
        cutAt = num(c,"cutAt")
        cutDuration = num(c,"cutDuration")
        poseStart = num(c,"poseStart")
        transition = c["transition"] as? String ?? ""
        let design = c["design"] as? JSObject
        designStart = design?["first"] as? Int ?? 0
        designFrames = design?["frames"] as? [[[NSNumber]]] ?? []
        id = track
        orientation = transform
        style = c
        matte = c["personMask"] as? Bool == true ? PersonMatte(c["draftQuality"] as? Bool == true) : nil
        self.photo = photo
        var side: CGFloat = 0
        for (i,p) in poses.enumerated() where p.count == 15 {
            let zoom = i < adjustments.count && adjustments[i].count == 5 ? abs(adjustments[i][4]) : 1
            side = max(side,abs(p[13]*p[4])*zoom,abs(p[14]*p[5])*zoom)
        }
        // Une marge évite tout agrandissement. Le mode « détail x2 » part de plus de pixels.
        if c["detail2x"] as? Bool == true { side = max(side,4096) }
        photoSide = side.isFinite ? Int(min(8192,max(512,(side*1.25).rounded(.up)))) : 4096
        if photo != nil {
            image = nil
        } else if let text = c["data"] as? String {
            guard let data = Data(base64Encoded: text), let pic = CIImage(data: data) else { throw badPreview }
            image = pic
        } else { image = nil }
    }

    private func frameIndex(_ t: Double) -> Int {
        // Les calques échantillonnés sur la grille de sortie incluent déjà le raccord.
        if let first = firstFrame { return max(0, Int((t * fps).rounded()) - first) }
        let boundary = cutAt + cutDuration
        let local = cutDuration > 0 ? (t < boundary ? (t+boundary)/2 : t) - poseStart : t-start
        return max(0, Int(local * fps + 0.0001))
    }

    func textureURL(at t: Double) -> URL? {
        guard let first = texture, textureCount > 1 else { return texture }
        let frame = min(textureCount - 1, frameIndex(t))
        let i = frame < textureFrames.count ? textureFrames[frame] : frame
        return i == 0 ? first : first.deletingPathExtension().appendingPathExtension(String(i)+".png")
    }

    func draw(_ input: CIImage, _ t: Double, _ size: CGSize) throws -> CIImage? {
        let height = size.height
        let unit = min(size.width, height) / 1000
        let frame = min(poses.count-1, frameIndex(t))
        let p = poses[frame]
        guard p.count == 15, p[0] > 0, abs(p[4]) > 0.0001, abs(p[5]) > 0.0001, p[8] > 0, p[9] > 0 else { return nil }
        // Les poses du montage sont en coordonnées haut-gauche. Core Image part du bas.
        var pic = input.transformed(by: orientation)
        let still = image != nil || photo != nil
        if let matte { pic = try matte.apply(pic,still:still) }
        if still, style["detail2x"] as? Bool == true {
            pic = pic.applyingFilter("CILanczosScaleTransform",parameters:["inputScale":2,"inputAspectRatio":1])
                .applyingFilter("CIUnsharpMask",parameters:["inputRadius":1.5,"inputIntensity":0.45])
        }
        let box = pic.extent
        let rect = CGRect(x:p[6], y:-p[7]-p[9], width:p[8], height:p[9])
        pic = pic.transformed(by: CGAffineTransform(translationX:p[11], y:-p[12]-p[14])
            .scaledBy(x:p[13]/box.width, y:p[14]/box.height).translatedBy(x:-box.minX, y:-box.minY))
        if frame < adjustments.count {
            let a = adjustments[frame]
            if a.count == 5 {
                let center = CGPoint(x:p[11]+p[13]/2,y:-p[12]-p[14]/2)
                let transform = CGAffineTransform(translationX:center.x+a[1]*p[13]*a[4],y:center.y-a[2]*p[14]*a[4])
                    .rotated(by:-a[3]).scaledBy(x:a[4],y:a[4]).translatedBy(x:-center.x,y:-center.y)
                pic = pic.transformed(by:transform)
            }
            if let blur = a.first, blur > 0 { pic = pic.applyingGaussianBlur(sigma:blur*unit) }
        }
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
        if let grade = style["grade"] as? JSObject {
            pic = movieGrade(pic, grade, rect, unit, t, cube)
        }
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
        var result = pic.transformed(by:matrix)
        if style["blurFill"] as? Bool == true {
            let k = 1.15 * max(size.width/box.width,height/box.height)
            let fill = CGAffineTransform(translationX:size.width/2,y:height/2)
                .scaledBy(x:k,y:k).translatedBy(x:-box.midX,y:-box.midY)
            let backdrop = input.transformed(by:orientation).transformed(by:fill)
                .clampedToExtent().applyingGaussianBlur(sigma:35*unit)
                .applyingFilter("CIExposureAdjust",parameters:["inputEV":-0.415])
                .cropped(to:CGRect(origin:.zero,size:size))
            result = result.composited(over:backdrop)
        }
        return opacity(result,p[0])
    }
}

// Même traitement pour le pré-rendu et le fichier final.
private func movieGrade(_ input: CIImage, _ g: JSObject, _ rect: CGRect, _ unit: CGFloat, _ t: Double, _ cube: Data?) -> CIImage {
    func amount(_ key: String) -> CGFloat { CGFloat(num(g,key))/100 }
    let temp = amount("temperature"), tint = amount("tint"), fade = amount("fade")
    let wb = g["wb"] as? [NSNumber]
    var image = input
    if let cube, let space = CGColorSpace(name:CGColorSpace.sRGB) {
        image = image.applyingFilter("CIColorCubeWithColorSpace",parameters:[
            "inputCubeDimension":32,"inputCubeData":cube,"inputColorSpace":space])
    } else if temp != 0 || tint != 0 || fade != 0 || wb != nil {
        let k = 1 - fade*0.22, lift = fade*0.16
        let red = (1 + temp*0.18) * k * CGFloat(wb?.first?.doubleValue ?? 1)
        let green = (1 + temp*0.03) * (1 - tint*0.14) * k * CGFloat(wb?.dropFirst().first?.doubleValue ?? 1)
        let blue = (1 - temp*0.18) * k * CGFloat(wb?.last?.doubleValue ?? 1)
        image = image.applyingFilter("CIColorMatrix",parameters:[
            "inputRVector":CIVector(x:red,y:0,z:0,w:0),"inputGVector":CIVector(x:0,y:green,z:0,w:0),
            "inputBVector":CIVector(x:0,y:0,z:blue,w:0),"inputBiasVector":CIVector(x:lift,y:lift,z:lift,w:0)])
    }
    if amount("denoise") > 0 {
        image = image.applyingFilter("CINoiseReduction",parameters:["inputNoiseLevel":amount("denoise")*0.08])
    }
    if amount("sharpen") > 0 {
        image = image.applyingFilter("CISharpenLuminance",parameters:["inputSharpness":amount("sharpen")*1.6])
    }
    if amount("clarity") > 0 {
        image = image.applyingFilter("CIUnsharpMask",parameters:["inputRadius":14*unit,"inputIntensity":amount("clarity")])
    }
    if amount("bloom") > 0 {
        image = image.applyingFilter("CIBloom",parameters:["inputRadius":20*unit,"inputIntensity":amount("bloom")])
    }
    if amount("rgbShift") > 0 {
        let delta = max(1,rect.width * amount("rgbShift") * 0.012)
        func channel(_ x: CGFloat, _ key: String, _ v: CIVector) -> CIImage {
            let zero = CIVector(x:0,y:0,z:0,w:0)
            var params = ["inputRVector":zero,"inputGVector":zero,"inputBVector":zero]
            params[key] = v
            return image.clampedToExtent().transformed(by:CGAffineTransform(translationX:x,y:0))
                .cropped(to:rect).applyingFilter("CIColorMatrix",parameters:params)
        }
        let red = channel(-delta,"inputRVector",CIVector(x:1,y:0,z:0,w:0))
        let blue = channel(delta,"inputBVector",CIVector(x:0,y:0,z:1,w:0))
        let green = channel(0,"inputGVector",CIVector(x:0,y:1,z:0,w:0))
        image = green.applyingFilter("CIAdditionCompositing",parameters:["inputBackgroundImage":red])
            .applyingFilter("CIAdditionCompositing",parameters:["inputBackgroundImage":blue])
    }
    if amount("scanlines") > 0 {
        let line = CIImage(color:CIColor(red:0,green:0,blue:0,alpha:amount("scanlines")*0.45))
            .cropped(to:CGRect(x:0,y:0,width:1,height:1))
        let tile = line.composited(over:CIImage(color:.clear).cropped(to:CGRect(x:0,y:0,width:1,height:3)))
        image = tile.applyingFilter("CIAffineTile").cropped(to:rect).composited(over:image)
    }
    if amount("leak") > 0, let color = g["leakColor"] as? String,
       let light = CIFilter(name:"CIRadialGradient",parameters:[
         "inputCenter":CIVector(x:rect.maxX-rect.width*0.05,y:rect.maxY-rect.height*0.05),
         "inputRadius0":0,"inputRadius1":hypot(rect.width,rect.height)*0.75,
         "inputColor0":ink(color,amount("leak")*0.85),"inputColor1":ink(color,0)])?.outputImage {
        image = light.cropped(to:rect).applyingFilter("CIScreenBlendMode",parameters:["inputBackgroundImage":image])
    }
    if num(g,"posterize") > 1 {
        image = image.applyingFilter("CIColorPosterize",parameters:["inputLevels":num(g,"posterize")])
    }
    if amount("vignette") > 0 {
        image = image.applyingFilter("CIVignetteEffect",parameters:["inputCenter":CIVector(x:rect.midX,y:rect.midY),
            "inputRadius":min(rect.width,rect.height)*0.32,"inputIntensity":amount("vignette")])
    }
    if amount("grain") > 0, let random = CIFilter(name:"CIRandomGenerator")?.outputImage {
        let strength = amount("grain") * 0.16
        let v = CIVector(x:strength,y:0,z:0,w:0)
        let bias = -strength/2
        let noise = random.transformed(by:CGAffineTransform(translationX:CGFloat(floor(t*120))*37,y:0))
            .cropped(to:rect).applyingFilter("CIColorMatrix",parameters:["inputRVector":v,"inputGVector":v,
                "inputBVector":v,"inputBiasVector":CIVector(x:bias,y:bias,z:bias,w:0)])
        image = noise.applyingFilter("CIAdditionCompositing",parameters:["inputBackgroundImage":image])
    }
    return image.cropped(to:rect)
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
    let patch: URL?
    let exportRate: Int32
    var requiredSourceTrackIDs: [NSValue]? {
        let mid = timeRange.start.seconds + timeRange.duration.seconds/2
        var ids = [NSValue]()
        for layer in layers where layer.id != kCMPersistentTrackID_Invalid {
            ids.append(NSNumber(value:layer.id))
            if layer.ghost != kCMPersistentTrackID_Invalid && mid < layer.ghostEnd { ids.append(NSNumber(value:layer.ghost)) }
        }
        return ids
    }
    init(_ range: CMTimeRange, _ layers: [Visual], _ background: CIColor, patch: URL? = nil, rate: Int32 = 0) {
        self.patch = patch
        self.exportRate = rate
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
    private let blends = ["screen":"CIScreenBlendMode","multiply":"CIMultiplyBlendMode","overlay":"CIOverlayBlendMode",
        "lighten":"CILightenBlendMode","darken":"CIDarkenBlendMode","soft-light":"CISoftLightBlendMode",
        "difference":"CIDifferenceBlendMode","color":"CIColorBlendMode"]
    private static func cache(_ bytes: Int, _ count: Int) -> NSCache<NSString, CIImage> {
        let store = NSCache<NSString, CIImage>()
        store.totalCostLimit = bytes
        store.countLimit = count
        return store
    }
    private let textures = PreviewRenderer.cache(96 * 1024 * 1024,24)
    private let photos = PreviewRenderer.cache(Int(min(256 * 1024 * 1024,ProcessInfo.processInfo.physicalMemory/16)),12)
    // NSCache refuse une image plus lourde que sa limite. Garder la dernière évite
    // de décoder la même photo à chaque image de la vidéo.
    private var latest: (key: NSString, image: CIImage)?
    private let queue = DispatchQueue(label:"motionlab.render",qos:.userInteractive)
    // Réutiliser les pipelines Metal entre les modifications du montage.
    private static let sharedGPU: CIContext = {
        if let device = MTLCreateSystemDefaultDevice() { return CIContext(mtlDevice:device,options:[.cacheIntermediates:false]) }
        return CIContext(options:[.cacheIntermediates:false])
    }()
    private let gpu = PreviewRenderer.sharedGPU
    // Même espace que l'étiquette de la composition : un rush sans effet ressort à l'identique.
    private let outputSpace = CGColorSpace(name:CGColorSpace.itur_709)
    private let lock = NSLock()
    private var epoch = 0
    // Décoder une seule fois. CIImage(contentsOf:) garde le fichier compressé et
    // peut le relire à chaque image ; une photo de 48 Mpx y occupe près de 200 Mo.
    private func decoded(_ file: URL, _ side: Int?) -> CIImage? {
        let key = (file.path + "@" + String(side ?? 0)) as NSString
        let store = side == nil ? textures : photos
        if let hit = store.object(forKey:key) { return hit }
        if side != nil, let latest, latest.key == key { return latest.image }
        guard let source = CGImageSourceCreateWithURL(file as CFURL,nil) else { return nil }
        let picture: CGImage?
        if let side {
            picture = CGImageSourceCreateThumbnailAtIndex(source,0,[
                kCGImageSourceCreateThumbnailFromImageAlways:true,
                kCGImageSourceCreateThumbnailWithTransform:true,
                kCGImageSourceShouldCacheImmediately:true,
                kCGImageSourceThumbnailMaxPixelSize:side] as [CFString:Any] as CFDictionary)
        } else {
            picture = CGImageSourceCreateImageAtIndex(source,0,[kCGImageSourceShouldCacheImmediately:true] as [CFString:Any] as CFDictionary)
        }
        guard let picture else { return nil }
        let image = CIImage(cgImage:picture)
        store.setObject(image,forKey:key,cost:picture.bytesPerRow * picture.height)
        if side != nil { latest = (key,image) }
        return image
    }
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
                if let folder = slice.patch {
                    let frame = Int((t * Double(slice.exportRate)).rounded())
                    let file = folder.appendingPathComponent("frame-"+String(frame)+".jpg")
                    guard let image = CIImage(contentsOf:file) else { request.finish(with:badPreview); return }
                    gpu.render(image,to:dst,bounds:bounds,colorSpace:outputSpace)
                    request.finish(withComposedVideoFrame:dst)
                    return
                }
                let bg = CIImage(color:slice.background).cropped(to:bounds)
                var output = bg
                var incoming = bg
                var join: Visual?
                func finishJoin() {
                    guard let effect = join else { return }
                    let p = CGFloat(max(0,min(1,1-(effect.cutAt-t)/effect.cutDuration)))
                    output = self.mix(output,incoming.cropped(to:bounds),effect,p,bounds,t)
                    join = nil
                }
                for (index,l) in slice.layers.enumerated() {
                    if index == slice.overlayStart { finishJoin() }
                    let grouped = t < l.cutAt
                    if grouped { join = l }
                    let source: CIImage?
                    if let file = l.textureURL(at:t) {
                        guard let png = decoded(file,nil) else { request.finish(with:badPreview); return }
                        source = png
                    } else if let file = l.photo {
                        guard let picture = decoded(file,l.photoSide) else { request.finish(with:badPreview); return }
                        source = picture
                    } else if let still = l.image {
                        source = still
                    } else if let buffer = request.sourceFrame(byTrackID:l.id) {
                        let current = CIImage(cvPixelBuffer:buffer)
                        // Le plan entrant avance à demi-vitesse. Le fondu avec l'image décalée
                        // rend au raccord autant d'images différentes que le rush.
                        if l.ghost != kCMPersistentTrackID_Invalid, t < l.ghostEnd,
                           let next = request.sourceFrame(byTrackID:l.ghost) {
                            source = current.applyingFilter("CIDissolveTransition",parameters:[
                                "inputTargetImage":CIImage(cvPixelBuffer:next),"inputTime":0.5]).cropped(to:current.extent)
                        } else { source = current }
                    } else { source = nil }
                    guard let source = source else { continue }
                    let rendered: CIImage?
                    do { rendered = try l.draw(source,t,bounds.size) }
                    catch { request.finish(with:error); return }
                    guard let image = rendered else { continue }
                    if grouped {
                        incoming = image.composited(over:incoming)
                    } else if t < l.start && l.overlap > 0 && l.cutDuration == 0 {
                        let p = CGFloat(max(0,min(1,1-(l.start-t)/l.overlap)))
                        output = self.mix(output,image.composited(over:bg).cropped(to:bounds),l,p,bounds,t)
                    } else if let blend = l.style["blend"] as? String, let filter = blends[blend] {
                        output = image.applyingFilter(filter,parameters:["inputBackgroundImage":output])
                    } else { output = image.composited(over:output) }
                }
                // Tous les cadres et décors du modèle passent ensemble dans un seul effet.
                finishJoin()
                guard token == generation() else { request.finishCancelledRequest(); return }
                gpu.render(output.cropped(to:bounds),to:dst,bounds:bounds,colorSpace:outputSpace)
                request.finish(withComposedVideoFrame:dst)
            }
        }
    }

    private func mix(_ a: CIImage, _ b: CIImage, _ layer: Visual, _ p: CGFloat, _ r: CGRect, _ time: Double) -> CIImage {
        let kind = layer.transition
        if !layer.designFrames.isEmpty {
            let index = Int((time * layer.fps).rounded()) - layer.designStart
            var result = p < 0.5 ? a : b
            guard layer.designFrames.indices.contains(index) else { return result }
            let k = min(r.width,r.height)
            for shape in layer.designFrames[index] where shape.count == 7 {
                let c = shape[0].intValue
                let color = CIColor(red:CGFloat((c >> 16) & 255)/255, green:CGFloat((c >> 8) & 255)/255, blue:CGFloat(c & 255)/255)
                let w = CGFloat(shape[3].doubleValue)*k, h = CGFloat(shape[4].doubleValue)*k
                let box = CGRect(x:-w/2,y:-h/2,width:w,height:h)
                let radius = CGFloat(shape[6].doubleValue)*k
                let surface: CIImage
                if radius > 0, let rounded = CIFilter(name:"CIRoundedRectangleGenerator",parameters:[
                    "inputExtent":CIVector(cgRect:box),"inputRadius":radius,"inputColor":color])?.outputImage {
                    surface = rounded.cropped(to:box)
                } else { surface = CIImage(color:color).cropped(to:box) }
                let matrix = CGAffineTransform(translationX:r.midX+CGFloat(shape[1].doubleValue)*k,
                    y:r.midY-CGFloat(shape[2].doubleValue)*k).rotated(by:-CGFloat(shape[5].doubleValue))
                result = surface.transformed(by:matrix).composited(over:result)
            }
            return result.cropped(to:r)
        }
        let q = p < 0.5 ? 4*p*p*p : 1-4*(1-p)*(1-p)*(1-p)
        let w = r.width, h = r.height
        func shift(_ img: CIImage,_ x: CGFloat,_ y: CGFloat) -> CIImage {
            img.cropped(to:r).transformed(by:CGAffineTransform(translationX:x*w,y:y*h))
        }
        func center(_ img: CIImage, _ scale: CGFloat, _ angle: CGFloat = 0) -> CIImage {
            let matrix = CGAffineTransform(translationX:w/2,y:h/2).rotated(by:angle)
                .scaledBy(x:scale,y:scale).translatedBy(x:-w/2,y:-h/2)
            return img.cropped(to:r).transformed(by:matrix)
        }
        switch kind {
        case "coverLeft": return shift(b,1-q,0).composited(over:a)
        case "coverUp": return shift(b,0,q-1).composited(over:a)
        case "reveal": return shift(a,-q,0).composited(over:b)
        case "bounce":
            let x = 1-p
            return shift(b,x*x*(2.70158*x-1.70158),0).composited(over:a)
        case "barn":
            let left = a.cropped(to:CGRect(x:0,y:0,width:w/2,height:h))
            let right = a.cropped(to:CGRect(x:w/2,y:0,width:w/2,height:h))
            return shift(left,-q/2,0).composited(over:shift(right,q/2,0).composited(over:b))
        case "split":
            let top = a.cropped(to:CGRect(x:0,y:h/2,width:w,height:h/2))
            let bottom = a.cropped(to:CGRect(x:0,y:0,width:w,height:h/2))
            return shift(top,0,q/2).composited(over:shift(bottom,0,-q/2).composited(over:center(b,1.15-0.15*q)))
        case "pixelate":
            let k = max(1,1+sin(p * .pi)*min(w,h)/14)
            return (p < 0.5 ? a : b).clampedToExtent().applyingFilter("CIPixellate",parameters:["inputScale":k]).cropped(to:r)
        case "desat","luma":
            let x = min(1,max(0,(p-0.3)/0.4))
            let strength = sin(.pi*p)
            let saturation = kind == "luma" ? 1-0.6*strength : abs(2*p-1)
            let pic = opacity(b,x*x*(3-2*x)).composited(over:a)
                .applyingFilter("CIColorControls",parameters:["inputSaturation":saturation])
            return kind == "luma" ? pic.applyingFilter("CIExposureAdjust",parameters:["inputEV":log2(1+2.2*strength)]) : pic
        case "wipeSoft","wipeDiag":
            let diagonal = kind == "wipeDiag"
            let x = diagonal ? (w+h)*q : w*(1.4*q-0.2)
            let d: CGFloat = diagonal ? 0.5 : w*0.2
            guard let mask = CIFilter(name:"CILinearGradient",parameters:[
                "inputPoint0":CIVector(x:x-d,y:h),"inputPoint1":CIVector(x:x+d,y:diagonal ? h-2*d : h),
                "inputColor0":CIColor.white,"inputColor1":CIColor.black])?.outputImage else { return a }
            return b.applyingFilter("CIBlendWithMask",parameters:["inputMaskImage":mask,"inputBackgroundImage":a])
        case "zoomOut":
            return opacity(center(a,1-0.85*q),min(1,(1-p)/0.4)).composited(over:center(b,1+0.6*pow(1-p,3)))
        case "spin":
            let k = 1-sin(.pi*q)*0.55
            let alpha = max(0,min(1,(p-0.42)/0.16))
            return opacity(center(b,k,(1-q) * .pi),alpha).composited(over:opacity(center(a,k,-q * .pi),1-alpha))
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
    private(set) var needsClock = false
    let composition = AVMutableComposition()
    let video: AVMutableVideoComposition?
    let audio = AVMutableAudioMix()
    // Chaque modification reconstruit le montage. Ne pas rouvrir les mêmes rushs à chaque fois.
    private static let library: NSCache<NSURL, AVURLAsset> = {
        let store = NSCache<NSURL, AVURLAsset>()
        store.countLimit = 48
        return store
    }()
    init(_ plan: JSObject, _ directory: URL, _ token: Progress, exportFPS: Int32? = nil, workspace: URL? = nil) throws {
        guard let visuals = plan["visual"] as? [JSObject], let sounds = plan["audio"] as? [JSObject],
              let background = plan["background"] as? String else { throw badPreview }
        let length = stamp(num(plan,"length"))
        let fps: Int32 = exportFPS ?? (num(plan,"fps") == 60 ? 60 : 30)
        let comp = composition
        var sources = [String:AVURLAsset]()
        var grades = [String:Data]()
        var lanes = [AVMutableCompositionTrack]()
        var params = [CMPersistentTrackID:AVMutableAudioMixInputParameters]()
        var layers = [Visual]()
        var points = Set<Int64>([0,length.value])
        func insert(_ c: JSObject, _ type: AVMediaType) throws -> (AVMutableCompositionTrack,CGAffineTransform) {
            guard !token.isCancelled, let file = c["file"] as? String, file != ".", file != "..",
                  !file.isEmpty, file == (file as NSString).lastPathComponent else { throw badPreview }
            let folder = file.hasPrefix("source-") ? (workspace ?? directory) : directory
            let address = folder.appendingPathComponent(file)
            let asset = sources[file] ?? LiveComposition.library.object(forKey:address as NSURL) ?? AVURLAsset(url:address,
                options:[AVURLAssetPreferPreciseDurationAndTimingKey:true])
            sources[file] = asset
            guard let src = asset.tracks(withMediaType:type).first else { throw badPreview }
            LiveComposition.library.setObject(asset,forKey:address as NSURL)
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
        // Deuxième lecture du même rush pour le raccord, avancée d'une demi-image source.
        // Facultative : sans elle, le raccord garde son rendu précédent.
        func smooth(_ c: JSObject) -> (CMPersistentTrackID,Double)? {
            let start = num(c,"start"), overlap = num(c,"overlap"), speed = num(c,"speed")
            guard exportFPS != nil, overlap > 0, speed > 0, let file = c["file"] as? String,
                  let src = sources[file]?.tracks(withMediaType:.video).first, src.nominalFrameRate > 0 else { return nil }
            let rate = Double(src.nominalFrameRate)
            // Un rush à 120 i/s fournit déjà assez d'images à demi-vitesse.
            guard rate*speed/2 < Double(fps)-1 else { return nil }
            let intro = min(overlap,num(c,"end")-start)
            let from = max(num(c,"from"),src.timeRange.start.seconds) + 0.5/rate
            let to = from + intro*speed
            guard intro > 0, to <= CMTimeRangeGetEnd(src.timeRange).seconds else { return nil }
            var part = c
            part["from"] = from
            part["to"] = to
            part["end"] = start+intro
            guard let (track,_) = try? insert(part,.video) else { return nil }
            return (track.trackID,start+intro)
        }

        for c in visuals.sorted(by:{ num($0,"start")-num($0,"overlap") < num($1,"start")-num($1,"overlap") }) {
            var id = kCMPersistentTrackID_Invalid
            var transform = CGAffineTransform.identity
            var photo: URL?
            var texture: URL?
            if let workspace, let file = c["texture"] as? String {
                guard file.hasPrefix("overlay-"), file == (file as NSString).lastPathComponent else { throw badPreview }
                texture = workspace.appendingPathComponent(file)
            } else if exportFPS != nil, let file = c["imageFile"] as? String {
                let source = directory.appendingPathComponent(file)
                guard !file.isEmpty, file != ".", file != "..", file == (file as NSString).lastPathComponent,
                      FileManager.default.fileExists(atPath:source.path) else { throw badPreview }
                photo = source
            } else if c["data"] == nil {
                let (track,orientation) = try insert(c,.video)
                id = track.trackID
                transform = orientation
            }
            var cube: Data?
            if let workspace, let file = c["cube"] as? String {
                guard file.hasPrefix("grade-"), file == (file as NSString).lastPathComponent else { throw badPreview }
                if grades[file] == nil {
                    let data = try Data(contentsOf:workspace.appendingPathComponent(file),options:.mappedIfSafe)
                    guard data.count == 32*32*32*16 else { throw badPreview }
                    grades[file] = data
                }
                cube = grades[file]
            }
            var layer = try Visual(c,id,transform,fps,photo:photo,texture:texture,cube:cube)
            if id != kCMPersistentTrackID_Invalid, let (ghost,end) = smooth(c) {
                layer.ghost = ghost
                layer.ghostEnd = end
                points.insert(stamp(end).value)
            }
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
            // Baisse automatique sous la voix : la courbe contient déjà le volume et les fondus.
            if let levels = c["levels"] as? [[NSNumber]], levels.count > 1, levels.allSatisfy({ $0.count == 2 }) {
                for i in 1..<levels.count {
                    let from = stamp(levels[i-1][0].doubleValue), to = stamp(levels[i][0].doubleValue)
                    if CMTimeCompare(to,from) <= 0 { continue }
                    input.setVolumeRamp(fromStartVolume:levels[i-1][1].floatValue,toEndVolume:levels[i][1].floatValue,
                                        timeRange:CMTimeRange(start:from,end:to))
                }
                params[track.trackID] = input
                continue
            }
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
        if layers.isEmpty && workspace == nil { video = nil; return }
        let output = AVMutableVideoComposition()
        output.customVideoCompositorClass = PreviewRenderer.self
        output.frameDuration = CMTime(value:1,timescale:fps)
        output.renderSize = CGSize(width:num(plan,"width"),height:num(plan,"height"))
        // Sans ces valeurs, la composition hérite de l'étiquette du rush : une vidéo HDR
        // d'iPhone produirait des pixels SDR annoncés comme HDR, donc de fausses couleurs.
        output.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2
        output.colorTransferFunction = AVVideoTransferFunction_ITU_R_709_2
        output.colorYCbCrMatrix = AVVideoYCbCrMatrix_ITU_R_709_2
        layers.sort { num($0.style,"z") == num($1.style,"z") ? $0.start < $1.start : num($0.style,"z") < num($1.style,"z") }
        var patches = [Range<Int64>]()
        if workspace != nil, let spans = plan["patches"] as? [[NSNumber]] {
            for span in spans {
                guard span.count == 2 else { throw badPreview }
                let lo = stamp(span[0].doubleValue / Double(fps)).value
                let hi = min(length.value,stamp(span[1].doubleValue / Double(fps)).value)
                guard lo >= 0, hi > lo else { throw badPreview }
                patches.append(lo..<hi)
                points.insert(lo)
                points.insert(hi)
            }
        }
        let cuts = points.sorted()
        var slices = [Slice]()
        var gap = false
        // À l'export, une animation de titre peut produire des centaines de
        // changements. Ne parcourir que les calques visibles à chaque coupe.
        var begins = [Int64:[Int]](), ends = [Int64:[Int]]()
        var visible = IndexSet()
        if exportFPS != nil {
            for (index,layer) in layers.enumerated() {
                let start = stamp(layer.start-layer.overlap).value
                let end = stamp(layer.end).value
                if end <= start { continue }
                begins[start,default:[]].append(index)
                ends[end,default:[]].append(index)
            }
        }
        var patchIndex = 0
        for (lo,hi) in zip(cuts,cuts.dropFirst()) {
            let active: [Visual]
            if exportFPS != nil {
                guard !token.isCancelled else { throw badPreview }
                for index in ends[lo] ?? [] { visible.remove(index) }
                for index in begins[lo] ?? [] { visible.insert(index) }
                active = visible.map { layers[$0] }
            } else {
                let mid = Double(lo+hi)/120000
                active = layers.filter { $0.start-$0.overlap <= mid && mid < $0.end }
            }
            let range = CMTimeRange(start:CMTime(value:lo,timescale:60000),duration:CMTime(value:hi-lo,timescale:60000))
            if !active.contains(where: { $0.id != kCMPersistentTrackID_Invalid }) { gap = true }
            while patchIndex < patches.count && patches[patchIndex].upperBound <= lo { patchIndex += 1 }
            let patched = patchIndex < patches.count && patches[patchIndex].contains(lo)
            slices.append(Slice(range,patched ? [] : active,ink(background),patch:patched ? workspace : nil,rate:fps))
        }
        needsClock = exportFPS != nil && gap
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
