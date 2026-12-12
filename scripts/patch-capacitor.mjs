// Corrige le lecteur de fichiers local de Capacitor iOS (WebViewAssetHandler.swift) avant la compilation.
//
// Problème : quand la vue web demande « bytes=N- » (requête normale d'un lecteur vidéo), Capacitor lit
// tout le reste du fichier d'un bloc, sur le fil principal de l'app. Avec une vidéo de l'iPhone, cela fige
// l'interface à chaque déplacement du curseur et l'image n'arrive jamais à temps (aperçu noir).
// Correctif : chaque réponse partielle est plafonnée à 4 Mo ; le lecteur vidéo redemande la suite au besoin,
// comme avec un serveur web classique. Script idempotent (sans effet s'il a déjà été appliqué).
import fs from 'node:fs';
import path from 'node:path';

const file = path.resolve('node_modules/@capacitor/ios/Sources/Capacitor/WebViewAssetHandler.swift');
const MARK = 'MotionLab: réponses partielles plafonnées';
let src = fs.readFileSync(file, 'utf8');
if (src.includes(MARK)) {
  console.log('Capacitor déjà corrigé.');
  process.exit(0);
}
const anchor = /(\s*)let rangeLength = toRange - fromRange \+ 1/;
const m = src.match(anchor);
if (!m) {
  console.error('Correctif Capacitor : point d\'insertion introuvable (version de Capacitor différente ?).');
  process.exit(1);
}
const indent = m[1];
src = src.replace(anchor, `${indent}// ${MARK} à 4 Mo (lecture vidéo fluide, pas de gel de l'app)${indent}toRange = min(toRange, fromRange + 4_194_303)${m[0]}`);
fs.writeFileSync(file, src);
console.log('Capacitor corrigé : réponses partielles plafonnées à 4 Mo.');
