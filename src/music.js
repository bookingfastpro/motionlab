// Index FreePD. L'app ne sert que des chemins MP3 du dépôt sous licence CC0.
const repository = '0lhi/FreePD';
const license = '0e259d42c996742e9e3cba14c677129b2c1b6311';
const genres = { Upbeat:'Dynamique', Electronic:'Électro', Epic:'Épique', Zoned:'Ambiance',
  Scoring:'Cinéma', Romance:'Romantique', World:'Monde', Comedy:'Comédie', Horror:'Suspense', Miscellaneous:'Divers' };
export function musicIndex({sha,tree,truncated}) {
  if (truncated || !/^[a-f0-9]{40}$/.test(sha) || !tree.some(f=>f.path==='LICENSE' && f.sha===license)) throw Error('Licence inconnue');
  const seen = new Set(), groups = Object.keys(genres).map(()=>[]);
  for (const f of tree) {
    const [folder,name,extra] = f.path.split('/');
    const i = Object.keys(genres).indexOf(folder);
    if (i<0 || extra!==undefined || !name || !/^[^<>\\\x00-\x1f]+\.mp3$/i.test(name) ||
        !/^[a-f0-9]{40}$/.test(f.sha) || seen.has(f.sha) || !Number.isInteger(f.size) || f.size<=0 || f.size>32e6) continue;
    seen.add(f.sha);
    groups[i].push({ id:'pd-'+f.sha, title:name.slice(0,-4), group:genres[folder], bytes:f.size,
      url:'https://raw.githubusercontent.com/'+repository+'/'+sha+'/'+folder+'/'+encodeURIComponent(name) });
  }
  // Présenter plusieurs genres dès le premier écran.
  const songs = [];
  for (let i=0; i<Math.max(...groups.map(g=>g.length)); i++) for (const g of groups) if (g[i]) songs.push(g[i]);
  if (!songs.length) throw Error('Catalogue vide');
  return songs;
}

export async function onlineMusic() {
  const r = await fetch('https://api.github.com/repos/'+repository+'/git/trees/HEAD?recursive=1',
    {signal:AbortSignal.timeout(7000), credentials:'omit'});
  if (!r.ok) throw Error('Catalogue indisponible');
  return musicIndex(await r.json());
}

export function audioDuration(url) {
  return new Promise((resolve,reject)=>{
    const el = new Audio();
    const timeout = setTimeout(()=>finish(NaN),12000);
    function finish(seconds) {
      clearTimeout(timeout);
      el.onloadedmetadata = el.onerror = null;
      el.removeAttribute('src');
      el.load();
      if (Number.isFinite(seconds) && seconds>0) resolve(seconds);
      else reject(Error('MP3 illisible'));
    }
    el.onloadedmetadata = ()=>finish(el.duration);
    el.onerror = ()=>finish(NaN);
    el.preload = 'metadata';
    el.src = url;
  });
}
