import {mkdirSync,writeFileSync,readFileSync,copyFileSync} from 'node:fs'
import woff from 'wawoff2'
const read=f=>readFileSync('../'+f,'utf8')
mkdirSync('generated',{recursive:true})
copyFileSync('../resources/icon-1024.png','generated/icon.png')
const table=[],regular=[]
for(const {family,slug,files} of JSON.parse(read('src/fontCatalog.json'))){
  const name=files.includes('700-normal.woff2')?'700-normal.woff2':files.find(f=>f.includes('normal'))||files[0]
  const bytes=await woff.decompress(readFileSync('../public/fonts/'+slug+'/'+name))
  writeFileSync('generated/'+slug+'.ttf',bytes)
  table.push(JSON.stringify(family)+":require('./"+slug+".ttf')")
  if(name!=='400-normal.woff2'&&files.includes('400-normal.woff2')){
    writeFileSync('generated/'+slug+'-regular.ttf',await woff.decompress(readFileSync('../public/fonts/'+slug+'/400-normal.woff2')))
    regular.push(JSON.stringify(family)+":require('./"+slug+"-regular.ttf')")
  }
}
const sounds=[]
for(const {id} of JSON.parse(read('src/soundCatalog.json')).filter(a=>a.id.startsWith('fx-'))){
  copyFileSync('../public/sounds/'+id+'.mp3','generated/'+id+'.mp3')
  sounds.push("'"+id+"':require('./"+id+".mp3')")
}
const icons=Object.fromEntries([...read('index.html').matchAll(/<symbol id="i-([^"]+)"([^>]*)>(.*?)<\/symbol>/gs)].map(([,id,attrs,body])=>[id,'<svg '+attrs+' stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+body+'</svg>']))
icons.logo=read('public/icon.svg')
for(const [id,d] of Object.entries({
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1 1 M18 18l1 1 M5 19l1-1 M18 6l1-1',
  contrast:'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18V21 M15 5v14 M18 7v10',
  drop:'M12 2C10 6 5 10 5 14a7 7 0 1 0 14 0C19 10 14 6 12 2Z M9 14q0 3 3 3',
  warmth:'M9 13V5a3 3 0 0 1 6 0v8a5 5 0 1 1-6 0 M12 10v8 M18 5h2 M18 9h1',
  detail:'M12 3 2 20h20Z M12 3v17 M15 9v11 M18 14v6',
  shade:'M3 9V5q0-2 2-2h4 M15 3h4q2 0 2 2v4 M21 15v4q0 2-2 2h-4 M9 21H5q-2 0-2-2v-4 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  noise:'M4 5h.2 M12 5h.2 M20 5h.2 M8 9h.2 M16 9h.2 M4 13h.2 M12 13h.2 M20 13h.2 M8 17h.2 M16 17h.2 M4 21h.2 M12 21h.2 M20 21h.2',
  mirror:'M12 2v20 M8 5 2 18h6Z M16 5 22 18h-6Z',
  rotate:'M4 10a8 8 0 1 1 2 8 M4 4v6h6',
  edit:'M4 16 16 4 Q18 2 20 4 Q22 6 20 8 L8 20 3 21Z M14 6 18 10',
  type:'M3 19 9 4 15 19 M5 14H13 M17 10 Q22 8 22 13V19 M22 14 Q15 13 17 18 Q19 21 22 18',
  trimStart:'M5 4V20 M9 7H20V17H9 M12 11 9 12 12 13',
  trimEnd:'M19 4V20 M15 7H4V17H15 M12 11 15 12 12 13',
  palette:'M13 21 A9 9 0 1 1 21 12 Q21 15 17 15 H15 Q12 15 14 18 Q16 21 13 21 M8 10h.5 M12 7h.5 M16 10h.5 M7 14h.5',
  speed:'M3 17 A10 10 0 1 1 21 17 M4 17 H20 M12 14 17 8 M11 14 A1 1 0 1 0 13 14 A1 1 0 1 0 11 14',
  scale:'M4 4H11 M4 4V11 M4 4 10 10 M20 20H13 M20 20V13 M20 20 14 14',
  mask:'M12 3 A9 9 0 1 1 12 21 A9 9 0 1 1 12 3 M12 3V21 M12 8H19 M12 12H21 M12 16H19',
  blend:'M9 5 A7 7 0 1 1 9 19 A7 7 0 1 1 9 5 M15 5 A7 7 0 1 1 15 19 A7 7 0 1 1 15 5',
  earlier:'M4 5V19 M13 6 7 12 13 18 M7 12H21',
  later:'M20 5V19 M11 6 17 12 11 18 M17 12H3'
}))icons[id]='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>'
writeFileSync('generated/library.js','export const icons='+JSON.stringify(icons)+'\nexport const fonts={'+table.join(',')+'}\nexport const sounds={'+sounds.join(',')+'}\n')
console.log(table.length+' polices, '+sounds.length+' sons, '+Object.keys(icons).length+' icônes')
writeFileSync('generated/regular.js','export const regular={'+regular.join(',')+'}\n')
