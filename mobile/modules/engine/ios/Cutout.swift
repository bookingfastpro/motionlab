import Foundation
import ImageIO
import CoreImage
import UIKit
import Vision

/// Mode Image : détourage du sujet (personne, animal, objet) avec Vision, comme « Copier le sujet » dans Photos.
/// Renvoie un PNG transparent dans le dossier temporaire. Demande iOS 17.
func cutoutSubject(_ url: URL) throws -> URL {
    let failure = { (text: String) in NSError(domain: "MotionLab", code: 2, userInfo: [NSLocalizedDescriptionKey: text]) }
    guard #available(iOS 17.0, *) else { throw failure("Le détourage demande iOS 17") }
    // photo redressée selon son orientation EXIF, limitée à 4 096 px
    let options: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceThumbnailMaxPixelSize: 4096,
    ]
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
        throw failure("Photo illisible")
    }
    let handler = VNImageRequestHandler(cgImage: image, options: [:])
    let request = VNGenerateForegroundInstanceMaskRequest()
    try handler.perform([request])
    guard let result = request.results?.first, !result.allInstances.isEmpty else {
        throw failure("Aucun sujet trouvé sur cette photo")
    }
    let buffer = try result.generateMaskedImage(ofInstances: result.allInstances, from: handler, croppedToInstancesExtent: false)
    let masked = CIImage(cvPixelBuffer: buffer)
    guard let cg = CIContext().createCGImage(masked, from: masked.extent),
          let data = UIImage(cgImage: cg).pngData() else {
        throw failure("Détourage impossible")
    }
    let dest = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".png")
    try data.write(to: dest)
    return dest
}
