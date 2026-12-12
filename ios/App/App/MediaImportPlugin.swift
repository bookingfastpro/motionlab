import Foundation
import UIKit
import Capacitor
import PhotosUI
import AVFoundation
import UniformTypeIdentifiers

/// Import natif des médias pour MotionLab.
///
/// - `pick` : sélecteur Photos d'iOS, **sans conversion** (la vidéo HEVC 4K reste telle quelle, alors que le
///   sélecteur web la convertit, ce qui prend de longues secondes). Le fichier est copié dans l'app
///   (copie instantanée sur APFS), puis on lit sa durée, sa taille et une vignette avec AVFoundation.
/// - `makeProxy` : copie de travail légère (720p, 30 i/s, H.264) pour un aperçu fluide. L'original sert à l'export.
@objc(MediaImportPlugin)
public class MediaImportPlugin: CAPPlugin, CAPBridgedPlugin, PHPickerViewControllerDelegate {
    public let identifier = "MediaImportPlugin"
    public let jsName = "MediaImport"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "pick", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "makeProxy", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "addAudio", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "extractAudio", returnType: CAPPluginReturnPromise)
    ]

    private var pickCall: CAPPluginCall?
    private let work = DispatchQueue(label: "motionlab.media", qos: .userInitiated)
    private let proxyQueue = DispatchQueue(label: "motionlab.proxy", qos: .utility)

    // MARK: - Dossiers et adresses

    private func mediaDir() throws -> URL {
        let base = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        let dir = base.appendingPathComponent("media", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    /// Adresse lisible par la vue web (capacitor://localhost/_capacitor_file_/…), lecture par morceaux comprise.
    private func webURL(_ url: URL) -> String {
        return bridge?.portablePath(fromLocalURL: url)?.absoluteString ?? url.absoluteString
    }

    // MARK: - Sélecteur Photos

    @objc func pick(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            var config = PHPickerConfiguration()
            config.selectionLimit = call.getInt("limit") ?? 0 // 0 = illimité
            config.preferredAssetRepresentationMode = .current // pas de conversion de format
            config.selection = .ordered
            config.filter = .any(of: [.videos, .images])
            let picker = PHPickerViewController(configuration: config)
            picker.delegate = self
            self.pickCall = call
            guard let vc = self.bridge?.viewController else {
                call.reject("Impossible d'ouvrir la photothèque")
                return
            }
            vc.present(picker, animated: true)
        }
    }

    public func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let call = pickCall else { return }
        pickCall = nil
        if results.isEmpty {
            call.resolve(["items": []])
            return
        }
        // Prévient la page tout de suite : elle affiche les cartes « Import… » sans attendre.
        notifyListeners("pickStart", data: ["count": results.count])

        let group = DispatchGroup()
        let lock = NSLock()
        var copied = [Int: [String: Any]]()

        for (index, result) in results.enumerated() {
            let provider = result.itemProvider
            let isVideo = provider.hasItemConformingToTypeIdentifier(UTType.movie.identifier)
            let typeId = isVideo ? UTType.movie.identifier : UTType.image.identifier
            let baseName = provider.suggestedName ?? (isVideo ? "Vidéo" : "Photo")
            group.enter()
            provider.loadFileRepresentation(forTypeIdentifier: typeId) { url, _ in
                defer { group.leave() }
                guard let url = url else { return }
                // Le fichier fourni est temporaire : on le copie dans l'app avant la fin de ce bloc.
                do {
                    let dir = try self.mediaDir()
                    let id = UUID().uuidString
                    var dest: URL
                    if isVideo {
                        let ext = url.pathExtension.isEmpty ? "mov" : url.pathExtension.lowercased()
                        dest = dir.appendingPathComponent("\(id).\(ext)")
                        try FileManager.default.copyItem(at: url, to: dest)
                    } else {
                        // photos (souvent HEIC) : on enregistre en JPEG, lisible partout
                        dest = dir.appendingPathComponent("\(id).jpg")
                        if let img = UIImage(contentsOfFile: url.path), let data = img.jpegData(compressionQuality: 0.92) {
                            try data.write(to: dest)
                        } else {
                            dest = dir.appendingPathComponent("\(id).\(url.pathExtension.lowercased())")
                            try FileManager.default.copyItem(at: url, to: dest)
                        }
                    }
                    let item: [String: Any] = [
                        "name": "\(baseName).\(dest.pathExtension)",
                        "type": isVideo ? "video" : "image",
                        "path": dest.path,
                        "url": self.webURL(dest)
                    ]
                    lock.lock(); copied[index] = item; lock.unlock()
                } catch {
                    CAPLog.print("MediaImport: copie impossible", error.localizedDescription)
                }
            }
        }

        group.notify(queue: work) {
            var items: [[String: Any]] = []
            for index in 0..<results.count {
                guard var item = copied[index] else { continue }
                let url = URL(fileURLWithPath: item["path"] as? String ?? "")
                if item["type"] as? String == "video" {
                    item.merge(self.videoInfo(url)) { $1 }
                } else {
                    item.merge(self.imageInfo(url)) { $1 }
                }
                items.append(item)
            }
            call.resolve(["items": items])
        }
    }

    // MARK: - Infos et vignettes

    private func videoInfo(_ url: URL) -> [String: Any] {
        let asset = AVURLAsset(url: url)
        let duration = CMTimeGetSeconds(asset.duration)
        var width: CGFloat = 0, height: CGFloat = 0, fps: Float = 0
        if let track = asset.tracks(withMediaType: .video).first {
            let size = track.naturalSize.applying(track.preferredTransform)
            width = abs(size.width)
            height = abs(size.height)
            fps = track.nominalFrameRate
        }
        let hasAudio = !asset.tracks(withMediaType: .audio).isEmpty
        var thumb = ""
        let generator = AVAssetImageGenerator(asset: asset)
        generator.appliesPreferredTrackTransform = true
        generator.maximumSize = CGSize(width: 360, height: 360)
        generator.requestedTimeToleranceBefore = .positiveInfinity
        generator.requestedTimeToleranceAfter = .positiveInfinity
        let at = CMTime(seconds: duration.isFinite ? min(0.5, duration / 3) : 0, preferredTimescale: 600)
        if let cg = try? generator.copyCGImage(at: at, actualTime: nil),
           let data = UIImage(cgImage: cg).jpegData(compressionQuality: 0.7) {
            thumb = "data:image/jpeg;base64," + data.base64EncodedString()
        }
        return [
            "duration": duration.isFinite ? duration : 0,
            "width": Double(width),
            "height": Double(height),
            "fps": Double(fps),
            "hasAudio": hasAudio,
            "thumb": thumb
        ]
    }

    private func imageInfo(_ url: URL) -> [String: Any] {
        guard let img = UIImage(contentsOfFile: url.path) else { return ["width": 0, "height": 0] }
        return ["width": Double(img.size.width * img.scale), "height": Double(img.size.height * img.scale)]
    }

    // MARK: - Copie de travail (proxy)

    @objc func makeProxy(_ call: CAPPluginCall) {
        guard let path = call.getString("path") else {
            call.reject("Chemin manquant")
            return
        }
        let maxSide = call.getInt("maxSide") ?? 1280
        // startAttempt : première méthode à essayer (0, 1 ou 2) ; force : refaire même si une copie existe
        // (l'app teste chaque copie et redemande une autre méthode si la vue web ne sait pas décoder l'image)
        let startAttempt = max(0, call.getInt("startAttempt") ?? 0)
        let force = call.getBool("force") ?? false
        let src = URL(fileURLWithPath: path)
        let dest = src.deletingPathExtension().appendingPathExtension("proxy.mp4")
        if force { try? FileManager.default.removeItem(at: dest) }
        if FileManager.default.fileExists(atPath: dest.path) {
            call.resolve(["path": dest.path, "url": webURL(dest), "skipped": false])
            return
        }
        proxyQueue.async {
            let asset = AVURLAsset(url: src)
            guard let track = asset.tracks(withMediaType: .video).first else {
                call.resolve(["skipped": true])
                return
            }
            let size = track.naturalSize.applying(track.preferredTransform)
            let longSide = max(abs(size.width), abs(size.height))
            // déjà léger (720p, 30 i/s ou moins) : la vidéo d'origine suffit (sauf si l'app demande une copie)
            if !force && longSide <= CGFloat(maxSide) && track.nominalFrameRate <= 31 {
                call.resolve(["skipped": true])
                return
            }
            let preset = maxSide <= 960 ? AVAssetExportPreset960x540 : AVAssetExportPreset1280x720
            // Plusieurs tentatives : la 4K HDR de l'iPhone fait parfois échouer la première.
            //  1) taille réduite + 30 i/s + couleurs converties en SDR (Rec. 709)
            //  2) taille réduite, sans retouche d'image
            //  3) qualité moyenne (le plus tolérant)
            let sdr: AVMutableVideoComposition = {
                let c = AVMutableVideoComposition(propertiesOf: asset)
                c.frameDuration = CMTime(value: 1, timescale: 30)
                c.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2
                c.colorTransferFunction = AVVideoTransferFunction_ITU_R_709_2
                c.colorYCbCrMatrix = AVVideoYCbCrMatrix_ITU_R_709_2
                return c
            }()
            let attempts: [(String, AVVideoComposition?)] = [
                (preset, sdr),
                (preset, nil),
                (AVAssetExportPresetMediumQuality, nil)
            ]
            var errors: [String] = []
            func attempt(_ i: Int) {
                if i >= attempts.count {
                    call.reject("Copie de travail impossible : " + errors.joined(separator: " / "))
                    return
                }
                let (name, composition) = attempts[i]
                guard let export = AVAssetExportSession(asset: asset, presetName: name) else {
                    errors.append("préréglage \(i + 1) indisponible")
                    attempt(i + 1)
                    return
                }
                let tmp = dest.deletingLastPathComponent().appendingPathComponent(UUID().uuidString + ".tmp.mp4")
                export.outputURL = tmp
                export.outputFileType = .mp4
                export.shouldOptimizeForNetworkUse = true
                if let composition = composition { export.videoComposition = composition }
                export.exportAsynchronously {
                    if export.status == .completed {
                        do {
                            try? FileManager.default.removeItem(at: dest)
                            try FileManager.default.moveItem(at: tmp, to: dest)
                            call.resolve(["path": dest.path, "url": self.webURL(dest), "skipped": false, "attempt": i + 1])
                        } catch {
                            errors.append(error.localizedDescription)
                            attempt(i + 1)
                        }
                    } else {
                        try? FileManager.default.removeItem(at: tmp)
                        errors.append("\(i + 1): \(export.error?.localizedDescription ?? "échec")")
                        attempt(i + 1)
                    }
                }
            }
            attempt(min(startAttempt, attempts.count))
        }
    }

    /// Son seul d'une vidéo (AAC .m4a), quand la copie de travail est impossible : sert à l'onde et au mixage,
    /// pour ne jamais charger l'original 4K entier dans l'app.
    @objc func extractAudio(_ call: CAPPluginCall) {
        guard let path = call.getString("path") else {
            call.reject("Chemin manquant")
            return
        }
        let src = URL(fileURLWithPath: path)
        let dest = src.deletingPathExtension().appendingPathExtension("audio.m4a")
        if FileManager.default.fileExists(atPath: dest.path) {
            call.resolve(["path": dest.path, "url": webURL(dest)])
            return
        }
        proxyQueue.async {
            let asset = AVURLAsset(url: src)
            guard !asset.tracks(withMediaType: .audio).isEmpty else {
                call.resolve(["none": true]) // pas de son
                return
            }
            guard let export = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetAppleM4A) else {
                call.reject("Extraction du son impossible")
                return
            }
            let tmp = dest.deletingLastPathComponent().appendingPathComponent(UUID().uuidString + ".tmp.m4a")
            export.outputURL = tmp
            export.outputFileType = .m4a
            export.exportAsynchronously {
                if export.status == .completed {
                    try? FileManager.default.removeItem(at: dest)
                    do {
                        try FileManager.default.moveItem(at: tmp, to: dest)
                        call.resolve(["path": dest.path, "url": self.webURL(dest)])
                    } catch {
                        call.reject("Extraction du son impossible : \(error.localizedDescription)")
                    }
                } else {
                    try? FileManager.default.removeItem(at: tmp)
                    call.reject("Extraction du son impossible : \(export.error?.localizedDescription ?? "échec")")
                }
            }
        }
    }

    // MARK: - Export : ajout du son

    /// Assemble la vidéo exportée (sans son) et le mixage audio (WAV) en un MP4 : vidéo recopiée telle quelle
    /// (aucune perte, rapide), son encodé en AAC par iOS. L'encodeur audio de la vue web n'est pas fiable sur iPhone.
    @objc func addAudio(_ call: CAPPluginCall) {
        guard let videoPath = call.getString("video"), let audioPath = call.getString("audio") else {
            call.reject("Fichiers manquants")
            return
        }
        work.async {
            do {
                let vURL = URL(fileURLWithPath: videoPath)
                let aURL = URL(fileURLWithPath: audioPath)
                let out = vURL.deletingLastPathComponent().appendingPathComponent(UUID().uuidString + ".mp4")
                let vAsset = AVURLAsset(url: vURL)
                let aAsset = AVURLAsset(url: aURL)
                guard let vTrack = vAsset.tracks(withMediaType: .video).first else {
                    call.reject("Vidéo illisible")
                    return
                }
                let writer = try AVAssetWriter(outputURL: out, fileType: .mp4)

                // vidéo : échantillons recopiés sans réencodage
                let vReader = try AVAssetReader(asset: vAsset)
                let vOut = AVAssetReaderTrackOutput(track: vTrack, outputSettings: nil)
                vReader.add(vOut)
                let hint = vTrack.formatDescriptions.first.map { $0 as! CMFormatDescription }
                let vIn = AVAssetWriterInput(mediaType: .video, outputSettings: nil, sourceFormatHint: hint)
                vIn.expectsMediaDataInRealTime = false
                vIn.transform = vTrack.preferredTransform
                writer.add(vIn)

                // son : PCM du WAV → AAC
                var aReader: AVAssetReader? = nil
                var aOut: AVAssetReaderTrackOutput? = nil
                var aIn: AVAssetWriterInput? = nil
                if let aTrack = aAsset.tracks(withMediaType: .audio).first {
                    let reader = try AVAssetReader(asset: aAsset)
                    let output = AVAssetReaderTrackOutput(track: aTrack, outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM])
                    reader.add(output)
                    let input = AVAssetWriterInput(mediaType: .audio, outputSettings: [
                        AVFormatIDKey: kAudioFormatMPEG4AAC,
                        AVNumberOfChannelsKey: 2,
                        AVSampleRateKey: 48000,
                        AVEncoderBitRateKey: 192000
                    ])
                    input.expectsMediaDataInRealTime = false
                    writer.add(input)
                    aReader = reader; aOut = output; aIn = input
                }

                guard writer.startWriting() else {
                    call.reject("Écriture impossible : \(writer.error?.localizedDescription ?? "")")
                    return
                }
                writer.startSession(atSourceTime: .zero)
                vReader.startReading()
                aReader?.startReading()

                let group = DispatchGroup()
                func pump(_ input: AVAssetWriterInput, _ output: AVAssetReaderOutput, _ label: String) {
                    group.enter()
                    var finished = false
                    input.requestMediaDataWhenReady(on: DispatchQueue(label: label)) {
                        while !finished && input.isReadyForMoreMediaData {
                            if let sample = output.copyNextSampleBuffer(), input.append(sample) { continue }
                            finished = true
                            input.markAsFinished()
                            group.leave()
                        }
                    }
                }
                pump(vIn, vOut, "motionlab.mux.video")
                if let input = aIn, let output = aOut { pump(input, output, "motionlab.mux.audio") }

                group.notify(queue: self.work) {
                    writer.finishWriting {
                        if writer.status == .completed {
                            call.resolve(["path": out.path])
                        } else {
                            call.reject("Assemblage impossible : \(writer.error?.localizedDescription ?? "erreur inconnue")")
                        }
                    }
                }
            } catch {
                call.reject("Assemblage impossible : \(error.localizedDescription)")
            }
        }
    }

    /// Supprime les fichiers d'un média (original et copie de travail).
    @objc func remove(_ call: CAPPluginCall) {
        let paths = call.getArray("paths", String.self) ?? []
        for p in paths { try? FileManager.default.removeItem(atPath: p) }
        call.resolve()
    }
}

/// Contrôleur Capacitor de l'app : enregistre les modules natifs propres à MotionLab.
class MotionLabViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(MediaImportPlugin())
    }
}
