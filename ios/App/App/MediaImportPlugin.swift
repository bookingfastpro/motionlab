import Foundation
import UIKit
import Capacitor
import PhotosUI
import AVFoundation
import VideoToolbox
import CoreImage
import UniformTypeIdentifiers

/// Import natif des médias pour MotionLab.
///
/// - `pick` : sélecteur Photos d'iOS, **sans conversion** (la vidéo HEVC 4K reste telle quelle, alors que le
///   sélecteur web la convertit, ce qui prend de longues secondes). Le fichier est copié dans l'app
///   (copie instantanée sur APFS), puis on lit sa durée, sa taille et une vignette avec AVFoundation.
/// - `makeProxy` : copie de travail légère (jusqu'à 60 i/s, H.264). L'original sert à l'export.
@objc(MediaImportPlugin)
public class MediaImportPlugin: CAPPlugin, CAPBridgedPlugin, PHPickerViewControllerDelegate, UIDocumentPickerDelegate {
    public let identifier = "MediaImportPlugin"
    public let jsName = "MediaImport"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "openPreview", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "controlPreview", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pick", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pickFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "importSound", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelSound", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "makeProxy", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scrubFrame", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "addAudio", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "exportMovie", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelExport", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "extractAudio", returnType: CAPPluginReturnPromise)
    ]

    private let monitor = LiveMonitor()
    @objc func openPreview(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let id = call.getString("id"), let plan = call.getObject("plan"),
                  let box = call.getObject("box"), let web = self.bridge?.webView,
                  let dir = try? self.mediaDir() else { call.reject("Aperçu indisponible"); return }
            self.monitor.open(id, plan, dir, web, call.getDouble("start") ?? 0, box,
                              Float(call.getDouble("volume") ?? 1), cold: call.getBool("cold") ?? false) { [weak self] event in
                self?.notifyListeners("previewClock", data: event)
            }
            call.resolve()
        }
    }

    @objc func controlPreview(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.monitor.control(call.getString("id") ?? "", call.getString("action") ?? "",
                                 call.getObject("box"), call.getDouble("volume").map { Float($0) })
            call.resolve()
        }
    }

    private var pickCall: CAPPluginCall?
    private var fileCall: CAPPluginCall?
    private let work = DispatchQueue(label: "motionlab.media", qos: .userInitiated)
    private let proxyQueue = DispatchQueue(label: "motionlab.proxy", qos: .utility)
    private let scrubQueue = DispatchQueue(label: "motionlab.scrub", qos: .userInitiated)
    private var scrubSource: (file: String, generator: AVAssetImageGenerator)?
    private var scrubRelease: DispatchWorkItem?

    // Lecture image par image indépendante de la surface vidéo de WKWebView à l'arrêt.
    @objc func scrubFrame(_ call: CAPPluginCall) {
        guard let file = call.getString("file"), !file.isEmpty, file != ".", file != "..",
              file == (file as NSString).lastPathComponent,
              let seconds = call.getDouble("time"), seconds.isFinite, seconds >= 0 else {
            call.reject("Position invalide")
            return
        }
        scrubQueue.async {
            do {
                if self.scrubSource?.file != file {
                    let url = try self.mediaDir().appendingPathComponent(file)
                    let generator = AVAssetImageGenerator(asset: AVURLAsset(url: url))
                    generator.appliesPreferredTrackTransform = true
                    generator.maximumSize = CGSize(width: 960, height: 960)
                    self.scrubSource = (file, generator)
                }
                self.scrubRelease?.cancel()
                let release = DispatchWorkItem { [weak self] in self?.scrubSource = nil }
                self.scrubRelease = release
                self.scrubQueue.asyncAfter(deadline: .now() + 2, execute: release)
                guard let generator = self.scrubSource?.generator else { throw ProxyError(message: "Image indisponible") }
                generator.requestedTimeToleranceBefore = .zero
                generator.requestedTimeToleranceAfter = .zero
                let time = CMTime(seconds: seconds, preferredTimescale: 60000)
                let cg: CGImage
                do {
                    cg = try generator.copyCGImage(at: time, actualTime: nil)
                } catch {
                    // Début décalé ou fin du proxy arrondie à l'image précédente.
                    generator.requestedTimeToleranceBefore = CMTime(value: 1, timescale: 10)
                    generator.requestedTimeToleranceAfter = CMTime(value: 1, timescale: 10)
                    cg = try generator.copyCGImage(at: time, actualTime: nil)
                }
                guard let data = UIImage(cgImage: cg).jpegData(compressionQuality: 0.85) else {
                    throw ProxyError(message: "Image illisible")
                }
                call.resolve(["image": "data:image/jpeg;base64," + data.base64EncodedString()])
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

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

    // Un seul ajout à la fois dans le panneau Son. Garder les MP3 hors du pont JS.
    private let soundQueue = DispatchQueue(label: "motionlab.sounds", qos: .userInitiated)
    private var soundDownload: (token: String, task: URLSessionDownloadTask)?

    @objc func cancelSound(_ call: CAPPluginCall) {
        soundQueue.async {
            if let current = self.soundDownload, current.token == call.getString("token") {
                current.task.cancel()
                self.soundDownload = nil
            }
            call.resolve()
        }
    }

    private func soundDuration(_ file: URL, bytes: Int?) -> Double? {
        guard let size = try? file.resourceValues(forKeys: [.fileSizeKey]).fileSize,
              size > 0, bytes == nil || size == bytes else { return nil }
        let asset = AVURLAsset(url: file)
        let seconds = CMTimeGetSeconds(asset.duration)
        guard asset.isPlayable, seconds.isFinite, seconds > 0,
              !asset.tracks(withMediaType: .audio).isEmpty else { return nil }
        return seconds
    }

    private func resolveSound(_ call: CAPPluginCall, _ file: URL, _ seconds: Double) {
        call.resolve(["path": file.path, "url": webURL(file), "duration": seconds])
    }

    private func saveSound(_ call: CAPPluginCall, source: URL, dest: URL, bytes: Int?) {
        let fm = FileManager.default
        let temp = dest.deletingLastPathComponent().appendingPathComponent(UUID().uuidString + ".mp3")
        do {
            try fm.copyItem(at: source, to: temp)
            defer { try? fm.removeItem(at: temp) }
            guard let duration = soundDuration(temp, bytes: bytes) else {
                call.reject("MP3 invalide", "SOUND_INVALID")
                return
            }
            try fm.moveItem(at: temp, to: dest)
            resolveSound(call, dest, duration)
        } catch { call.reject("Copie impossible", "SOUND_STORAGE") }
    }

    @objc func importSound(_ call: CAPPluginCall) {
        soundQueue.async {
            guard let id = call.getString("id"), let token = call.getString("token"),
                  let dir = try? self.mediaDir() else {
                call.reject("Dossier indisponible", "SOUND_STORAGE")
                return
            }
            let source: URL
            let bytes: Int
            if id.range(of: #"^fx-(0[1-9]|[1-4][0-9]|50)\z"#, options: .regularExpression) != nil {
                guard let bundled = Bundle.main.url(forResource: id, withExtension: "mp3", subdirectory: "public/sounds"),
                      let size = try? bundled.resourceValues(forKeys: [.fileSizeKey]).fileSize else {
                    call.reject("Bruitage absent", "SOUND_MISSING")
                    return
                }
                source = bundled
                bytes = size
            } else {
                guard id.range(of: #"^pd-[a-f0-9]{40}\z"#, options: .regularExpression) != nil,
                      let raw = call.getString("url"), let remote = URL(string: raw),
                      raw.hasPrefix("https://raw.githubusercontent.com/0lhi/FreePD/"),
                      remote.host == "raw.githubusercontent.com", remote.query == nil, remote.fragment == nil,
                      remote.path.range(of: #"^/0lhi/FreePD/[a-f0-9]{40}/[A-Za-z]+/[^/]+\.[Mm][Pp]3\z"#, options: .regularExpression) != nil,
                      let size = call.getInt("bytes"), (1...32_000_000).contains(size) else {
                    call.reject("Référence invalide", "SOUND_INVALID")
                    return
                }
                source = remote
                bytes = size
            }
            let cached = dir.appendingPathComponent("ml-v1-" + id + ".mp3")
            if let duration = self.soundDuration(cached, bytes: bytes) {
                self.resolveSound(call, cached, duration)
                return
            }
            // Conserver tout fichier déjà référencé par un autre projet.
            let dest = FileManager.default.fileExists(atPath: cached.path)
                ? dir.appendingPathComponent(UUID().uuidString + ".mp3") : cached
            if source.isFileURL {
                self.saveSound(call, source: source, dest: dest, bytes: bytes)
                return
            }
            self.soundDownload?.task.cancel()
            let task = URLSession.shared.downloadTask(with: source) { file, response, error in
                // L'URL temporaire n'est valable que pendant cette callback.
                self.soundQueue.sync {
                    guard self.soundDownload?.token == token else {
                        call.reject("Ajout annulé", "SOUND_CANCELLED")
                        return
                    }
                    self.soundDownload = nil
                    guard error == nil, let file = file, (response as? HTTPURLResponse)?.statusCode == 200 else {
                        call.reject("Téléchargement impossible", "SOUND_NETWORK")
                        return
                    }
                    self.saveSound(call, source: file, dest: dest, bytes: bytes)
                }
            }
            self.soundDownload = (token, task)
            task.resume()
        }
    }

    // Fichiers et iCloud : iOS télécharge une copie temporaire avant de la remettre à l'app.
    @objc func pickFile(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.fileCall == nil, let vc = self.bridge?.viewController,
                  vc.presentedViewController == nil else {
                call.reject("Ferme le sélecteur déjà ouvert.")
                return
            }
            let audioOnly = call.getBool("audioOnly") ?? false
            let types: [UTType] = audioOnly ? [.audio] : [.audio, .movie, .image]
            let picker = UIDocumentPickerViewController(forOpeningContentTypes: types, asCopy: true)
            picker.allowsMultipleSelection = !audioOnly
            picker.delegate = self
            self.fileCall = call
            vc.present(picker, animated: true)
        }
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        fileCall?.resolve(["items": []])
        fileCall = nil
    }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let call = fileCall else { return }
        fileCall = nil
        let music = call.getBool("audioOnly") ?? false
        work.async {
            var items: [[String: Any]] = []
            for url in urls {
                do {
                    let ext = url.pathExtension.lowercased()
                    let type = UTType(filenameExtension: ext)
                    let audio = music || type?.conforms(to: .audio) == true
                    let photo = !audio && type?.conforms(to: .image) == true
                    let dest = try self.mediaDir().appendingPathComponent(UUID().uuidString).appendingPathExtension(ext)
                    try FileManager.default.copyItem(at: url, to: dest)
                    var item: [String: Any] = ["name": url.lastPathComponent, "path": dest.path,
                        "url": self.webURL(dest), "type": audio ? "audio" : (photo ? "image" : "video")]
                    if audio {
                        let asset = AVURLAsset(url: dest)
                        let duration = CMTimeGetSeconds(asset.duration)
                        guard duration.isFinite, duration > 0, !asset.tracks(withMediaType: .audio).isEmpty,
                              asset.isPlayable else {
                            try? FileManager.default.removeItem(at: dest)
                            continue
                        }
                        item["duration"] = duration
                        item["hasAudio"] = true
                    } else if photo {
                        item.merge(self.imageInfo(dest)) { $1 }
                    } else {
                        item.merge(self.videoInfo(dest)) { $1 }
                        guard let duration = item["duration"] as? Double, duration > 0,
                              let width = item["width"] as? Double, width > 0 else {
                            try? FileManager.default.removeItem(at: dest)
                            continue
                        }
                    }
                    items.append(item)
                } catch { CAPLog.print("Import Fichiers impossible", error.localizedDescription) }
            }
            if items.isEmpty && !urls.isEmpty {
                call.reject("Fichier inaccessible ou format illisible sur cet appareil.")
            } else {
                call.resolve(["items": items, "failed": urls.count - items.count])
            }
        }
    }

    // MARK: - Sélecteur Photos

    @objc func pick(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            var config = PHPickerConfiguration()
            config.selectionLimit = call.getInt("limit") ?? 0 // 0 = illimité
            config.preferredAssetRepresentationMode = .current // pas de conversion de format
            config.selection = .ordered
            config.filter = call.getBool("imagesOnly") == true ? .images : .any(of: [.videos, .images])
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
            let isVideo = call.getBool("imagesOnly") != true && provider.hasItemConformingToTypeIdentifier(UTType.movie.identifier)
            let png = provider.hasItemConformingToTypeIdentifier(UTType.png.identifier)
            let typeId = isVideo ? UTType.movie.identifier : (png ? UTType.png.identifier : UTType.image.identifier)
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
                    } else if png || url.pathExtension.lowercased() == "png" {
                        dest = dir.appendingPathComponent("\(id).png")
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
        // startAttempt : première méthode à essayer (0 = copie de montage rapide, 1 à 3 = préréglages) ; force : refaire même si une copie existe
        // (l'app teste chaque copie et redemande une autre méthode si la vue web ne sait pas décoder l'image)
        let startAttempt = max(0, call.getInt("startAttempt") ?? 0)
        let force = call.getBool("force") ?? false
        let src = URL(fileURLWithPath: path)
        let fps = call.getInt("fps") == 60 ? 60 : 30
        let dest = src.deletingPathExtension().appendingPathExtension(fps == 60 ? "proxy60.mp4" : "proxy.mp4")
        if force { try? FileManager.default.removeItem(at: dest) }
        proxyQueue.async {
            func rate(_ url: URL) -> Int {
                guard fps == 60 else { return 30 }
                let actual = AVURLAsset(url: url).tracks(withMediaType: .video).first?.nominalFrameRate ?? 0
                return actual >= 55 ? 60 : 30
            }
            if FileManager.default.fileExists(atPath: dest.path) {
                call.resolve(["path": dest.path, "url": self.webURL(dest), "skipped": false, "fps": rate(dest)])
                return
            }
            let asset = AVURLAsset(url: src)
            guard let track = asset.tracks(withMediaType: .video).first else {
                call.resolve(["skipped": true])
                return
            }
            let size = track.naturalSize.applying(track.preferredTransform)
            let longSide = max(abs(size.width), abs(size.height))
            // Une source déjà légère peut être lue directement.
            if !force && longSide <= CGFloat(maxSide) && track.nominalFrameRate <= Float(fps) + 1 {
                call.resolve(["skipped": true])
                return
            }
            let preset = maxSide <= 960 ? AVAssetExportPreset960x540 : AVAssetExportPreset1280x720
            // Plusieurs tentatives : la 4K HDR de l'iPhone fait parfois échouer la première.
            //  1) taille réduite + cadence d'aperçu + couleurs converties en SDR (Rec. 709)
            //  2) taille réduite, sans retouche d'image
            //  3) qualité moyenne (le plus tolérant)
            let sdr: AVMutableVideoComposition = {
                let c = AVMutableVideoComposition(propertiesOf: asset)
                c.frameDuration = CMTime(value: 1, timescale: CMTimeScale(fps))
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
            // Les méthodes sont numérotées à partir de 1 : 1 = copie de montage rapide, 2 à 4 = préréglages d'iOS.
            func attempt(_ n: Int) {
                if n == 0 {
                    do {
                        try self.fastProxy(asset: asset, track: track, dest: dest, maxSide: maxSide, srcPath: path, fps: fps)
                        call.resolve(["path": dest.path, "url": self.webURL(dest), "skipped": false, "attempt": 1])
                    } catch {
                        errors.append("1: \(error.localizedDescription)")
                        attempt(1)
                    }
                    return
                }
                let i = n - 1
                if i >= attempts.count {
                    call.reject("Copie de travail impossible : " + errors.joined(separator: " / "))
                    return
                }
                let (name, composition) = attempts[i]
                guard let export = AVAssetExportSession(asset: asset, presetName: name) else {
                    errors.append("préréglage \(n + 1) indisponible")
                    attempt(n + 1)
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
                            call.resolve(["path": dest.path, "url": self.webURL(dest), "skipped": false, "attempt": n + 1, "fps": rate(dest)])
                        } catch {
                            errors.append(error.localizedDescription)
                            attempt(n + 1)
                        }
                    } else {
                        try? FileManager.default.removeItem(at: tmp)
                        errors.append("\(n + 1): \(export.error?.localizedDescription ?? "échec")")
                        attempt(n + 1)
                    }
                }
            }
            attempt(min(startAttempt, attempts.count + 1))
        }
    }

    private struct ProxyError: LocalizedError {
        let message: String
        var errorDescription: String? { return message }
    }

    /// Copie de montage : petite (960 px), H.264 sans images B et avec une image clé toutes les 10 images.
    /// Chaque position est donc atteinte presque instantanément quand on fait défiler la timeline, ce que les
    /// préréglages d'iOS (une image clé toutes les quelques secondes) ne permettent pas.
    /// La vidéo est décodée directement à la petite taille et convertie en SDR ; le son est recopié en AAC.
    private func fastProxy(asset: AVURLAsset, track: AVAssetTrack, dest: URL, maxSide: Int, srcPath: String, fps: Int) throws {
        let tmp = dest.deletingLastPathComponent().appendingPathComponent(UUID().uuidString + ".tmp.mp4")
        defer { try? FileManager.default.removeItem(at: tmp) }
        let reader = try AVAssetReader(asset: asset)
        let writer = try AVAssetWriter(outputURL: tmp, fileType: .mp4)
        writer.shouldOptimizeForNetworkUse = true

        let nat = track.naturalSize
        guard nat.width > 0, nat.height > 0 else { throw ProxyError(message: "taille inconnue") }
        let k = min(1, CGFloat(maxSide) / max(nat.width, nat.height))
        let w = max(2, Int((nat.width * k / 2).rounded()) * 2)
        let h = max(2, Int((nat.height * k / 2).rounded()) * 2)
        let color: [String: Any] = [
            AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
            AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
            AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2
        ]
        let vOut = AVAssetReaderTrackOutput(track: track, outputSettings: [
            kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange),
            kCVPixelBufferWidthKey as String: w,
            kCVPixelBufferHeightKey as String: h,
            AVVideoColorPropertiesKey: color
        ])
        vOut.alwaysCopiesSampleData = false
        guard reader.canAdd(vOut) else { throw ProxyError(message: "lecture de l'image impossible") }
        reader.add(vOut)

        let bitrate = max(900_000, Int(Double(w * h) * (fps == 60 ? 9.75 : 6.5)))
        let vSettings: [String: Any] = [
            AVVideoCodecKey: AVVideoCodecType.h264,
            AVVideoWidthKey: w,
            AVVideoHeightKey: h,
            AVVideoColorPropertiesKey: color,
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: bitrate,
                AVVideoMaxKeyFrameIntervalKey: 10,
                AVVideoAllowFrameReorderingKey: false,
                AVVideoExpectedSourceFrameRateKey: fps,
                AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel
            ] as [String: Any]
        ]
        guard writer.canApply(outputSettings: vSettings, forMediaType: .video) else { throw ProxyError(message: "réglages vidéo refusés") }
        let vIn = AVAssetWriterInput(mediaType: .video, outputSettings: vSettings)
        vIn.expectsMediaDataInRealTime = false
        vIn.transform = track.preferredTransform
        guard writer.canAdd(vIn) else { throw ProxyError(message: "écriture de l'image impossible") }
        writer.add(vIn)

        // Son : décodé puis réencodé en AAC stéréo (une copie brute échoue avec certains formats)
        var aOut: AVAssetReaderTrackOutput?
        var aIn: AVAssetWriterInput?
        if let aTrack = asset.tracks(withMediaType: .audio).first {
            var rate = 44100.0
            var channels = 2
            if let any = aTrack.formatDescriptions.first {
                let desc = any as! CMFormatDescription
                if let asbd = CMAudioFormatDescriptionGetStreamBasicDescription(desc)?.pointee {
                    if asbd.mSampleRate >= 8000 { rate = min(48000, asbd.mSampleRate) }
                    if asbd.mChannelsPerFrame == 1 { channels = 1 }
                }
            }
            let out = AVAssetReaderTrackOutput(track: aTrack, outputSettings: [
                AVFormatIDKey: kAudioFormatLinearPCM,
                AVLinearPCMBitDepthKey: 16,
                AVLinearPCMIsFloatKey: false,
                AVLinearPCMIsBigEndianKey: false,
                AVLinearPCMIsNonInterleaved: false,
                AVSampleRateKey: rate,
                AVNumberOfChannelsKey: channels
            ])
            out.alwaysCopiesSampleData = false
            let aSettings: [String: Any] = [
                AVFormatIDKey: kAudioFormatMPEG4AAC,
                AVSampleRateKey: rate,
                AVNumberOfChannelsKey: channels,
                AVEncoderBitRateKey: channels == 1 ? 96_000 : 128_000
            ]
            guard reader.canAdd(out), writer.canApply(outputSettings: aSettings, forMediaType: .audio) else {
                throw ProxyError(message: "son illisible")
            }
            let input = AVAssetWriterInput(mediaType: .audio, outputSettings: aSettings)
            input.expectsMediaDataInRealTime = false
            guard writer.canAdd(input) else { throw ProxyError(message: "écriture du son impossible") }
            reader.add(out)
            writer.add(input)
            aOut = out
            aIn = input
        }

        guard reader.startReading() else { throw ProxyError(message: reader.error?.localizedDescription ?? "lecture impossible") }
        guard writer.startWriting() else {
            reader.cancelReading()
            throw ProxyError(message: writer.error?.localizedDescription ?? "écriture impossible")
        }
        writer.startSession(atSourceTime: .zero)

        let total = max(0.1, CMTimeGetSeconds(asset.duration))
        let group = DispatchGroup()
        let frame = 1.0 / Double(fps)
        let downsample = track.nominalFrameRate > Float(fps) + 1 || track.nominalFrameRate <= 0
        var nextKeep = -1.0
        var lastNote = Date.distantPast
        var vDone = false
        var aDone = false
        let videoQueue = DispatchQueue(label: "motionlab.proxy.video", qos: .utility)
        let audioQueue = DispatchQueue(label: "motionlab.proxy.audio", qos: .utility)
        // AVFoundation lève une exception, fatale pour l'app, si une piste est close alors que
        // l'écriture a échoué ou a été annulée (passage en arrière-plan, espace insuffisant…).
        let close = { (input: AVAssetWriterInput) -> Void in
            if writer.status == .writing { input.markAsFinished() }
        }

        group.enter()
        vIn.requestMediaDataWhenReady(on: videoQueue) {
            if vDone { return }
            while vIn.isReadyForMoreMediaData {
                guard reader.status == .reading, let sample = vOut.copyNextSampleBuffer() else {
                    vDone = true
                    close(vIn)
                    group.leave()
                    return
                }
                let t = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sample))
                if !t.isFinite { continue }
                // Conserver tous les horodatages à 59,94 et 60 i/s. Limiter les sources 120/240.
                if downsample && t + 0.002 < nextKeep { continue }
                nextKeep = (nextKeep < 0 || t - nextKeep > frame) ? t + frame : nextKeep + frame
                if !vIn.append(sample) {
                    vDone = true
                    close(vIn)
                    group.leave()
                    return
                }
                if Date().timeIntervalSince(lastNote) > 0.4 {
                    lastNote = Date()
                    self.notifyListeners("proxyProgress", data: ["path": srcPath, "progress": min(1, max(0, t / total))])
                }
            }
        }
        if let aOut = aOut, let aIn = aIn {
            group.enter()
            aIn.requestMediaDataWhenReady(on: audioQueue) {
                if aDone { return }
                while aIn.isReadyForMoreMediaData {
                    guard reader.status == .reading, let sample = aOut.copyNextSampleBuffer(), aIn.append(sample) else {
                        aDone = true
                        close(aIn)
                        group.leave()
                        return
                    }
                }
            }
        }
        group.wait()

        if reader.status != .completed {
            let why = reader.error?.localizedDescription ?? writer.error?.localizedDescription ?? "lecture interrompue"
            reader.cancelReading()
            writer.cancelWriting()
            throw ProxyError(message: why)
        }
        guard writer.status == .writing else { throw ProxyError(message: writer.error?.localizedDescription ?? "écriture interrompue") }
        let finished = DispatchSemaphore(value: 0)
        writer.finishWriting { finished.signal() }
        finished.wait()
        guard writer.status == .completed else { throw ProxyError(message: writer.error?.localizedDescription ?? "écriture interrompue") }
        try? FileManager.default.removeItem(at: dest)
        try FileManager.default.moveItem(at: tmp, to: dest)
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

    // MARK: - Export séquentiel des originaux (sans aller-retour par le canvas)
    private let movieQueue = DispatchQueue(label: "motionlab.export", qos: .userInitiated)
    private var jobs: [String: Progress] = [:] // accès sur la file principale

    @objc func cancelExport(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let job = call.getString("job") { self.jobs[job]?.cancel() }
            call.resolve()
        }
    }

    @objc func exportMovie(_ call: CAPPluginCall) {
        guard let job = call.getString("job") else { call.reject("Export inconnu"); return }
        DispatchQueue.main.async {
            let token = Progress(totalUnitCount: 1)
            self.jobs[job] = token
            self.movieQueue.async {
                defer { DispatchQueue.main.async { self.jobs[job] = nil } }
                let dest = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".mp4")
                do {
                    var copying = false
                    func encode(_ retry: Bool, _ alternate: Bool? = nil) throws -> (codec: String, frames: [String]) {
                        copying = false
                        do {
                            return try self.writeMovie(call, job, token, dest, copying: &copying, retry: retry, alternate: alternate)
                        } catch {
                            guard !token.isCancelled, call.getBool("preview") != true else { throw error }
                            let refused = error as? EncoderRefused
                            guard (copying && !retry) || (refused != nil && alternate == nil) else { throw error }
                            try? FileManager.default.removeItem(at: dest)
                            return try encode(true, copying ? nil : refused.map { !$0.hevc })
                        }
                    }
                    let result = try encode(false)
                    let size = try dest.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
                    guard !token.isCancelled, size > 0 else { throw ProxyError(message: "Export interrompu") }
                    call.resolve(["uri": dest.absoluteString, "size": size, "codec": result.codec, "frames": result.frames, "copied": copying])
                } catch {
                    try? FileManager.default.removeItem(at: dest)
                    call.reject(error.localizedDescription)
                }
            }
        }
    }

    // Composition du modèle sur la file de préparation, jamais dans la boucle
    // d'affichage. Chaque décor est décodé une fois pour toute la séquence.
    private struct ModelLayer {
        let poses: [[NSNumber]]
        let crop: CGRect?
        let image: CGImage?
        let line: CGFloat, stroke: CGColor, shadow: CGFloat, glow: CGColor?

        init(_ value: JSObject) throws {
            let invalid = ProxyError(message: "Calque de modèle invalide")
            guard let frames = value["poses"] as? [[NSNumber]] else { throw invalid }
            poses = frames
            if let r = value["crop"] as? [NSNumber], r.count == 3 {
                crop = CGRect(x: r[0].intValue, y: r[1].intValue, width: r[2].intValue, height: r[2].intValue)
                image = nil
            } else {
                guard let text = value["data"] as? String, let data = Data(base64Encoded: text),
                      let bitmap = UIImage(data: data)?.cgImage else { throw invalid }
                image = bitmap
                crop = nil
            }
            func color(_ key: String) -> CGColor? {
                guard let hex = value[key] as? String, hex.count == 7,
                      let rgb = UInt32(hex.dropFirst(), radix: 16) else { return nil }
                return UIColor(red: CGFloat(rgb >> 16) / 255, green: CGFloat((rgb >> 8) & 255) / 255,
                               blue: CGFloat(rgb & 255) / 255, alpha: 1).cgColor
            }
            line = CGFloat((value["line"] as? NSNumber)?.doubleValue ?? 0)
            shadow = CGFloat((value["shadow"] as? NSNumber)?.doubleValue ?? 0)
            stroke = color("stroke") ?? UIColor.white.cgColor
            glow = color("glow")
        }

        func draw(_ ctx: CGContext, _ grid: CGImage, _ index: Int) {
            guard poses.indices.contains(index), poses[index].count == 15 else { return }
            let p = poses[index].map { CGFloat($0.doubleValue) }
            guard p[0] > 0, abs(p[4]) > 0.0001, abs(p[5]) > 0.0001,
                  let bitmap = image ?? crop.flatMap({ grid.cropping(to: $0) }) else { return }
            ctx.saveGState()
            defer { ctx.restoreGState() }
            ctx.setAlpha(min(1, p[0]))
            ctx.translateBy(x: p[1], y: p[2])
            ctx.rotate(by: p[3])
            ctx.scaleBy(x: p[4], y: p[5])
            let rect = CGRect(x: p[6], y: p[7], width: p[8], height: p[9])
            let path = CGPath(roundedRect: rect, cornerWidth: p[10], cornerHeight: p[10], transform: nil)
            if shadow > 0 {
                ctx.saveGState()
                ctx.setShadow(offset: CGSize(width: 0, height: glow == nil ? 6.48 * shadow : 0),
                              blur: (glow == nil ? 18 : 21.6) * shadow,
                              color: glow ?? UIColor.black.withAlphaComponent(0.55 * shadow).cgColor)
                ctx.setFillColor(UIColor.black.cgColor)
                ctx.addPath(path)
                ctx.fillPath()
                ctx.restoreGState()
            }
            ctx.addPath(path)
            ctx.clip()
            ctx.saveGState()
            ctx.translateBy(x: p[11], y: p[12] + p[14])
            ctx.scaleBy(x: 1, y: -1)
            ctx.draw(bitmap, in: CGRect(x: 0, y: 0, width: p[13], height: p[14]))
            ctx.restoreGState()
            if line > 0 {
                ctx.setStrokeColor(stroke)
                ctx.setLineWidth(line * 2)
                ctx.addPath(path)
                ctx.strokePath()
            }
        }
    }

    private struct EncoderRefused: LocalizedError {
        let hevc: Bool
        let message: String
        var errorDescription: String? { message }
    }

    // Interroger l'appareil à la résolution de sortie, sans présumer du modèle d'iPhone.
    private func hardwareEncoder(_ codec: CMVideoCodecType, _ width: Int, _ height: Int) -> Bool {
        guard #available(iOS 17.4, *) else { return false }
        let spec = [kVTVideoEncoderSpecification_RequireHardwareAcceleratedVideoEncoder as String: true]
        var properties: CFDictionary?
        return VTCopySupportedPropertyDictionaryForEncoder(width: Int32(width), height: Int32(height),
            codecType: codec, encoderSpecification: spec as CFDictionary, encoderIDOut: nil,
            supportedPropertiesOut: &properties) == noErr
    }

    // Une file par flux : l'attente de la prochaine image ne retient jamais l'AAC.
    // La surveillance se fait hors de ces files, même si copyNextSampleBuffer bloque.
    private final class MoviePump: @unchecked Sendable {
        let source: AVAssetReaderOutput
        let input: AVAssetWriterInput
        let writer: AVAssetWriter
        let queue: DispatchQueue
        private let lock = NSLock()
        private var stopped = false
        private var position = -1.0
        private var finished = false
        private var failed = false
        private var last = ProcessInfo.processInfo.systemUptime

        init(_ pair: (AVAssetReaderOutput, AVAssetWriterInput), _ writer: AVAssetWriter) {
            source = pair.0
            input = pair.1
            self.writer = writer
            queue = DispatchQueue(label: "motionlab.export." + input.mediaType.rawValue, qos: .userInitiated)
        }

        func snapshot() -> (time: Double, finished: Bool, failed: Bool, last: Double) {
            lock.lock(); defer { lock.unlock() }
            return (position, finished, failed, last)
        }

        func stop() {
            lock.lock()
            stopped = true
            lock.unlock()
        }

        // Vrai quand plus aucun appel n'est en cours sur la file de ce flux.
        func idle(within seconds: Double) -> Bool {
            let done = DispatchSemaphore(value: 0)
            queue.async { done.signal() }
            return done.wait(timeout: .now() + seconds) == .success
        }

        private var halted: Bool {
            lock.lock(); defer { lock.unlock() }
            return stopped
        }

        private func consume() -> Bool {
            if halted { return false }
            guard let sample = source.copyNextSampleBuffer() else {
                // Clore une piste après un échec ou une annulation lève une exception fatale.
                if !halted && writer.status == .writing { input.markAsFinished() }
                lock.lock()
                finished = true
                lock.unlock()
                return false
            }
            if halted { return false }
            let ok = input.append(sample)
            let pts = CMSampleBufferGetPresentationTimeStamp(sample).seconds
            lock.lock()
            failed = !ok
            position = max(position, pts)
            last = ProcessInfo.processInfo.systemUptime
            lock.unlock()
            return ok
        }

        func start() {
            input.requestMediaDataWhenReady(on: queue) { [weak self] in
                guard let self else { return }
                let status = self.snapshot()
                guard !status.finished && !status.failed else { return }
                while self.input.isReadyForMoreMediaData {
                    if !autoreleasepool(invoking: { self.consume() }) { break }
                }
            }
        }
    }

    private func pumpMovie(_ streams: [(AVAssetReaderOutput, AVAssetWriterInput)], _ reader: AVAssetReader,
                           _ writer: AVAssetWriter, _ job: String, _ token: Progress, _ duration: Double,
                           _ copied: Bool, _ codec: String) throws -> Double {
        let pumps = streams.map { MoviePump($0, writer) }
        var reported = -1.0
        // L'appelant annule la lecture et l'écriture juste après : attendre que les files
        // aient rendu la main, sinon une image peut être ajoutée à un fichier déjà annulé.
        defer {
            pumps.forEach { $0.stop() }
            let blocked = pumps.filter { !$0.idle(within: 3) }
            if !blocked.isEmpty {
                if reader.status == .reading { reader.cancelReading() }
                blocked.forEach { _ = $0.idle(within: 3) }
            }
        }
        pumps.forEach { $0.start() }
        while true {
            let states = pumps.map { $0.snapshot() }
            guard !token.isCancelled else { throw ProxyError(message: "Export annulé") }
            if reader.status == .failed || writer.status != .writing || states.contains(where: { $0.failed }) {
                throw ProxyError(message: reader.error?.localizedDescription ?? writer.error?.localizedDescription ?? "Écriture du MP4 interrompue")
            }
            let videoTime = states[0].time
            if states.allSatisfy({ $0.finished }) { return videoTime }
            let now = ProcessInfo.processInfo.systemUptime
            if now - (states.map { $0.last }.max() ?? now) > 20 {
                throw EncoderRefused(hevc: codec == "HEVC", message: "Aucune donnée reçue pendant 20 s (" + codec + ")")
            }
            if now - reported > 0.12 {
                reported = now
                let event: JSObject = ["job": job, "progress": max(0, min(1, videoTime / duration)),
                                       "copied": copied, "codec": codec]
                notifyListeners("exportProgress", data: event)
            }
            Thread.sleep(forTimeInterval: 0.04)
        }
    }

    // Horloge vidéo pour les montages photo et les plages sans rush (ex. musique
    // plus longue que la vidéo). Une seule image, indépendante de la durée.
    private func makeClock(_ url: URL, _ length: CMTime) throws -> AVURLAsset {
        let error = ProxyError(message: "Création du support de montage impossible")
        let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
        let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
            AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: 64, AVVideoHeightKey: 64])
        let adapter = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input,
            sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
                kCVPixelBufferWidthKey as String: 64, kCVPixelBufferHeightKey as String: 64])
        guard writer.canAdd(input) else { throw error }
        writer.add(input)
        guard writer.startWriting() else { throw writer.error ?? error }
        defer { if writer.status == .writing { writer.cancelWriting() } }
        writer.startSession(atSourceTime: .zero)
        var pixel: CVPixelBuffer?
        guard let pool = adapter.pixelBufferPool,
              CVPixelBufferPoolCreatePixelBuffer(nil, pool, &pixel) == kCVReturnSuccess,
              let frame = pixel else { throw error }
        CIContext().render(CIImage(color: .black).cropped(to: CGRect(x:0,y:0,width:64,height:64)), to: frame)
        guard adapter.append(frame, withPresentationTime: .zero) else { throw writer.error ?? error }
        input.markAsFinished()
        writer.endSession(atSourceTime: length)
        let done = DispatchSemaphore(value: 0)
        writer.finishWriting { done.signal() }
        guard done.wait(timeout: .now()+15) == .success, writer.status == .completed else { throw error }
        return AVURLAsset(url: url)
    }

    private func writeMovie(_ call: CAPPluginCall, _ job: String, _ token: Progress, _ dest: URL,
                            copying: inout Bool, retry: Bool, alternate: Bool?) throws -> (codec: String, frames: [String]) {
        let preview = call.getBool("preview") == true
        let composition = preview ? nil : call.getObject("composition")
        let invalid = ProxyError(message: "Composition incompatible avec le rendu natif")
        guard let clips = call.getArray("video", JSObject.self), !clips.isEmpty || composition != nil,
              let sounds = call.getArray("audio", JSObject.self),
              let width = call.getInt("width"), let height = call.getInt("height"),
              let fps = call.getInt("fps"), let bitrate = call.getInt("bitrate"),
              (1...120).contains(fps), (2...4096).contains(width), (2...4096).contains(height),
              let hex = call.getString("background"), let rgb = UInt32(hex.dropFirst(), radix: 16) else { throw invalid }
        let color = UIColor(red: CGFloat(rgb >> 16) / 255, green: CGFloat((rgb >> 8) & 255) / 255,
                            blue: CGFloat(rgb & 255) / 255, alpha: 1).cgColor
        let dir = try mediaDir()
        var workspace: URL?
        if !preview, let key = call.getString("workspace") {
            guard key.range(of: #"^ml-render-[0-9a-f]{32}\z"#, options: .regularExpression) != nil else { throw invalid }
            workspace = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?
                .appendingPathComponent(key, isDirectory:true)
        }
        var assets: [String: AVURLAsset] = [:]
        func asset(_ c: JSObject) throws -> AVURLAsset {
            guard let file = c["file"] as? String, file == (file as NSString).lastPathComponent,
                  file != "..", file != "." else { throw invalid }
            if let existing = assets[file] { return existing }
            let folder = file.hasPrefix("source-") ? (workspace ?? dir) : dir
            let source = AVURLAsset(url: folder.appendingPathComponent(file),
                                    options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
            assets[file] = source
            return source
        }
        func time(_ seconds: Double) -> CMTime { CMTime(seconds: seconds, preferredTimescale: 60000) }
        func number(_ c: JSObject, _ key: String, _ fallback: Double = 0) -> Double {
            (c[key] as? NSNumber)?.doubleValue ?? fallback
        }
        var comp = AVMutableComposition()
        guard let track = comp.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else { throw invalid }
        let size = CGSize(width: CGFloat(width), height: CGFloat(height))
        var video = AVMutableVideoComposition()
        video.renderSize = size
        video.frameDuration = CMTime(value: 1, timescale: CMTimeScale(fps))
        video.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2
        video.colorTransferFunction = AVVideoTransferFunction_ITU_R_709_2
        video.colorYCbCrMatrix = AVVideoYCbCrMatrix_ITU_R_709_2
        var instructions: [AVMutableVideoCompositionInstruction] = []
        var cursor = CMTime.zero
        let tiled = preview && call.getBool("tiled") == true
        let scene = tiled ? call.getObject("scene") : nil
        let outW = (scene?["width"] as? NSNumber)?.intValue ?? width
        let outH = (scene?["height"] as? NSNumber)?.intValue ?? height
        let modelLayers = try (scene?["layers"] as? [JSObject] ?? []).map { try ModelLayer($0) }
        if scene != nil && (modelLayers.isEmpty || !(2...960).contains(outW) || !(2...960).contains(outH)) { throw invalid }
        var videoTracks = [track]
        var copyFormat: CMFormatDescription?
        var copyTransform = CGAffineTransform.identity
        var tiles = [AVMutableVideoCompositionLayerInstruction]()
        for c in clips {
            guard !token.isCancelled, let source = try asset(c).tracks(withMediaType: .video).first else { throw invalid }
            let from = number(c, "from"), length = number(c, "to") - from, speed = number(c, "speed", 1)
            guard length > 0, speed > 0 else { throw invalid }
            let range = CMTimeRange(start: time(from), duration: time(length))
            let duration = time(length / speed)
            let at = tiled ? time(number(c, "start")) : cursor
            if tiled && !tiles.isEmpty {
                guard let extra = comp.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else { throw invalid }
                videoTracks.append(extra)
            }
            guard let target = videoTracks.last else { throw invalid }
            try target.insertTimeRange(range, of: source, at: at)
            if speed != 1 { target.scaleTimeRange(CMTimeRange(start: at, duration: range.duration), toDuration: duration) }
            let bounds = CGRect(origin: .zero, size: source.naturalSize).applying(source.preferredTransform)
            guard bounds.width > 0, bounds.height > 0 else { throw invalid }
            // Un seul rush entier sans transformation. Une coupe arbitraire
            // pourrait commencer entre deux images clés et doit être réencodée.
            if !preview, !retry, call.getBool("allowCopy") == true, clips.count == 1,
               from == 0, speed == 1, source.timeRange.start == .zero,
               abs(source.timeRange.duration.seconds - length) < 0.0001,
               bounds.size == size, abs(Double(source.nominalFrameRate) - Double(fps)) < 0.01,
               source.estimatedDataRate > 0, source.estimatedDataRate <= Float(bitrate),
               source.formatDescriptions.count == 1,
               let format = source.formatDescriptions.first.map({ $0 as! CMFormatDescription }) {
                let codec = CMFormatDescriptionGetMediaSubType(format)
                if codec == kCMVideoCodecType_H264 || codec == kCMVideoCodecType_HEVC {
                    copyFormat = format
                    copyTransform = source.preferredTransform
                }
            }
            if tiled {
                let index = Int(number(c, "tile"))
                guard clips.count <= 4, clips.indices.contains(index) else { throw invalid }
                let side = size.width / (clips.count == 1 ? 1 : 2)
                let transform = source.preferredTransform
                    .concatenating(CGAffineTransform(translationX: -bounds.minX, y: -bounds.minY))
                    .concatenating(CGAffineTransform(scaleX: side / bounds.width, y: side / bounds.height))
                    .concatenating(CGAffineTransform(translationX: CGFloat(index % 2) * side, y: CGFloat(index / 2) * side))
                let tile = AVMutableVideoCompositionLayerInstruction(assetTrack: target)
                tile.setTransform(transform, at: .zero)
                tiles.append(tile)
                cursor = CMTimeMaximum(cursor, CMTimeAdd(at, duration))
                continue
            }
            let sx = size.width / bounds.width, sy = size.height / bounds.height
            let fit = (c["cover"] as? Bool == true ? max(sx, sy) : min(sx, sy)) * CGFloat(number(c, "scale", 1))
            let transform = source.preferredTransform
                .concatenating(CGAffineTransform(translationX: -bounds.midX, y: -bounds.midY))
                .concatenating(CGAffineTransform(scaleX: c["flip"] as? Bool == true ? -fit : fit, y: fit))
                .concatenating(CGAffineTransform(rotationAngle: CGFloat(number(c, "rot")) * .pi / 180))
                .concatenating(CGAffineTransform(translationX: size.width * (0.5 + CGFloat(number(c, "x"))),
                                                  y: size.height * (0.5 + CGFloat(number(c, "y")))))
            let layer = AVMutableVideoCompositionLayerInstruction(assetTrack: track)
            layer.setTransform(transform, at: cursor)
            let instruction = AVMutableVideoCompositionInstruction()
            instruction.timeRange = CMTimeRange(start: cursor, duration: duration)
            instruction.backgroundColor = color
            instruction.layerInstructions = [layer]
            instructions.append(instruction)
            cursor = CMTimeAdd(cursor, duration)
        }
        if tiled {
            let group = AVMutableVideoCompositionInstruction()
            group.timeRange = CMTimeRange(start: .zero, duration: cursor)
            group.backgroundColor = color
            group.layerInstructions = tiles
            instructions.append(group)
        }
        if var plan = composition {
            // Instance indépendante du lecteur. Aucun proxy, aucun AVPlayer
            // et aucune recherche image par image dans la vue web.
            guard clips.isEmpty, number(plan, "length") > 0 else { throw invalid }
            plan["audio"] = [JSObject]()
            plan["width"] = width
            plan["height"] = height
            plan["background"] = hex
            let movie = try LiveComposition(plan, dir, token, exportFPS: Int32(fps), workspace: workspace)
            guard let rendered = movie.video else { throw invalid }
            comp = movie.composition
            video = rendered
            cursor = time(number(plan, "length"))
            if movie.needsClock, let workspace {
                let url = workspace.appendingPathComponent(UUID().uuidString+".mp4")
                let clock = try makeClock(url,cursor)
                guard let src = clock.tracks(withMediaType:.video).first,
                      let lane = comp.addMutableTrack(withMediaType:.video,preferredTrackID:kCMPersistentTrackID_Invalid) else { throw invalid }
                try lane.insertTimeRange(src.timeRange,of:src,at:.zero)
                lane.scaleTimeRange(CMTimeRange(start:.zero,duration:src.timeRange.duration),toDuration:cursor)
            }
        } else {
            video.instructions = instructions
        }
        var params: [AVMutableAudioMixInputParameters] = []
        var audioTracks: [AVMutableCompositionTrack] = []
        if let path = call.getString("mixFile"), let url = URL(string: path), url.isFileURL {
            let wav = AVURLAsset(url: url)
            guard let src = wav.tracks(withMediaType: .audio).first,
                  let dst = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) else { throw invalid }
            try dst.insertTimeRange(CMTimeRange(start: .zero, duration: CMTimeMinimum(wav.duration, cursor)), of: src, at: .zero)
            audioTracks.append(dst)
        } else {
            // Les pistes non superposées partagent un même décodeur.
            var ends: [Double] = []
            for c in sounds {
                guard !token.isCancelled else { throw invalid }
                guard let src = try asset(c).tracks(withMediaType: .audio).first else {
                    if !preview && c["optional"] as? Bool == true { continue }
                    throw ProxyError(message:"Piste audio introuvable dans un média du montage.")
                }
                let start = number(c, "start"), from = number(c, "from"), length = number(c, "to") - from
                let begin = max(from, src.timeRange.start.seconds)
                let end = min(from + length, CMTimeRangeGetEnd(src.timeRange).seconds)
                if end <= begin && !preview { continue }
                let index = ends.firstIndex(where: { $0 <= start + 0.00001 }) ?? ends.count
                if index == ends.count {
                    guard let dst = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) else { throw invalid }
                    audioTracks.append(dst)
                    params.append(AVMutableAudioMixInputParameters(track: dst))
                    ends.append(0)
                }
                guard end > begin else { throw invalid }
                let range = CMTimeRange(start: time(begin), duration: time(end - begin))
                let speed = tiled || !preview ? number(c, "speed", 1) : 1
                guard speed > 0 else { throw invalid }
                let offset = speed == 1 ? CMTimeSubtract(range.start, time(from)) : time((begin - from) / speed)
                let at = CMTimeAdd(time(start), offset)
                try audioTracks[index].insertTimeRange(range, of: src, at: at)
                if speed != 1 {
                    audioTracks[index].scaleTimeRange(CMTimeRange(start: at, duration: range.duration),
                                                       toDuration: time((end - begin) / speed))
                }
                let volume = Float(number(c, "volume", 1))
                let fadeIn = number(c, "fadeIn"), fadeOut = number(c, "fadeOut")
                if !preview && fadeIn > 0 {
                    params[index].setVolumeRamp(fromStartVolume: 0, toEndVolume: volume,
                        timeRange: CMTimeRange(start: time(start), duration: time(fadeIn)))
                } else { params[index].setVolume(volume, at: at) }
                if !preview && fadeOut > 0 {
                    params[index].setVolumeRamp(fromStartVolume: volume, toEndVolume: 0,
                        timeRange: CMTimeRange(start: time(start + length / speed - fadeOut), duration: time(fadeOut)))
                }
                ends[index] = start + length / speed
            }
        }
        let reader = try AVAssetReader(asset: comp)
        reader.timeRange = CMTimeRange(start: .zero, duration: cursor)
        let sources = comp.tracks(withMediaType: .video)
        guard !sources.isEmpty else { throw invalid }
        let output: AVAssetReaderOutput
        if copyFormat != nil {
            copying = true
            output = AVAssetReaderTrackOutput(track: track, outputSettings: nil)
        } else {
            let pixelFormat = composition == nil ? kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange : kCVPixelFormatType_32BGRA
            let rendered = AVAssetReaderVideoCompositionOutput(videoTracks: sources, videoSettings: [
                kCVPixelBufferPixelFormatTypeKey as String: Int(pixelFormat)
            ])
            rendered.videoComposition = video
            output = rendered
        }
        output.alwaysCopiesSampleData = false
        guard reader.canAdd(output) else { throw invalid }
        reader.add(output)
        let writer = try AVAssetWriter(outputURL: dest, fileType: .mp4)
        var hevc = !preview && (max(width, height) >= 3840 || fps > 60)
        if let alternate {
            hevc = alternate
        } else if !preview && copyFormat == nil {
            let preferred = hevc ? kCMVideoCodecType_HEVC : kCMVideoCodecType_H264
            let other = hevc ? kCMVideoCodecType_H264 : kCMVideoCodecType_HEVC
            if !hardwareEncoder(preferred, outW, outH) && hardwareEncoder(other, outW, outH) {
                hevc.toggle()
            }
        }
        var settings: [String: Any] = [
            AVVideoCodecKey: hevc ? AVVideoCodecType.hevc : AVVideoCodecType.h264,
            AVVideoWidthKey: outW, AVVideoHeightKey: outH,
            AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: bitrate,
                AVVideoExpectedSourceFrameRateKey: fps, AVVideoMaxKeyFrameIntervalKey: preview ? 12 : fps * 2]
        ]
        let input: AVAssetWriterInput
        if let hint = copyFormat {
            hevc = CMFormatDescriptionGetMediaSubType(hint) == kCMVideoCodecType_HEVC
            input = AVAssetWriterInput(mediaType: .video, outputSettings: nil, sourceFormatHint: hint)
            input.transform = copyTransform
        } else {
            if !preview && alternate == nil && !writer.canApply(outputSettings: settings, forMediaType: .video) {
                hevc.toggle()
                settings[AVVideoCodecKey] = hevc ? AVVideoCodecType.hevc : AVVideoCodecType.h264
            }
            guard writer.canApply(outputSettings: settings, forMediaType: .video) else { throw invalid }
            input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
        }
        let adapter = scene == nil ? nil : AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input,
            sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
                kCVPixelBufferWidthKey as String: outW, kCVPixelBufferHeightKey as String: outH,
                kCVPixelBufferCGBitmapContextCompatibilityKey as String: true])
        guard writer.canAdd(input) else { throw invalid }
        writer.add(input)
        var streams: [(AVAssetReaderOutput, AVAssetWriterInput)] = [(output, input)]
        if !audioTracks.isEmpty {
            let sound = AVAssetReaderAudioMixOutput(audioTracks: audioTracks, audioSettings: [
                AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 48000, AVNumberOfChannelsKey: 2
            ])
            if !params.isEmpty {
                let mix = AVMutableAudioMix()
                mix.inputParameters = params
                sound.audioMix = mix
            }
            let aac = AVAssetWriterInput(mediaType: .audio, outputSettings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 48000,
                AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: 192000
            ])
            guard reader.canAdd(sound), writer.canAdd(aac) else { throw invalid }
            reader.add(sound)
            writer.add(aac)
            streams.append((sound, aac))
        }
        defer {
            if reader.status == .reading { reader.cancelReading() }
            if writer.status == .writing { writer.cancelWriting() }
        }
        guard writer.startWriting() else {
            throw EncoderRefused(hevc: hevc, message: writer.error?.localizedDescription ?? "Encodeur indisponible")
        }
        guard reader.startReading() else { throw ProxyError(message: reader.error?.localizedDescription ?? "Lecture des médias impossible") }
        writer.startSession(atSourceTime: .zero)
        let context = CIContext(options: [.cacheIntermediates: false])
        var lastSample = ProcessInfo.processInfo.systemUptime
        var videoEnd = -1.0
        let cuts = preview && !tiled ? clips.dropFirst().map { number($0, "start") } : []
        var frames = [String]()
        if !preview {
            do {
                videoEnd = try pumpMovie(streams, reader, writer, job, token, cursor.seconds,
                                         copyFormat != nil, hevc ? "HEVC" : "H.264")
            } catch {
                if writer.status == .failed && reader.status != .failed && !copying {
                    throw EncoderRefused(hevc: hevc, message: error.localizedDescription)
                }
                throw error
            }
        }
        while preview && !streams.isEmpty {
            guard !token.isCancelled, writer.status == .writing, reader.status != .failed else { throw invalid }
            var advanced = false
            for i in streams.indices.reversed() {
                let (src, dst) = streams[i]
                if !dst.isReadyForMoreMediaData { continue }
                advanced = true
                try autoreleasepool {
                    guard let sample = src.copyNextSampleBuffer() else {
                        guard reader.status != .failed else { throw invalid }
                        dst.markAsFinished()
                        streams.remove(at: i)
                        return
                    }
                    if dst === input, let adapter = adapter {
                        guard let pool = adapter.pixelBufferPool, let source = CMSampleBufferGetImageBuffer(sample) else { throw invalid }
                        var result: CVPixelBuffer?
                        guard CVPixelBufferPoolCreatePixelBuffer(nil, pool, &result) == kCVReturnSuccess,
                              let buffer = result else { throw invalid }
                        let timeStamp = CMSampleBufferGetPresentationTimeStamp(sample)
                        let index = Int((timeStamp.seconds * Double(fps)).rounded())
                        let ci = CIImage(cvPixelBuffer: source)
                        guard let grid = context.createCGImage(ci, from: ci.extent) else { throw invalid }
                        do {
                            guard CVPixelBufferLockBaseAddress(buffer, []) == kCVReturnSuccess else { throw invalid }
                            defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
                            let info = CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue
                            guard let ctx = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: outW, height: outH,
                                bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
                                space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: info) else { throw invalid }
                            ctx.translateBy(x: 0, y: CGFloat(outH))
                            ctx.scaleBy(x: 1, y: -1)
                            ctx.setFillColor(color)
                            ctx.fill(CGRect(x: 0, y: 0, width: outW, height: outH))
                            for layer in modelLayers { layer.draw(ctx, grid, index) }
                        }
                        guard adapter.append(buffer, withPresentationTime: timeStamp) else { throw invalid }
                    } else if !dst.append(sample) { throw invalid }
                    lastSample = ProcessInfo.processInfo.systemUptime
                    if dst !== input { return }
                    videoEnd = max(videoEnd, CMSampleBufferGetPresentationTimeStamp(sample).seconds)
                    // Image entrante déjà cadrée, sans relire le fichier au raccord.
                    if frames.count < cuts.count && videoEnd + 0.0001 >= cuts[frames.count] {
                        guard let buffer = CMSampleBufferGetImageBuffer(sample) else { throw invalid }
                        let image = CIImage(cvPixelBuffer: buffer)
                        guard let cg = context.createCGImage(image, from: image.extent),
                              let data = UIImage(cgImage: cg).jpegData(compressionQuality: 0.86) else { throw invalid }
                        frames.append("data:image/jpeg;base64," + data.base64EncodedString())
                    }
                }
            }
            if !advanced {
                if ProcessInfo.processInfo.systemUptime - lastSample > 20 { throw invalid }
                Thread.sleep(forTimeInterval: 0.002)
            }
        }
        guard videoEnd >= 0, videoEnd + 2.0 / Double(fps) >= cursor.seconds else { throw invalid }
        writer.endSession(atSourceTime: cursor)
        let done = DispatchSemaphore(value: 0)
        writer.finishWriting { done.signal() }
        guard done.wait(timeout: .now() + 60) == .success, writer.status == .completed else { throw invalid }
        return (hevc ? "HEVC" : "H.264", frames)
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
