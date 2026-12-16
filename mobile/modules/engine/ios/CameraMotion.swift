import AVFoundation
import CoreImage
import UIKit

// Coordonnées en pixels, origine au centre, y vers le bas comme dans le montage.
private struct MotionPlane {
    let w: Int, h: Int, p: [UInt8]

    func smaller() -> MotionPlane {
        var q = [UInt8](repeating: 0, count: w*h/4)
        for y in 0..<(h/2) {
            for x in 0..<(w/2) {
                let i = 2*(y*w+x)
                let top = Int(p[i])+Int(p[i+1])
                let bottom = Int(p[i+w])+Int(p[i+w+1])
                q[y*(w/2)+x] = UInt8((top+bottom+2)/4)
            }
        }
        return MotionPlane(w:w/2,h:h/2,p:q)
    }

    func corner(_ cx:Int, _ cy:Int) -> (Int,Int)? {
        var best = 500.0
        var point: (Int,Int)?
        for y in stride(from:cy-6,through:cy+6,by:3) {
            for x in stride(from:cx-6,through:cx+6,by:3) {
                var xx = 0.0, yy = 0.0, xy = 0.0
                for j in stride(from:-3,through:3,by:2) {
                    for i in stride(from:-3,through:3,by:2) {
                        let k = (y+j)*w+x+i
                        let dx = Double(p[k+1])-Double(p[k-1])
                        let dy = Double(p[k+w])-Double(p[k-w])
                        xx += dx*dx
                        yy += dy*dy
                        xy += dx*dy
                    }
                }
                let score = (xx*yy-xy*xy)/(xx+yy+1)
                if score > best { best = score; point = (x,y) }
            }
        }
        return point
    }
}

private struct MotionVector {
    let x:Double, y:Double, dx:Double, dy:Double
}

private func matchPoint(_ a:[MotionPlane], _ b:[MotionPlane], _ x:Int, _ y:Int) -> MotionVector? {
    var dx = 0, dy = 0
    for level in (0...2).reversed() {
        let p = a[level], q = b[level], r = level == 2 ? 3 : 5
        let px = x >> level, py = y >> level
        guard px >= r, py >= r, px+r < p.w, py+r < p.h else { return nil }
        func cost(_ u:Int, _ v:Int, _ limit:Int = Int.max) -> Int {
            guard px+u >= r, py+v >= r, px+u+r < p.w, py+v+r < p.h else { return Int.max }
            let offset = v*p.w+u
            var sum = 0
            for j in -r...r {
                let start = (py+j)*p.w+px
                for i in (start-r)...(start+r) { sum += abs(Int(p.p[i])-Int(q.p[i+offset])) }
                if sum > limit { break }
            }
            return sum
        }
        let sx = dx*2, sy = dy*2, range = level == 2 ? 8 : 2
        dx = sx
        dy = sy
        var best = cost(dx,dy)
        for v in (sy-range)...(sy+range) {
            for u in (sx-range)...(sx+range) {
                let error = cost(u,v,best)
                if error < best { best = error; dx = u; dy = v }
            }
        }
        if level == 0 {
            guard best <= 121*30 else { return nil }
            func refine(_ l:Int, _ r:Int) -> Double {
                guard best > 0, l != Int.max, r != Int.max, l+r > 2*best else { return 0 }
                return max(-0.5,min(0.5,0.5*Double(l-r)/Double(l+r-2*best)))
            }
            let u = Double(dx)+refine(cost(dx-1,dy),cost(dx+1,dy))
            let v = Double(dy)+refine(cost(dx,dy-1),cost(dx,dy+1))
            return MotionVector(x:Double(x-p.w/2),y:Double(y-p.h/2),dx:u,dy:v)
        }
    }
    return nil
}

// Plusieurs hypothèses de rotation + translation + zoom. Un sujet indépendant
// ne doit pas entraîner le cadre tant que le fond reste majoritaire.
private func displacement(_ a:[MotionPlane], _ b:[MotionPlane]) -> (Double,Double,Double)? {
    let p = a[0], nx = p.w >= p.h ? 10 : 7, ny = 70/nx
    var points = [MotionVector]()
    for j in 0..<ny {
        for i in 0..<nx {
            let cx = 20+((p.w-40)*(2*i+1)+nx)/(2*nx)
            let cy = 20+((p.h-40)*(2*j+1)+ny)/(2*ny)
            if let (x,y) = p.corner(cx,cy), let v = matchPoint(a,b,x,y) { points.append(v) }
        }
    }
    let distance = 0.24*Double(min(p.w,p.h))
    var best = 0.0, good = [MotionVector]()
    for (i,v) in points.enumerated() {
        for u in points.dropFirst(i+1) {
            let x = v.x-u.x, y = v.y-u.y, d = x*x+y*y
            if d < distance*distance { continue }
            let s = ((v.dx-u.dx)*x+(v.dy-u.dy)*y)/d
            let r = ((v.dy-u.dy)*x-(v.dx-u.dx)*y)/d
            if abs(r)>0.14 || abs(s)>0.14 { continue }
            let tx = v.dx-s*v.x+r*v.y, ty = v.dy-s*v.y-r*v.x
            func residual(_ z:MotionVector) -> Double {
                let ex = z.dx-tx-s*z.x+r*z.y, ey = z.dy-ty-s*z.y-r*z.x
                return ex*ex+ey*ey
            }
            var score = 0.0
            for z in points { score += max(0,1-residual(z)/4) }
            if score > best { best = score; good = points.filter { residual($0)<4 } }
        }
    }
    guard best >= max(3,Double(points.count)*0.23) else { return nil }
    func mean(_ field:(MotionVector)->Double) -> Double {
        good.reduce(0.0) { $0 + field($1) } / Double(good.count)
    }
    let x = mean { $0.x }, y = mean { $0.y }, dx = mean { $0.dx }, dy = mean { $0.dy }
    var cross = 0.0, dot = 0.0, norm = 0.0
    for v in good {
        let u = v.x-x, t = v.y-y
        cross += u*(v.dy-dy)-t*(v.dx-dx)
        dot += u*(v.dx-dx)+t*(v.dy-dy)
        norm += u*u+t*t
    }
    guard norm > 0 else { return nil }
    let spin = cross/norm, scale = dot/norm
    return (dx-scale*x+spin*y,dy-scale*y-spin*x,atan2(spin,1+scale))
}

