// Corrige le lecteur de fichiers local de Capacitor iOS (WebViewAssetHandler.swift) avant la compilation.
//
// Problème d'origine : pour une vidéo, Capacitor lit d'un bloc toute la partie demandée du fichier
// (souvent « jusqu'à la fin »), sur le fil principal de l'app. Avec une vidéo de l'iPhone, l'interface
// se fige et l'image arrive trop tard (aperçu noir).
// Premier correctif (abandonné) : plafonner chaque réponse à 4 Mo. Le lecteur vidéo de la vue web ne
// redemande pas la suite : au-delà de 4 Mo, erreur de décodage (err:3) et aperçu noir.
// Correctif actuel (v3) : la réponse reste COMPLÈTE. Jusqu'à 8 Mo demandés : lecture en une fois, comme le
// Capacitor d'origine (éprouvé pour les copies légères). Au-delà : lue et envoyée par morceaux de 1 Mo depuis
// un fil secondaire ; l'envoi s'arrête dès que la vue web abandonne la requête. Idem pour un fichier média
// chargé en entier (onde sonore, mixage). Script idempotent.
import fs from 'node:fs';
import path from 'node:path';

const file = path.resolve('node_modules/@capacitor/ios/Sources/Capacitor/WebViewAssetHandler.swift');
const MARK = 'MotionLab v3: envoi par morceaux';
const OLD_MARKS = ['MotionLab v2: envoi par morceaux'];
// On repart toujours du fichier d'origine (copie de sauvegarde créée au premier passage).
const backup = path.resolve('node_modules/.motionlab-WebViewAssetHandler.orig'); // hors du dossier Swift, pour ne pas gêner la compilation
let src = fs.readFileSync(file, 'utf8');
if (src.includes(MARK)) {
  console.log('Capacitor déjà corrigé (v3).');
  process.exit(0);
}
if (fs.existsSync(backup)) {
  src = fs.readFileSync(backup, 'utf8');
} else if (OLD_MARKS.some((m) => src.includes(m)) || src.includes('MotionLab:')) {
  console.error('Correctif Capacitor : ancien correctif présent sans sauvegarde. Réinstalle @capacitor/ios (npm ci) puis relance.');
  process.exit(1);
} else {
  fs.writeFileSync(backup, src);
}

// retire l'ancien plafond de 4 Mo s'il est présent
src = src.replace(/\n[ \t]*\/\/ MotionLab: réponses partielles plafonnées[^\n]*\n[ \t]*toRange = min\(toRange, fromRange \+ 4_194_303\)/, '');

const fail = (what) => {
  console.error(`Correctif Capacitor : ${what} introuvable (version de Capacitor différente ?).`);
  process.exit(1);
};

// 1) requête partielle (Range) : réponse complète, envoyée par morceaux
const rangeBlock = /([ \t]*)let rangeLength = toRange - fromRange \+ 1\n[ \t]*try fileHandle\.seek\(toOffset: UInt64\(fromRange\)\)\n[ \t]*data = fileHandle\.readData\(ofLength: rangeLength\)\n[ \t]*headers\["Accept-Ranges"\] = "bytes"\n[ \t]*headers\["Content-Range"\] = "bytes \\\(fromRange\)-\\\(toRange\)\/\\\(totalSize\)"\n[ \t]*headers\["Content-Length"\] = String\(data\.count\)\n[ \t]*let response = HTTPURLResponse\(url: localUrl, statusCode: 206, httpVersion: nil, headerFields: headers\)\n[ \t]*urlSchemeTask\.didReceive\(response!\)\n[ \t]*try fileHandle\.close\(\)/;
const m1 = src.match(rangeBlock);
if (!m1) fail('bloc « Range »');
const i1 = m1[1];
src = src.replace(rangeBlock, [
  `${i1}// ${MARK} (réponse complète, lue et envoyée par 1 Mo depuis un fil secondaire)`,
  `${i1}let rangeLength = max(0, toRange - fromRange + 1)`,
  `${i1}headers["Accept-Ranges"] = "bytes"`,
  `${i1}headers["Content-Range"] = "bytes \\(fromRange)-\\(toRange)/\\(totalSize)"`,
  `${i1}headers["Content-Length"] = String(rangeLength)`,
  `${i1}let response = HTTPURLResponse(url: localUrl, statusCode: 206, httpVersion: nil, headerFields: headers)`,
  `${i1}urlSchemeTask.didReceive(response!)`,
  `${i1}motionLabStream(urlSchemeTask, fileHandle, from: UInt64(fromRange), length: rangeLength)`,
  `${i1}return`,
].join('\n'));

