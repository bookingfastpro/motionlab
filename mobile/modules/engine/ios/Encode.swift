import AVFoundation
import VideoToolbox

private func exportError(_ detail: String) -> NSError {
    NSError(domain: "MotionLab.Export", code: 1, userInfo: [NSLocalizedDescriptionKey: detail])
}

// AVAssetExportSession ne permet pas de fixer le débit cible. Lire les mêmes
// instructions Core Image que le moniteur et envoyer le mixage séparément.
func encodeMP4(_ source: LiveComposition, _ target: URL, _ token: Progress, _ bitrate: Int) throws {
    let comp = source.composition
    guard let video = source.video, comp.duration.seconds > 0 else {
        throw exportError("La composition est vide.")
    }
    let width = Int(video.renderSize.width), height = Int(video.renderSize.height)
    let fps = Int(video.frameDuration.timescale)
    guard (1_000_000...120_000_000).contains(bitrate), [24,25,30,50,60,120].contains(fps),
          max(width,height) <= 3840, min(width,height) > 0 else {
        throw exportError("Réglages de sortie non pris en charge.")
    }
    let reader = try AVAssetReader(asset: comp)
    reader.timeRange = CMTimeRange(start: .zero, duration: comp.duration)
    let frames = AVAssetReaderVideoCompositionOutput(videoTracks: comp.tracks(withMediaType: .video),
        videoSettings: [kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA)])
    frames.videoComposition = video
    frames.alwaysCopiesSampleData = false
    guard reader.canAdd(frames) else { throw exportError("Impossible de lire la vidéo composée.") }
    reader.add(frames)
    let writer = try AVAssetWriter(outputURL: target, fileType: .mp4)
    defer {
        if reader.status == .reading { reader.cancelReading() }
        if writer.status == .writing { writer.cancelWriting() }
    }
    let large = max(width,height) >= 3840 || fps > 60
    let codecs: [AVVideoCodecType] = large ? [.hevc,.h264] : [.h264,.hevc]
    let candidates = codecs.filter {
        hardwareEncoder($0 == .hevc ? kCMVideoCodecType_HEVC : kCMVideoCodecType_H264,width,height)
    }
    var selected: AVAssetWriterInput?
    var codec = ""
    for type in candidates.isEmpty ? codecs : candidates {
        var quality: [String:Any] = [AVVideoAverageBitRateKey: bitrate,
            AVVideoExpectedSourceFrameRateKey: fps, AVVideoMaxKeyFrameIntervalKey: fps * 2]
        // Le profil High donne une image plus fine que Main à débit égal.
        if type == .h264 { quality[AVVideoProfileLevelKey] = AVVideoProfileLevelH264HighAutoLevel }
        let settings: [String:Any] = [
            AVVideoCodecKey: type, AVVideoWidthKey: width, AVVideoHeightKey: height,
            AVVideoColorPropertiesKey: [
                AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
                AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
                AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2],
            AVVideoCompressionPropertiesKey: quality
        ]
        guard writer.canApply(outputSettings: settings, forMediaType: .video) else { continue }
        let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
        guard writer.canAdd(input) else { continue }
        selected = input
        codec = type == .hevc ? "HEVC" : "H.264"
        break
    }
    guard let input = selected else { throw exportError("Encodeur indisponible. Réduis la cadence ou la définition.") }
    writer.add(input)
    var streams: [(AVAssetReaderOutput, AVAssetWriterInput)] = [(frames,input)]
    let tracks = comp.tracks(withMediaType: .audio)
    if !tracks.isEmpty {
        let sound = AVAssetReaderAudioMixOutput(audioTracks: tracks, audioSettings: [
            AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 48000, AVNumberOfChannelsKey: 2])
        sound.audioMix = source.audio
        let aac = AVAssetWriterInput(mediaType: .audio, outputSettings: [
            AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 48000,
            AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: 192000])
        guard reader.canAdd(sound), writer.canAdd(aac) else { throw exportError("Mixage AAC indisponible.") }
        reader.add(sound)
        writer.add(aac)
        streams.append((sound,aac))
    }
    guard !token.isCancelled, writer.startWriting() else {
        throw writer.error ?? exportError("Impossible de démarrer l’encodeur.")
    }
    guard reader.startReading() else { throw reader.error ?? exportError("Lecture des sources impossible.") }
    writer.startSession(atSourceTime: .zero)
    let end = try pumpMovie(streams,reader,writer,"",token,comp.duration.seconds,false,codec)
    guard end >= 0, !token.isCancelled else { throw exportError("Export interrompu.") }
    guard writer.status == .writing else { throw writer.error ?? exportError("Écriture de la vidéo interrompue.") }
    writer.endSession(atSourceTime: comp.duration)
    let done = DispatchSemaphore(value: 0)
    writer.finishWriting { done.signal() }
    guard done.wait(timeout: .now()+60) == .success, writer.status == .completed, !token.isCancelled else {
        throw writer.error ?? exportError("Finalisation de la vidéo interrompue.")
    }
    token.completedUnitCount = 1000
}
