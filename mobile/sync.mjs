// Reprendre uniquement le compositeur, sans embarquer le pont Capacitor.
import {readFileSync,writeFileSync} from 'node:fs'
import './assets.mjs'
const swift = name => readFileSync('../ios/App/App/'+name+'.swift','utf8').replaceAll('\r','')
const part = (source,from,to) => {
  const start=source.indexOf(from), end=source.indexOf(to,start)
  if(start<0 || end<=start) throw Error('Vérifier le découpage du moteur Swift')
  return source.slice(start,end)
}
const core=part(swift('LiveMonitor'),'import AVFoundation','final class LiveMonitor')
  .replace('import Capacitor','').replace('import WebKit','typealias JSObject = [String:Any]')
const clock=part(swift('MediaImportPlugin'),'private func makeClock','private func writeMovie')
  .replace('private func','func').replace(/ProxyError\(message:.*\)/,'badPreview')
if(/WKWebView|Capacitor|ProxyError/.test(core+clock)) throw Error('Dépendance inattendue')
writeFileSync('modules/engine/ios/Composition.generated.swift',core+clock.trim()+'\n')
