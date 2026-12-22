import catalog from './fontCatalog.json' with {type:'json'};

export const fontGroups = new Map();
for(const {family,category} of catalog){
  if(!fontGroups.has(category))fontGroups.set(category,[]);
  fontGroups.get(category).push(family);
}
fontGroups.set('Système',['Arial','Georgia','Impact','Courier New']);
export const FONTS=[...fontGroups.values()].flat();
export const normalizeFont=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function fontSpec(family,style={},px=40){
  const weight=style.weight??(style.bold===false?400:800);
  return (style.italic?'italic ':'')+weight+' '+px+'px "'+family+'"';
}

// Les familles ajoutées ne sont pas préchargées en bloc. Attendre les variantes
// réellement utilisées avant de mesurer les titres et de générer les calques iOS.
export async function projectFonts(clips){
  if(!globalThis.document?.fonts)return;
  const specs=new Set();
  for(const {style:s} of clips){
    if(!s)continue;
    if(FONTS.includes(s.font))specs.add(fontSpec(s.font,s.element?{}:s));
    if(FONTS.includes(s.mixFont))specs.add(fontSpec(s.mixFont,{weight:s.mixWeight??s.weight,bold:s.bold,italic:s.mixItalic}));
    if(FONTS.includes(s.detailFont))specs.add(fontSpec(s.detailFont));
    if(s.sub && FONTS.includes(s.sub.font||s.font))specs.add(fontSpec(s.sub.font||s.font,{...s,...s.sub}));
  }
  await Promise.allSettled([...specs].map(spec=>document.fonts.load(spec)));
}