// Décodage séquentiel sur la file d'analyse. Seule la trajectoire passe vers JS.
func cameraPath(_ url:URL, _ from:Double, _ to:Double, _ token:Progress) throws -> [[Double]] {
    let asset = AVURLAsset(url:url)
    guard let track = asset.tracks(withMediaType:.video).first else { throw toolError("Piste vidéo introuvable.") }
    let reader = try AVAssetReader(asset:asset)
    let output = AVAssetReaderTrackOutput(track:track,outputSettings:[
        kCVPixelBufferPixelFormatTypeKey as String:kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange
    ])
    output.alwaysCopiesSampleData = false
    guard reader.canAdd(output) else { throw toolError("Décodage indisponible.") }
    reader.add(output)
    let begin = max(0,from-0.25)
    reader.timeRange = CMTimeRange(start:CMTime(seconds:begin,preferredTimescale:60000),
                                   end:CMTime(seconds:to,preferredTimescale:60000))
    guard reader.startReading() else { throw reader.error ?? toolError("Vidéo illisible.") }
    defer { reader.cancelReading() }
    let context = CIContext(options:[.cacheIntermediates:false])
    // Même conversion vers le repère Core Image que pour l'export des originaux.
    var orientation = track.preferredTransform
    orientation.b = -orientation.b
    orientation.c = -orientation.c
    let gray = CGColorSpaceCreateDeviceGray()
    var previous: [MotionPlane]?
    var rows = [[Double]]()
    var x = 0.0, y = 0.0, angle = 0.0, scene = 0.0
    while let sample = output.copyNextSampleBuffer() {
        if token.isCancelled { throw toolError("Analyse annulée.") }
        try autoreleasepool {
            let t = CMSampleBufferGetPresentationTimeStamp(sample).seconds
            let duration = CMSampleBufferGetDuration(sample).seconds
            guard t.isFinite, (t < to), t > (rows.last?.first ?? -Double.infinity),
                  t >= from || t+duration > from else { return }
            guard let buffer = CMSampleBufferGetImageBuffer(sample) else { throw toolError("Image illisible.") }
            let image = CIImage(cvPixelBuffer:buffer).transformed(by:orientation)
            let box = image.extent
            let scale = min(1,384/max(box.width,box.height))
            let w = 4*Int((box.width*scale/4).rounded()), h = 4*Int((box.height*scale/4).rounded())
            guard min(w,h) >= 48 else { throw toolError("Image trop étroite pour la stabilisation.") }
            let small = image.transformed(by:CGAffineTransform(translationX:-box.minX,y:-box.minY))
                .applyingFilter("CILanczosScaleTransform",parameters:["inputScale":scale,"inputAspectRatio":1])
            guard let frame = context.createCGImage(small,from:small.extent) else { throw toolError("Image non décodable.") }
            var pixels = [UInt8](repeating:0,count:w*h)
            try pixels.withUnsafeMutableBytes { (bytes:UnsafeMutableRawBufferPointer) in
                guard let canvas = CGContext(data:bytes.baseAddress,width:w,height:h,bitsPerComponent:8,
                        bytesPerRow:w,space:gray,bitmapInfo:CGImageAlphaInfo.none.rawValue) else {
                    throw toolError("Mémoire insuffisante pour l’analyse.")
                }
                canvas.draw(frame,in:CGRect(x:0,y:0,width:w,height:h))
            }
            let full = MotionPlane(w:w,h:h,p:pixels), half = full.smaller()
            let current = [full,half,half.smaller()]
            if let last = previous {
                if last[0].w == w, last[0].h == h, let (dx,dy,da) = displacement(last,current) {
                    let c = cos(da), s = sin(da)
                    (x,y) = (c*x-s*y+dx,s*x+c*y+dy)
                    angle += da
                } else {
                    scene += 1
                    x = 0; y = 0; angle = 0
                }
            }
            previous = current
            rows.append([t,x,y,angle,scene,Double(w),Double(h)])
            token.completedUnitCount = Int64(max(0,min(999,1000*(t-from)/(to-from))))
        }
    }
    guard reader.status == .completed else { throw reader.error ?? toolError("Analyse interrompue.") }
    token.completedUnitCount = 1000
    return rows
}
