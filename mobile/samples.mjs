// Préparer les affiches au build. Aucun montage ni décodage vidéo dans la grille.
// Attendre les polices et library.js avant de dessiner et d'ajouter les affiches.
import './assets.mjs'
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs'
import CanvasKitInit from 'canvaskit-wasm'
import {JsiSkApi} from './node_modules/@shopify/react-native-skia/lib/commonjs/skia/web/JsiSkia.js'
import {scene} from './scene.mjs'
import {MONTAGES} from '../src/montages.js'
const K=JsiSkApi(await CanvasKitInit())
const faces=new Map([['Montserrat',K.Typeface.MakeFreeTypeFaceFromData(K.Data.fromBytes(new Uint8Array(readFileSync('generated/montserrat.ttf'))))]])
const table=[]
const w=216,h=320
const surface=K.Surface.Make(w,h)
for(const model of MONTAGES){
  const file='montage-'+model.id+'.png'
  const sample=scene(K,faces,model,w,h)
  const picture=sample.frame(model.dur*.44)
  surface.getCanvas().drawPicture(picture)
  surface.flush()
  const image=surface.makeImageSnapshot()
  const bytes=image.encodeToBytes()
  image.dispose()
  picture.dispose()
  sample.dispose()
  writeFileSync('generated/'+file,bytes)
  table.push(JSON.stringify(model.id)+":require('./"+file+"')")
}
surface.dispose()
appendFileSync('generated/library.js','export const posters={'+table.join(',')+'}\n')
console.log(table.length+' affiches de modèles')
