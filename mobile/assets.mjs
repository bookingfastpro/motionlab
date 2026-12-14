import {mkdirSync,writeFileSync,readFileSync,copyFileSync} from 'node:fs'
import woff from 'wawoff2'
const read=f=>readFileSync('../'+f,'utf8')
mkdirSync('generated',{recursive:true})
copyFileSync('../resources/icon-1024.png','generated/icon.png')
const table=[]
for(const {family,slug,files} of JSON.parse(read('src/fontCatalog.json'))){
  const name=files.includes('700-normal.woff2')?'700-normal.woff2':files.find(f=>f.includes('normal'))||files[0]
  const bytes=await woff.decompress(readFileSync('../public/fonts/'+slug+'/'+name))
  writeFileSync('generated/'+slug+'.ttf',bytes)
  table.push(JSON.stringify(family)+":require('./"+slug+".ttf')")
}
const sounds=[]
for(const {id} of JSON.parse(read('src/soundCatalog.json')).filter(a=>a.id.startsWith('fx-'))){
  copyFileSync('../public/sounds/'+id+'.mp3','generated/'+id+'.mp3')
  sounds.push("'"+id+"':require('./"+id+".mp3')")
}
const icons=Object.fromEntries([...read('index.html').matchAll(/<symbol id="i-([^"]+)"([^>]*)>(.*?)<\/symbol>/gs)].map(([,id,attrs,body])=>[id,'<svg '+attrs+' stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+body+'</svg>']))
icons.logo=read('public/icon.svg')
writeFileSync('generated/library.js','export const icons='+JSON.stringify(icons)+'\nexport const fonts={'+table.join(',')+'}\nexport const sounds={'+sounds.join(',')+'}\n')
console.log(table.length+' polices, '+sounds.length+' sons, '+Object.keys(icons).length+' icônes')
