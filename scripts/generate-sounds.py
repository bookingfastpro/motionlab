"""Rebuild MotionLab's original sample-free sound bank. Requires numpy, scipy, imageio-ffmpeg."""
import json
import subprocess
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt
from imageio_ffmpeg import get_ffmpeg_exe

root = Path(__file__).resolve().parents[1]
dest = root / 'public/sounds'
dest.mkdir(exist_ok=True)
sr = 44100
tau = 2*np.pi
catalog = []


def clock(seconds):
    return np.arange(round(seconds*sr))/sr


def noise(t, low, high):
    x = sosfilt(butter(3, [low, high], btype='bandpass', fs=sr, output='sos'), rng.normal(size=t.size))
    return x / max(.001, x.std())


def tone(t, hz, slide=0):
    return np.sin(tau*(hz*t + slide*t*t/2))


def save(kind, i, title, group, audio, bpm=None):
    folder = root / 'scripts/legacy-music' if kind == 'music' else dest
    folder.mkdir(exist_ok=True)
    key = f'{kind}-{i+1:02}'
    audio = np.tanh(audio * .16 / max(.001, audio.std()))
    # Leave headroom for peaks introduced by lossy MP3 encoding.
    audio *= .70 / abs(audio).max()
    audio[:220] *= np.linspace(0, 1, 220)[:, None]
    audio[-880:] *= np.linspace(1, 0, 880)[:, None]
    subprocess.run([get_ffmpeg_exe(), '-loglevel', 'error', '-y', '-f', 'f32le',
                    '-ar', str(sr), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame',
                   '-b:a', '128k', str(folder / (key+'.mp3'))],
                   input=audio.astype('<f4').tobytes(), check=True)
    catalog.append(dict(id=key, title=title, group=group, seconds=round(len(audio)/sr, 4), bpm=bpm))


albums = [
    ('Lo-fi', 'Matin calme|Papier crème|Dernier métro|Café glacé|Jour de pluie', [78, 84, 89, 74, 81]),
    ('House', 'Plein soleil|Orbite|Panorama|Halo bleu|Côte sauvage', [122, 126, 118, 124, 129]),
    ('Cinéma', 'À perte de vue|Sous la glace|Ascension|Sable noir|Première lumière', [82, 96, 114, 88, 104]),
    ('Funk', 'Pattes de velours|Disco pêche|Patins à roulettes|Citron vert|Grand angle', [103, 116, 105, 112, 99]),
    ('Ambient', 'En apesanteur|Lac miroir|Flocons|Brume rose|Rivages', [72, 76, 80, 68, 84]),
    ('Trap', 'Ville basse|Chrome|Minuit pile|Angle mort|Sous tension', [138, 146, 132, 150, 128]),
    ('Pop', 'Échappée belle|Carte postale|Comme un rêve|Au large|La traversée', [110, 117, 101, 125, 108]),
    ('Synthwave', 'Néons mauves|Sur la route|Vitesse lumière|Tunnel|Années lumière', [96, 108, 120, 98, 112]),
    ('Tropical', 'Mangue fraîche|Bord de mer|Escale|Corail|Lagon', [99, 104, 96, 110, 100]),
    ('Piano', 'Lettre ouverte|Lueur|Quelques mots|Après la pluie|Souvenirs', [78, 86, 93, 72, 82]),
]
sequences = [(0,4,5,3), (5,3,0,4), (1,4,0,5), (3,0,2,5), (5,4,3,4),
             (0,2,3,1), (5,1,3,2), (3,5,4,0), (0,3,5,4), (5,2,3,0)]


