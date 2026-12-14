// Reprendre uniquement le compositeur, sans embarquer le pont Capacitor.
import {readFileSync,writeFileSync} from 'node:fs'
import './assets.mjs'
import './samples.mjs'
const swift = name => readFileSync('../ios/App/App/'+name+'.swift','utf8').replaceAll('\r','')
const part = (source,from,to) => {
  const start=source.indexOf(from), end=source.indexOf(to,start)
  if(start<0 || end<=start) throw Error('Vérifier le découpage du moteur Swift')
  return source.slice(start,end)
}
const core=part(swift('LiveMonitor'),'import AVFoundation','final class LiveMonitor')
  .replace('import Capacitor','').replace('import WebKit','typealias JSObject = [String:Any]')
  .replace('if let file = l.texture {',`if let first = l.texture {
                        let count = Int(num(l.style,"textureCount"))
                        let boundary = l.cutAt + l.cutDuration
                        let local = l.cutDuration > 0 ? (t < boundary ? (t+boundary)/2 : t) - l.poseStart : t-l.start
                        let i = min(max(0,count-1),max(0,Int(local*num(l.style,"textureRate")+0.0001)))
                        let file = i == 0 ? first : first.deletingPathExtension().appendingPathExtension(String(i)+".png")`)
if(!core.includes('textureCount'))throw Error("Vérifier la lecture des calques animés")
const clock=part(swift('MediaImportPlugin'),'private func makeClock','private func writeMovie')
  .replace('private func','func').replace(/ProxyError\(message:.*\)/,'badPreview')
const proxy=part(swift('MediaImportPlugin'),'private struct ProxyError','    /// Son seul')
  .replace('private func fastProxy','func fastProxy')
  .replace('let total = max(0.1, CMTimeGetSeconds(asset.duration))','let heartbeat = Progress(totalUnitCount: Int64.max)')
  .replace(/self\.notifyListeners\("proxyProgress".*\)/,'heartbeat.completedUnitCount += 1')
  .replace('group.wait()',`var previous = heartbeat.completedUnitCount
        while group.wait(timeout: .now()+30) == .timedOut {
            let current = heartbeat.completedUnitCount
            if previous == current || writer.status == .failed {
                reader.cancelReading()
                writer.cancelWriting()
                throw ProxyError(message: "Préparation de la copie interrompue")
            }
            previous = current
        }`)
  .replace('finished.wait()',`guard finished.wait(timeout: .now()+30) == .success else {
            writer.cancelWriting()
            throw ProxyError(message: "Finalisation de la copie interrompue")
        }`)
if(!proxy.includes('let heartbeat')||!proxy.includes('heartbeat.completedUnitCount += 1')||
   proxy.includes('group.wait()')||proxy.includes('finished.wait()'))throw Error('Vérifier la surveillance des copies vidéo')
if(/WKWebView|Capacitor|notifyListeners/.test(core+clock+proxy)) throw Error('Dépendance inattendue')
// Même contrôle matériel et mêmes files indépendantes audio/vidéo que l'éditeur existant.
const encoder=part(swift('MediaImportPlugin'),'private struct EncoderRefused','// Horloge vidéo')
  .replace('private func hardwareEncoder','func hardwareEncoder')
  .replace('private func pumpMovie','func pumpMovie')
  .replace(/let event: JSObject = \["job": job,[\s\S]*?notifyListeners\("exportProgress", data: event\)/,
    'token.completedUnitCount = Int64(max(0, min(990, videoTime / duration * 990)))')
if(encoder.includes('notifyListeners')||!encoder.includes('token.completedUnitCount'))throw Error('Vérifier la progression de l’encodeur')
writeFileSync('modules/engine/ios/Composition.generated.swift','import VideoToolbox\n'+core+clock.trim()+'\n'+proxy.trim()+'\n'+encoder)