// 2) fichier média demandé en entier (sans Range) : même envoi par morceaux
const fullMedia = /([ \t]*)if isMediaExtension\(pathExtension: url\.pathExtension\) \{\n[ \t]*data = try Data\(contentsOf: fileUrl, options: Data\.ReadingOptions\.mappedIfSafe\)\n/;
const m2 = src.match(fullMedia);
if (!m2) fail('bloc « média entier »');
const i2 = m2[1];
src = src.replace(fullMedia, [
  `${i2}if isMediaExtension(pathExtension: url.pathExtension) {`,
  `${i2}    // ${MARK} : fichier média entier envoyé par morceaux (pas de lecture d'un bloc sur le fil principal)`,
  `${i2}    let size = (try fileUrl.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0`,
  `${i2}    let fileHandle = try FileHandle(forReadingFrom: fileUrl)`,
  `${i2}    urlSchemeTask.didReceive(URLResponse(url: localUrl, mimeType: mimeType, expectedContentLength: size, textEncodingName: nil))`,
  `${i2}    motionLabStream(urlSchemeTask, fileHandle, from: 0, length: size)`,
  `${i2}    return`,
  '',
].join('\n'));

// 3) fonction d'envoi par morceaux (ajoutée à la classe)
const stopFn = /\n([ \t]*)open func webView\(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask\) \{/;
const m3 = src.match(stopFn);
if (!m3) fail('fonction « stop »');
const i3 = m3[1];
const helper = `
${i3}// ${MARK} : lit le fichier par morceaux de 1 Mo sur un fil secondaire et les transmet à la vue web
${i3}// sur le fil principal ; s'arrête si la requête est abandonnée (seek, changement de vidéo…).
${i3}private func motionLabStream(_ task: WKURLSchemeTask, _ handle: FileHandle, from start: UInt64, length: Int) {
${i3}    // Petite demande (copies légères, vignettes…) : comportement d'origine de Capacitor, lecture en une fois.
${i3}    if length <= 8 * 1_048_576 {
${i3}        var data = Data()
${i3}        do {
${i3}            try handle.seek(toOffset: start)
${i3}            data = handle.readData(ofLength: length)
${i3}        } catch { }
${i3}        try? handle.close()
${i3}        task.didReceive(data)
${i3}        task.didFinish()
${i3}        return
${i3}    }
${i3}    // Grosse demande (original 4K à l'export…) : par morceaux, hors du fil principal.
${i3}    DispatchQueue.global(qos: .userInitiated).async {
${i3}        var offset = start
${i3}        var left = length
${i3}        while left > 0 {
${i3}            let n = min(left, 1_048_576)
${i3}            var chunk = Data()
${i3}            do {
${i3}                try handle.seek(toOffset: offset)
${i3}                chunk = handle.readData(ofLength: n)
${i3}            } catch { break }
${i3}            if chunk.isEmpty { break }
${i3}            var stopped = false
${i3}            DispatchQueue.main.sync {
${i3}                if task.stopped { stopped = true } else { task.didReceive(chunk) }
${i3}            }
${i3}            if stopped { break }
${i3}            offset += UInt64(chunk.count)
${i3}            left -= chunk.count
${i3}        }
${i3}        try? handle.close()
${i3}        DispatchQueue.main.async {
${i3}            if !task.stopped { task.didFinish() }
${i3}        }
${i3}    }
${i3}}
`;
src = src.replace(stopFn, `${helper}\n${i3}open func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {`);

fs.writeFileSync(file, src);
console.log('Capacitor corrigé (v3) : petites demandes en une fois (comme à l\'origine), grosses demandes par morceaux de 1 Mo hors du fil principal.');