def music(i, bpm):
    genre, variant = divmod(i, 5)
    beat = 60/bpm
    bars = 16 if bpm >= 110 else 12
    buf = np.zeros((round((bars*4+2)*beat*sr), 2))
    scale = [0,2,4,5,7,9,11]
    key = 56+(i*7)%12
    prog = sequences[(genre+variant*3)%10]
    motif = rng.choice([0,2,4,5,7,9], 8)
    pattern = sorted(rng.choice(16, 4+variant, replace=False))
    swing = .06 if genre in (0,3,8) else 0
    cache = {}

    def put(pos, x, vol, pan=0):
        a = round(pos*beat*sr)
        out = buf[a:a+len(x)]
        out += x[:len(out), None]*vol*rng.uniform(.9, 1.05)*np.sqrt([1-pan,1+pan])

    def note(pos, d, length, vol, voice, pan=0):
        k = d, length, voice
        if k not in cache:
            hz = 440*2**((key+scale[d%7]+12*(d//7)-69)/12)
            t = clock(length*beat)
            p = tau*hz*t
            attack, decay = .006, 3
            if voice == 'bass':
                x = np.sin(p)+.28*np.sin(2*p)+.12*np.sin(3*p)
                decay = 1.2
            elif voice == 'pad':
                x = sum(np.sin(p*a) for a in (.996, 1.003, 2.001))*.38
                attack, decay = (.18 if genre in (2,4) else .012), .64
            elif genre in (0,4,8):
                x = np.sin(p+(1+variant*.4)*np.sin(p*(2 if genre!=4 else 3))*np.exp(-7*t))
                decay = 5 if genre==8 else 2
            elif genre in (2,7):
                x = sum(np.sin(p*a)/a for a in (1,1.005,2,3,4))*.5
                attack, decay = (.08, .9) if genre==2 else (.01,2)
            else:
                x = np.sin(p)+(.55*np.sin(2.003*p)+.24*np.sin(3.008*p)+.1*np.sin(4*p))*np.exp(-5*t)
                decay = 2 if genre==9 else 4
            cache[k] = x*(1-np.exp(-t/attack))*np.exp(-t*decay)*np.minimum(1,(t[-1]-t)/min(.14,t[-1]*.4))
        put(pos,cache[k],vol,pan)

    t = clock(.65)
    kick = np.sin(tau*((44+variant*2)*t-2.7*np.exp(-56*t)))*np.exp(-t*9)
    snare = (noise(t,800,11000)*.36+tone(t,185,-55)*.5)*np.exp(-17*t)
    hat = noise(t,6400,15000)*np.exp(-42*t)
    for bar in range(bars):
        b = bar*4
        d = prog[bar%4]
        drop = bar in (0,bars-5,bars-1)
        for j, offset in enumerate([0,2,4,6 if genre in (0,3,4) else 7]):
            for step in ([.5,1.75,2.5,3.5] if genre in (3,8) else [0]):
                note(b+step+j*.012,d+offset-7,.45 if genre in (3,8) else 4.4,.15,'pad',j*.38-.57)
        bass = {1:[.5,1.5,2.5,3.5],3:[0,.75,1.5,2.25,3,3.75],7:np.arange(0,4,.5),
                8:[0,1.5,2.75],5:[0,1.75,3.25],6:[0,1,2.5,3]}.get(genre,[0,2])
        for j, step in enumerate(bass):
            note(b+step,d-14+(4 if j==2 and genre==3 else 0),3.7/len(bass),.42,'bass')
        if bar%4!=3 or bar==bars-1:
            for j, step in enumerate(pattern):
                offset = motif[(j+(2 if bar%4==2 else 0))%8]
                note(b+step/4+swing*(step%2), d+offset, 1.6 if genre in (2,4,9) else .68,
                     .29,'lead',.22*np.sin(j))
        if bar>=4 and not drop:
            for j in range(8):
                note(b+j*.5, d+[0,2,4,7][(j+variant)%4],.48,.105,'lead',(-1)**j*.48)
        if not drop and genre not in (4,9):
            kicks = {1:[0,1,2,3],2:[0,3],5:[0,1.75,3.5],7:[0,1,2,3],8:[0,1.5,2.75]}.get(genre,[0,1.5,2,3.25])
            for step in kicks:
                put(b+step,kick,.91)
            for step in ([2] if genre in (2,5) else [1,3]):
                put(b+step,snare,.68)
            if genre!=2:
                for j in range(16 if genre==5 else 8):
                    put(b+j/(4 if genre==5 else 2)+swing*(j%2),hat,.085 if j%2 else .046,(-1)**j*.35)
        if bar==bars-1:
            note(b+4,prog[0],2,.35,'lead')
    return buf


effects = [
    ('Whoosh','Coup de vent|Fouet|Passage éclair|Virage|Balayage|Dérapage|Souffle doux|Lame|Survol|Rafale'),
    ('Impacts','Choc sourd|Caisse sèche|Frappe métal|Coup de basse|Porte lourde|Éclat|Onde de choc|Clap|Coup double|Fracas'),
    ('Interface','Bulle|Validation|Notification|Clic|Goutte|Message|Collecte|Rebond|Étoile|Déverrouillage'),
    ('Transitions','Montée|Décollage|Aspiration|Suspense|Chute|Électricité|Retour rapide|Turbo|Arrêt vinyle|Téléportation'),
    ('Ambiances','Pluie fine|Vagues|Vent polaire|Feu de bois|Nuit d’été|Radar|Sous la mer|Espace|Machine|Orage'),
]


def effect(i):
    g, v = divmod(i,10)
    length = [.35+.09*v, .53+.12*v, .24+.065*v, 1.1+.22*v, 6][g]
    t = clock(length)
    u = t/length
    if g==0:
        peak = [.5,.8,.42,.55,.68,.4,.54,.75,.35,.55][v]
        env = np.exp(-(u-peak)**2*(22+v%3*48))
        f = [260,1700,920,450,700,1100,320,2400,160,590][v]
        x = env*(noise(t,f*.45,f*2.7)+.65*tone(t,f*1.6,-f/length))
        if v==9:
            x += np.roll(x,len(t)//5)*.7
    elif g==1:
        f = [56,175,710,45,95,1700,68,470,235,109][v]
        x = (tone(t,f,-.44*f/length)+.53*tone(t,1.71*f))*np.exp(-u*(5+v%3*5))
        x += noise(t,f, min(f*12,14000))*np.exp(-u*(12 if v!=9 else 4))*(2 if v in (1,5,7,9) else .5)
        if v==8:
            x += np.roll(x,len(t)//4)
    elif g==2:
        f = [470,660,980,1500,800,550,1320,310,1760,780][v]
        x = tone(t,f, [3300,0,0,-2100,1800,0,0,950,0,0][v])*np.exp(-u*(45 if v==3 else 8))
        if v in (1,2,5,6,8,9):
            x += np.roll(tone(t,f*[1,1.5,1.25,1,1,.75,2,1,1.5,1.333][v])*np.exp(-u*7),len(t)//4)
    elif g==3:
        f = [130,60,800,240,1250,440,1700,110,540,720][v]
        curve = f*(1+u*(2+v%4)) if v not in (2,4,6,8) else f*(1-u*.97)
        p = tau*np.cumsum(curve)/sr
        x = (.52*np.sin(p)+.24*np.sin(2.02*p)+noise(t,180,5200)*(.8 if v in (0,2,3) else .14))
        x *= (1+.6*np.sin(tau*t*(v+2))) if v in (3,5,6,9) else 1
        x *= (u if v not in (4,8) else 1-u)*np.minimum(1,(1-u)*16)
    else:
        x = noise(t,30, [9700,860,420,1200,6400,220,230,145,410,180][v])
        x *= .65+.34*np.sin(t*(2+v*.45))
        if v in (0,3):
            x += noise(t,1700,11000)*np.repeat(rng.random((len(t)+199)//200)**18,200)[:len(t)]*3
        elif v in (4,5):
            x += tone(t,3900 if v==4 else 840)*np.exp(-14*(t%(.45 if v==4 else 1.4)))*2
        elif v in (6,7,8):
            x += tone(t,75+v*5)+tone(t,74+v*5)
        elif v==9:
            x += noise(t,32,90)*np.exp(-abs(t-2))*6
        x *= np.minimum(1, np.sin(np.pi*u)*6)
    pan = .84*np.sin(np.pi*(u-.5))*(-1)**v if g==0 else .13*np.sin(5*u)
    return x[:,None]*np.sqrt(np.column_stack((1-pan,1+pan)))


for g, (group, titles, tempi) in enumerate(albums):
    for j, title in enumerate(titles.split('|')):
        n = 5*g+j
        rng = np.random.default_rng(4137+n)
        save('music', n, title, group, music(n,tempi[j]), tempi[j])
    print(group, flush=True)
for g, (group, titles) in enumerate(effects):
    for j, title in enumerate(titles.split('|')):
        n = 10*g+j
        rng = np.random.default_rng(9325+n)
        save('fx', n, title, group, effect(n))
(root/'src/soundCatalog.json').write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n', encoding='utf8')
