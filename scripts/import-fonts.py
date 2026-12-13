"""Refresh local WOFF2 assets from Fontsource npm packages. Requires fonttools and brotli."""
import base64, hashlib, io, json, re, tarfile, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'fonts'
OUT.mkdir(exist_ok=True)
CATALOG = ROOT / 'src' / 'fontCatalog.json'
groups = {
    'Modernes': 'montserrat poppins onest space-grotesk syne unbounded bricolage-grotesque inter manrope dm-sans outfit urbanist figtree plus-jakarta-sans sora epilogue work-sans mulish exo-2 league-spartan red-hat-display rubik lexend albert-sans archivo public-sans readex-pro instrument-sans commissioner',
    'Classiques': 'lato open-sans roboto nunito nunito-sans raleway karla assistant barlow hind cabin oxygen libre-franklin source-sans-3 noto-sans fira-sans josefin-sans titillium-web ubuntu asap',
    'Affiches': 'archivo-black oswald anton bebas-neue bowlby-one bungee bangers righteous monoton fjalla-one passion-one lilita-one alfa-slab-one luckiest-guy ultra teko staatliches sigmar anton-sc rock-salt barlow-condensed barlow-semi-condensed yanone-kaffeesatz big-shoulders-display six-caps league-gothic',
    'Élégantes': 'playfair-display dm-serif-display abril-fatface cinzel bodoni-moda cormorant-garamond libre-baskerville lora crimson-pro alegreya merriweather spectral cardo eb-garamond fraunces vollkorn prata noto-serif bitter pt-serif rokkitt young-serif yeseva-one instrument-serif dm-serif-text libre-caslon-display',
    'Manuscrites': 'pacifico caveat permanent-marker dancing-script great-vibes allura sacramento satisfy parisienne indie-flower handlee shadows-into-light gloria-hallelujah marck-script courgette kaushan-script yellowtail nothing-you-could-do architects-daughter cookie homemade-apple amatic-sc lobster lobster-two playball tangerine patrick-hand just-another-hand',
    'Créatives': 'shrikhand fredoka baloo-2 chewy comfortaa modak bagel-fat-one caprasimo baloo-bhai-2 kalam boogaloo atma rammetto-one special-elite bungee-inline bungee-shade rubik-mono-one ranchers paytone-one museomoderno henny-penny titan-one',
    'Tech & rétro': 'orbitron press-start-2p space-mono vt323 share-tech-mono silkscreen audiowide oxanium rajdhani chakra-petch michroma russo-one electrolize black-ops-one tourney wallpoet syncopate major-mono-display jetbrains-mono ibm-plex-mono roboto-mono fira-code inconsolata source-code-pro',
}
special = {'montserrat','poppins','playfair-display','onest','bricolage-grotesque','space-grotesk','fredoka','oswald'}
required = set(map(ord,'ÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŒàâäçéèêëîïôöùûüÿœ0123456789'))
def get(url):
    for attempt in range(3):
        try:
            with urlopen(url, timeout=30) as r:
                return r.read()
        except Exception:
            if attempt==2: raise
            time.sleep(.6)
def read_font(pair):
    slug,category=pair
    try:
        meta=json.loads(get('https://registry.npmjs.org/@fontsource%2f'+slug+'/latest'))
        assert meta['name']=='@fontsource/'+slug
        url=meta['dist']['tarball']
        assert url.startswith('https://registry.npmjs.org/@fontsource/'+slug+'/-/')
        buf=get(url)
        assert meta['dist']['integrity']=='sha512-'+base64.b64encode(hashlib.sha512(buf).digest()).decode()
        with tarfile.open(fileobj=io.BytesIO(buf),mode='r:gz') as archive:
            files={f.name:f for f in archive if f.isfile()}
            def read(name):return archive.extractfile(files['package/'+name]).read()
            license_text=read('LICENSE')
            info=json.loads(read('metadata.json'))
            family=info['family']
            assert re.fullmatch(r"[a-zA-Z0-9 .-]+",family)
            normal=sorted(int(m[1]) for name in files if (m:=re.fullmatch('package/files/'+slug+'-latin-([0-9]+)-normal.woff2',name)))
            weights=sorted({min(normal,key=lambda v:abs(v-w)) for w in ([400,500,600,700,800] if slug in special else [400,800])})
            assets={}
            for weight in weights:
                for style in ('normal','italic'):
                    path=f'files/{slug}-latin-{weight}-{style}.woff2'
                    if style=='italic' and (slug not in special or 'package/'+path not in files):continue
                    data=read(path)
                    font=TTFont(io.BytesIO(data))
                    missing=required-set(font.getBestCmap())
                    if missing:raise ValueError('missing '+''.join(map(chr,sorted(missing))))
                    assets[f'{weight}-{style}.woff2']=data
            dest=OUT/slug
            dest.mkdir(exist_ok=True)
            for name,data in assets.items():(dest/name).write_bytes(data)
            (dest/'LICENSE.txt').write_bytes(license_text)
            return dict(slug=slug,family=family,category=category,version=meta['version'],files=list(assets))
    except Exception as e:
        print(slug,repr(e),flush=True)
        return None

if __name__=='__main__':
    pairs={}
    for category,slugs in groups.items():
        for slug in slugs.split():pairs.setdefault(slug,category)
    with ThreadPoolExecutor(max_workers=8) as pool:
        catalog=[f for f in pool.map(read_font,pairs.items()) if f]
    if len(catalog)!=len(pairs):raise RuntimeError('Incomplete download')
    CATALOG.write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    css=[]
    for f in catalog:
        for name in f['files']:
            weight,style=name[:-6].split('-')
            css.append('@font-face{font-family:"%s";font-weight:%s;font-style:%s;font-display:swap;src:url("./%s/%s") format("woff2")}'%(f['family'],weight,style,f['slug'],name))
    (OUT/'families.css').write_text('\n'.join(css)+'\n',encoding='utf-8')
    print(len(catalog),'families',len(css),'files')
