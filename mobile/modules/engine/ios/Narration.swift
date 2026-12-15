import AVFoundation

// Un fichier temporaire par essai. La piste définitive est copiée par importAsset.
final class Narration {
    private var speaker: AVSpeechSynthesizer?
    private var file: AVAudioFile?
    private let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString+".caf")
    private let lock = NSLock()
    private var completion: ((Result<URL,Error>) -> Void)?

    func start(_ text:String, _ identifier:String, _ speed:Double, _ done:@escaping (Result<URL,Error>) -> Void) {
        completion=done
        guard let voice=AVSpeechSynthesisVoice(identifier:identifier), !text.isEmpty else {
            finish(.failure(failure("Choisis une voix disponible sur cet appareil.")))
            return
        }
        let line=AVSpeechUtterance(string:text)
        line.voice=voice
        line.rate=AVSpeechUtteranceDefaultSpeechRate * Float(max(0.6,min(1.5,speed)))
        let synth=AVSpeechSynthesizer()
        speaker=synth
        DispatchQueue.main.asyncAfter(deadline:.now()+90) { [weak self] in
            guard let self else { return }
            self.finish(.failure(self.failure("La voix ne répond pas. Essaie une autre voix.")))
        }
        synth.write(line) { [self] data in
            lock.lock()
            guard completion != nil else { lock.unlock(); return }
            guard let pcm=data as? AVAudioPCMBuffer,pcm.frameLength>0 else {
                let ready=(file?.length ?? 0)>0
                lock.unlock()
                if ready { finish(.success(url)) }
                else { finish(.failure(failure("Aucun son produit. Essaie une autre voix."))) }
                return
            }
            do {
                if file==nil {
                    file=try AVAudioFile(forWriting:url,settings:pcm.format.settings,commonFormat:pcm.format.commonFormat,interleaved:pcm.format.isInterleaved)
                }
                try file?.write(from:pcm)
                lock.unlock()
            } catch {
                lock.unlock()
                finish(.failure(error))
            }
        }
    }

    private func failure(_ text:String) -> NSError {
        NSError(domain:"MotionLab.Voice",code:1,userInfo:[NSLocalizedDescriptionKey:text])
    }
    private func finish(_ result:Result<URL,Error>) {
        lock.lock()
        guard let callback=completion else { lock.unlock(); return }
        completion=nil
        file=nil
        lock.unlock()
        DispatchQueue.main.async { [self] in
            if case .failure = result {
                speaker?.stopSpeaking(at:.immediate)
                try? FileManager.default.removeItem(at:url)
            }
            speaker=nil
            callback(result)
        }
    }
}
