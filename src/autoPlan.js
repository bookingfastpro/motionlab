// Montage automatique : transforme un plan de montage (JSON) en pistes et en clips ordinaires.
// Aucun accès à l'interface : les médias, la parole et les catalogues arrivent par `ctx`.
import { STYLES } from './autoStyles.js';
import { planCuts, keptRanges, presets, hop } from './derushPlan.js';

const num = (v, d) => (v == null || v === '' || !Number.isFinite(+v) ? d : +v);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const round = (v) => Math.round(v * 1000) / 1000;
const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const plain = (s) => String(s).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}%€$]+/gu, ' ').trim();
const HEX = /^#[0-9a-f]{6}$/i;
export const ratioOf = (a) => { const [w, h] = String(a).split(':').map(Number); return w / h; };
export const FORMATS = ['9:16', '16:9', '1:1', '4:5'];
export const MOVES = ['fixe', 'zoomAvant', 'zoomArriere', 'gauche', 'droite', 'haut', 'bas', 'punch'];
export const LAYOUTS = {
  plein: null,
  haut: { w: 1, h: 0.5, x: 0, y: -0.25 }, bas: { w: 1, h: 0.5, x: 0, y: 0.25 },
  carte: { w: 0.84, h: 0.46, x: 0, y: -0.12, r: 0.06, sh: 1 },
  coin: { w: 0.36, h: 0.24, x: 0.27, y: -0.33, r: 0.12, sh: 1 },
};
const PLACES = { haut: -0.3, centre: 0, bas: 0.3 };

/** Regroupe les mots en phrases et signale hésitations et prises répétées. */
export function phrases(words, pause = 0.45) {
  const out = [];
  let cur = [];
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i + 1];
    if (!next || next.start - w.end > pause || /[.!?…]$/.test(w.text)) {
      out.push({ de: round(cur[0].start), a: round(cur.at(-1).end), texte: cur.map((x) => x.text).join(' ') });
      cur = [];
    }
  });
  const sets = out.map((p) => new Set(plain(p.texte).split(' ').filter(Boolean)));
  out.forEach((p, i) => {
    const notes = [];
    if (/(^|\s)(euh+|heu+|hum+|ben|bah)(?=[\s,.…]|$)/i.test(p.texte)) notes.push('hésitation');
    for (let j = i + 1; j < Math.min(out.length, i + 4); j++) {
      const common = [...sets[i]].filter((w) => sets[j].has(w)).length;
      if (sets[i].size >= 3 && common / Math.min(sets[i].size, sets[j].size) >= 0.7) { notes.push(`prise répétée plus loin (${out[j].de} s)`); break; }
    }
    if (notes.length) p.notes = notes;
  });
  return out;
}

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const luma = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return r * 0.2126 + g * 0.7152 + b * 0.0722; };
export const contrast = (a, b) => { const x = luma(a), y = luma(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const vivid = (h) => { const c = rgb(h), hi = Math.max(...c); return hi && (hi - Math.min(...c)) / hi > 0.35; };

/** Habille un modèle de texte avec la palette du montage : [principale, secondaire, encre, fond]. */
export function tint(s, [main, second, ink, back]) {
  const best = (on) => [ink, back, '#ffffff', '#111111'].find((c) => contrast(c, on) >= 4.5) || (contrast('#ffffff', on) > contrast('#111111', on) ? '#ffffff' : '#111111');
  if (s.bg) {
    s.bgColor = s.bgOpacity < 1 ? back : main;
    s.color = best(s.bgColor);
    s.decoColor = s.bgOpacity < 1 ? main : s.color;
  } else {
    const dark = !vivid(s.color) && luma(s.color) < 0.2;
    s.color = dark ? back : vivid(s.color) ? main : ink;
    if (s.strokeW) s.stroke = luma(s.stroke) < 0.3 ? back : ink;
    s.decoColor = main;
  }
  if (s.fill === 'gradient') s.grad = s.grad.length > 2 ? [ink, main, second] : [main, second];
  if (s.multi || s.palette) s.palette = [main, ink, second];
  if (s.extrude) s.extrudeColor = contrast(second, s.color) > 3.5 ? second : back;
  if (s.hardShadow) s.hardShadowColor = back;
  if (s.glowColor) s.glowColor = main;
  if (s.mixWord !== 'none') s.mixColor = main;
  if (s.sub) s.sub = { ...s.sub, color: s.bg ? s.color : ink };
  return s;
}

/** Resserre chaque mot sur la voix réellement entendue : la transcription étire souvent les mots sur les silences. */
export function tightenWords(words, scores, limit = 0.3) {
  if (!scores?.length) return words;
  return words.map((w) => {
    if (w.end - w.start < 0.5) return w;
    let a = Math.floor(w.start / hop), b = Math.min(scores.length, Math.ceil(w.end / hop)) - 1;
    const first = a, last = b;
    while (a < b && scores[a] < limit) a++;
    while (b > a && scores[b] < limit) b--;
    if (a >= b) return w;
    // un silence au milieu : le mot est du côté de la voix qui le précède
    for (let i = a, quiet = 0; i <= b; i++) { quiet = scores[i] < limit ? quiet + 1 : 0; if (quiet * hop > 0.4) { b = i - quiet; break; } }
    return { ...w, start: a > first ? round(a * hop) : w.start, end: b < last ? round(Math.max((b + 1) * hop, a * hop + 0.08)) : w.end };
  });
}

/** Corrige des mots mal transcrits : { "ce qui est écrit": "ce qui est dit" }. Les temps sont conservés. */
export function correctWords(words, fixes) {
  let out = words;
  const missing = [];
  for (const [wrong, right] of Object.entries(fixes || {})) {
    const seq = plain(wrong).split(' ').filter(Boolean), good = String(right).split(/\s+/).filter(Boolean);
    if (!seq.length) continue;
    const next = [];
    let hits = 0;
    for (let i = 0; i < out.length;) {
      let n = 0, got = [];
      while (got.length < seq.length && i + n < out.length) got.push(...plain(out[i + n++].text).split(' ').filter(Boolean));
      if (got.length === seq.length && got.every((w, k) => w === seq[k])) {
        const a = out[i].start, d = (out[i + n - 1].end - a) / Math.max(1, good.length);
        good.forEach((text, k) => next.push({ text, start: a + k * d, end: a + (k + 1) * d }));
        i += n; hits++;
      } else next.push(out[i++]);
    }
    if (!hits) missing.push(wrong);
    out = next;
  }
  return { words: out, missing };
}

/** Position d'un plan qui remplit l'image en gardant le point (fx, fy) de la source visible. */
function focus(media, A, fit, scale, fx, fy) {
  if (fit !== 'cover' || !media.width || !media.height) return { x: 0, y: 0 };
  const m = media.width / media.height;
  const w = Math.max(1, m / A) * scale, h = Math.max(1, A / m) * scale; // taille affichée, en images
  return {
    x: clamp((0.5 - fx) * w, -(w - 1) / 2, (w - 1) / 2),
    y: clamp((0.5 - fy) * h, -(h - 1) / 2, (h - 1) / 2),
  };
}

function movement(kind, clip, at) {
  const { in: a, out: b } = clip;
  const s = clip.scale;
  const key = (t, scale, dx = 0, dy = 0) => {
    const p = at(scale, dx, dy);
    return { t: round(t), x: p.x, y: p.y, scale: round(scale), rot: 0, opacity: 1 };
  };
  switch (kind) {
    case 'zoomAvant': return [key(a, s), key(b, s * 1.12)];
    case 'zoomArriere': return [key(a, s * 1.12), key(b, s)];
    case 'gauche': return [key(a, s * 1.12, 0.16), key(b, s * 1.12, -0.16)];
    case 'droite': return [key(a, s * 1.12, -0.16), key(b, s * 1.12, 0.16)];
    case 'haut': return [key(a, s * 1.12, 0, 0.16), key(b, s * 1.12, 0, -0.16)];
    case 'bas': return [key(a, s * 1.12, 0, -0.16), key(b, s * 1.12, 0, 0.16)];
    case 'punch': { const k = Math.min(b, a + 0.22 * clip.speed); return [key(a, s * 1.18), key(k, s * 1.04), key(b, s * 1.08)]; }
    default: return null;
  }
}

/**
 * Compile un plan. ctx : { media, words: Map(id → mots), scores: Map(id → voix), beats(mediaId), presets, captions,
 *   items: Map(clé → élément), transitions, filters, anims, loops, textAnims, fonts, defaults, newId, svg(scène, calque) → média }
 * Retourne { aspect, background, tracks, clips, warnings, duration, plans }.
 */
export function compile(plan, ctx) {
  const errors = [], warnings = [];
  const fail = (m) => { errors.push(m); };
  const style = STYLES.find((s) => s.id === plan.style) || (fail(`style inconnu « ${plan.style} » (choix : ${STYLES.map((s) => s.id).join(', ')})`), STYLES[0]);
  const aspect = plan.format || '9:16';
  if (!FORMATS.includes(aspect)) fail(`format inconnu « ${aspect} »`);
  const A = ratioOf(FORMATS.includes(aspect) ? aspect : '9:16'), tall = A < 0.9;
  const colors = style.couleurs.map((c, i) => { const v = plan.couleurs?.[['principale', 'secondaire', 'encre', 'fond'][i]]; if (v && !HEX.test(v)) fail(`couleur invalide « ${v} » (attendu #rrggbb)`); return HEX.test(v || '') ? v : c; });
  const byId = new Map(ctx.media.map((m) => [m.id, m]));
  const mediaFor = (ref, where) => {
    const m = byId.get(ref) || ctx.media.find((x) => x.name === ref);
    if (!m) fail(`${where} : média introuvable « ${ref} »`);
    return m;
  };
  // corrections appliquées avant tout : sous-titres et déclencheurs « mot » voient le bon texte
  const fixes = plan.sousTitres?.corrections;
  const words = new Map([...ctx.words].map(([id, w]) => [id, fixes ? correctWords(w, fixes).words : w]));
  if (fixes) for (const k of correctWords([...ctx.words.values()].flat(), fixes).missing) warnings.push(`sousTitres : « ${k} » introuvable dans la transcription, correction ignorée`);
  const known = (value, set, where) => { if (value && !(set.has ? set.has(value) : value in set)) { fail(`${where} : « ${value} » n’existe pas dans le catalogue`); return null; } return value; };
  const make = (o) => ({ id: ctx.newId('c'), mediaId: null, in: 0, speed: 1, volume: 0, scale: 1, x: 0, y: 0, opacity: 1, ...o });
  const end = (c) => c.start + (c.out - c.in) / c.speed;

  // ---------- plans principaux ----------
  const main = [], plans = [], spoken = [];
  let t = 0, moveIndex = 0, transIndex = 0;
  const beats = plan.musique && plan.caleRythme ? ctx.beats(plan.musique.media, num(plan.musique.de, 0)) : [];
  if (!list(plan.plans).length) fail('aucun plan : « plans » est vide');
  list(plan.plans).forEach((p, i) => {
    const where = `plan ${i + 1}`;
    const m = mediaFor(p.media, where);
    if (!m) return;
    if (m.type === 'audio') return fail(`${where} : « ${m.name} » est un son, utilise « voix » ou « musique »`);
    const image = m.type === 'image', speed = image ? 1 : clamp(num(p.vitesse, 1), 0.25, 4);
    let de = image ? 0 : Math.max(0, num(p.de, 0)), a = image ? num(p.duree, num(p.a, 3)) : num(p.a, num(p.duree) != null ? de + num(p.duree) * speed : m.duration);
    if (!image && a > m.duration + 0.05) warnings.push(`${where} : la fin demandée (${a} s) dépasse le média, ramenée à ${round(m.duration)} s`);
    if (!image) a = Math.min(a, m.duration);
    if (!(a - de >= 0.2)) return fail(`${where} : durée trop courte ou bornes inversées (${de} → ${a})`);
    const volume = image ? 0 : clamp(num(p.son, 0), 0, 2);
    const voice = volume > 0 && !!words.get(m.id)?.length;
    // silences retirés à l'intérieur du plan
    let ranges = [[de, a]];
    const scores = ctx.scores.get(m.id);
    if (p.serrer && voice && scores) {
      const part = scores.subarray(Math.floor(de / hop), Math.ceil(a / hop));
      const seg = { in: de, out: a, speed };
      const cuts = planCuts(part, seg, presets.Dynamique);
      if (cuts) ranges = keptRanges(seg, cuts).filter(([x, y]) => y - x > 0.12);
      if (!ranges.length) ranges = [[de, a]];
    } else if (p.serrer && !scores) warnings.push(`${where} : « serrer » ignoré, écoute d’abord ce média avec ecouter_media`);
    // calage du changement de plan sur la musique
    if (!voice && beats.length && ranges.length === 1) {
      const stop = t + (a - de) / speed;
      const near = beats.reduce((x, b) => (Math.abs(b - stop) < Math.abs(x - stop) ? b : x), Infinity);
      const wanted = de + (near - t) * speed;
      if (Math.abs(near - stop) <= 0.35 && wanted - de >= 0.35 * speed && (image || wanted <= m.duration)) { a = wanted; ranges = [[de, a]]; }
    }
    const fit = p.cadrage === 'ajuster' ? 'contain' : 'cover';
    const base = clamp(num(p.zoom, 1), 1, 3), fx = clamp(num(p.sujet?.x, 0.5), 0, 1), fy = clamp(num(p.sujet?.y, 0.5), 0, 1);
    if (fit === 'cover' && m.width && Math.max(1080 * Math.min(1, A) / m.width, 1080 / Math.min(1, A) / m.height) * base > 2.2) warnings.push(`${where} : image très agrandie, elle risque d’être floue`);
    const move = p.mouvement ?? (voice ? 'fixe' : style.mouvements[moveIndex++ % style.mouvements.length]);
    if (!MOVES.includes(move)) fail(`${where} : mouvement inconnu « ${move} » (${MOVES.join(', ')})`);
    const filter = p.filtre === 'aucun' ? null : known(p.filtre, ctx.filters, where) || style.filtre[0];
    const start = t;
    ranges.forEach(([x, y], k) => {
      // un léger changement de cadre masque chaque coupe dans la parole
      const s = base * (voice && ranges.length > 1 && k % 2 ? 1.1 : 1);
      const c = make({ mediaId: m.id, start: round(t), in: round(x), out: round(y), speed, volume, scale: s, fit });
      const at = (scale, dx = 0, dy = 0) => focus(m, A, fit, scale, clamp(fx - dx, 0, 1), clamp(fy - dy, 0, 1));
      Object.assign(c, at(s));
      if (fit === 'contain') c.bgFill = 'blur';
      const keys = movement(move, c, at);
      if (keys) c.keys = keys;
      if (filter) c.filter = { id: filter, amount: clamp(num(p.intensiteFiltre, style.filtre[1]), 0, 100) };
      if (k === 0 && i > 0) {
        const prevVoice = plans.at(-1)?.voice;
        const auto = p.transition == null || p.transition === 'auto';
        // une transition ralentit le début du plan : jamais automatique sur une voix
        let type = auto ? (voice || prevVoice || (transIndex++ % 2 && style.plan[1] < 3) ? 'aucune' : style.transitions[(i - 1) % style.transitions.length]) : p.transition;
        if (type !== 'aucune' && known(type, ctx.transitions, where)) {
          if (voice && !auto) warnings.push(`${where} : transition posée sur une parole, vérifie la synchronisation`);
          c.trans = { type, dur: clamp(num(p.dureeTransition, style.dur), 0.1, Math.min(1.5, (y - x) / speed / 2, (main.at(-1) ? (end(main.at(-1)) - main.at(-1).start) / 2 : 1))) };
        }
      }
      // les mots prononcés, replacés sur la timeline
      if (voice) for (const w of words.get(m.id)) {
        const mid = (w.start + w.end) / 2;
        if (mid >= x && mid < y) spoken.push({ text: w.text, start: t + (Math.max(w.start, x) - x) / speed, end: t + (Math.min(w.end, y) - x) / speed });
      }
      main.push(c);
      t += (y - x) / speed;
    });
    if (voice && volume < 0.5) warnings.push(`${where} : la voix est basse (son ${volume})`);
    if (!voice && t - start > style.plan[1] * 1.7) warnings.push(`${where} : ${round(t - start)} s sans coupe, c’est long pour le style « ${style.nom} »`);
    plans.push({ n: i + 1, media: m.name, debut: round(start), fin: round(t), voice });
  });
  const duration = round(t);

  // ---------- repères de temps ----------
  const when = (o, where, fallback) => {
    let from = 0, limit = duration;
    if (o.plan != null) {
      const p = plans.find((x) => x.n === +o.plan);
      if (!p) { fail(`${where} : le plan ${o.plan} n’existe pas`); return null; }
      from = p.debut; limit = p.fin;
    }
    let start = from + num(o.debut, 0);
    if (o.mot) {
      const wanted = plain(o.mot).split(' ')[0];
      const w = spoken.find((x) => x.start >= from - 0.01 && plain(x.text).split(' ').some((k) => k === wanted || k.startsWith(wanted) && wanted.length > 3));
      if (w) { start = w.start; limit = duration; } else warnings.push(`${where} : le mot « ${o.mot} » n’est pas prononcé dans les plans gardés, élément placé à ${round(start)} s`);
    }
    let stop = o.fin != null ? from + num(o.fin, 0) : o.duree != null ? start + num(o.duree, fallback) : Math.max(start + 1, Math.min(limit, start + fallback));
    if (start >= duration - 0.2) { fail(`${where} : commence après la fin de la vidéo (${duration} s)`); return null; }
    stop = Math.min(stop, duration);
    if (stop - start < 0.3) { fail(`${where} : moins de 0,3 s à l’écran`); return null; }
    return [round(start), round(stop)];
  };
  const place = (o) => ({ x: clamp(num(o.x, 0), -0.7, 0.7), y: clamp(o.y == null && typeof o.position === 'string' ? PLACES[o.position] ?? 0 : num(o.y, 0), -0.7, 0.7) });

  // ---------- pistes au-dessus des plans ----------
  const layer = (free = []) => ({
    rows: free,
    /** Première suite de `n` pistes libres sur [a, b]. */
    take(a, b, n = 1) {
      let k = 0;
      const busy = (row) => row?.some((c) => c.start < b - 1e-3 && end(c) > a + 1e-3);
      while (Array.from({ length: n }, (_, i) => this.rows[k + i]).some(busy)) k++;
      return Array.from({ length: n }, (_, i) => (this.rows[k + i] ??= []));
    },
  });
  const overlays = layer(), scenes = layer(), titles = layer(), voices = layer(), effects = layer();
  const zones = []; // textes à l'écran, pour repérer les chevauchements

  list(plan.superpositions).forEach((o, i) => {
    const where = `superposition ${i + 1}`, m = mediaFor(o.media, where);
    if (!m) return;
    if (m.type === 'audio') return fail(`${where} : « ${m.name} » est un son`);
    const span = when(o, where, 2.5);
    if (!span) return;
    const de = m.type === 'image' ? 0 : Math.max(0, num(o.de, 0));
    let len = span[1] - span[0];
    if (m.type === 'video') len = Math.min(len, m.duration - de);
    if (!(len > 0.2)) return fail(`${where} : passage vide dans « ${m.name} »`);
    const layout = o.disposition || 'plein';
    if (!(layout in LAYOUTS)) return fail(`${where} : disposition inconnue « ${layout} » (${Object.keys(LAYOUTS).join(', ')})`);
    const f = LAYOUTS[layout];
    const c = make({ mediaId: m.id, start: span[0], in: round(de), out: round(de + len), volume: clamp(num(o.son, 0), 0, 2), fit: 'cover' });
    c.filter = { id: style.filtre[0], amount: style.filtre[1] };
    if (f) {
      Object.assign(c, { x: num(o.x, f.x), y: num(o.y, f.y), frame: { w: f.w, h: f.h, r: f.r || 0, sh: f.sh || 0, bw: 0, z0: 1, z1: 1.1 } });
      c.animIn = { type: layout === 'haut' ? 'slideDown' : layout === 'bas' ? 'slideUp' : 'pop', dur: 0.35 };
      c.animOut = { type: 'fade', dur: 0.2 };
    } else {
      Object.assign(c, focus(m, A, 'cover', 1, clamp(num(o.sujet?.x, 0.5), 0, 1), clamp(num(o.sujet?.y, 0.5), 0, 1)));
      const at = (scale, dx = 0, dy = 0) => focus(m, A, 'cover', scale, 0.5 - dx, 0.5 - dy);
      if (!o.sujet) c.keys = movement('zoomAvant', c, at);
    }
    overlays.take(span[0], end(c))[0].push(c);
  });

  const textStyle = (o, where, bare) => {
    const role = { accroche: style.accroche, titre: style.titre, appel: style.appel, info: 'Encadré info' }[o.role || 'titre'];
    const preset = known(o.modele, ctx.presets, where) || role;
    const s = { ...ctx.defaults, ...(ctx.presets[preset] || {}) };
    tint(s, colors);
    if (bare && !o.modele && !o.role) Object.assign(s, ctx.defaults, { color: colors[2], outlineW: 0, shadow: false, textAnim: 'none' });
    if (o.police && known(o.police, ctx.fonts, where)) s.font = o.police;
    if (o.couleur) HEX.test(o.couleur) ? Object.assign(s, { color: o.couleur, fill: 'solid', multi: false }) : fail(`${where} : couleur invalide`);
    if (o.couleurFond) HEX.test(o.couleurFond) ? (s.bgColor = o.couleurFond) : fail(`${where} : couleur de fond invalide`);
    if (o.animation && known(o.animation, ctx.textAnims, where)) s.textAnim = o.animation;
    return structuredClone(s);
  };
  const wrap = (text, max) => {
    if (text.includes('\n')) return text;
    const rows = [''];
    for (const w of text.split(/\s+/)) (rows.at(-1) + ' ' + w).trim().length > max && rows.at(-1) ? rows.push(w) : (rows[rows.length - 1] = (rows.at(-1) + ' ' + w).trim());
    return rows.join('\n');
  };
  const readable = (text, a, b, where) => { const n = plain(text).length; if (n / (b - a) > 20) warnings.push(`${where} : ${n} caractères en ${round(b - a)} s, trop rapide à lire`); };

  list(plan.textes).forEach((o, i) => {
    const where = `texte ${i + 1}`, text = String(o.texte ?? '').trim();
    if (!text) return fail(`${where} : vide`);
    const span = when(o, where, 2.5);
    if (!span) return;
    const s = textStyle(o, where);
    // un retour à la ligne sert de sous-titre dans certains modèles : on ne coupe que les autres
    const c = make({ text: s.sub ? text : wrap(text, tall ? 16 : 26), words: null, style: s, start: span[0], out: round(span[1] - span[0]), ...place(o.y == null && !o.position ? { ...o, position: 'haut' } : o), scale: clamp(num(o.taille, 1), 0.3, 3) });
    if (s.textAnim === 'none') c.animIn = { type: known(o.entree, ctx.anims, where) || 'pop', dur: 0.4 };
    c.animOut = { type: known(o.sortie, ctx.anims, where) || 'fade', dur: 0.25 };
    titles.take(...span)[0].push(c);
    zones.push({ where, a: span[0], b: span[1], x: c.x, y: c.y });
    readable(text, ...span, where);
  });

  const elementClip = (o, where, span) => {
    const item = ctx.items.get(o.element);
    if (!item) { fail(`${where} : élément inconnu « ${o.element} »`); return null; }
    const s = { ...ctx.defaults, ...item.style, color: colors[0], secondary: colors[1], ink: colors[2], panel: colors[3] };
    // certains éléments sont dessinés à l'encre foncée sur un fond coloré : on garde ce sens
    const { ink, panel } = item.style || {};
    if (HEX.test(ink || '') && luma(ink) < 0.2 && HEX.test(panel || '') && vivid(panel)) [s.ink, s.panel] = [colors[3], colors[2]];
    if (o.couleurs) list(o.couleurs).forEach((c, k) => (HEX.test(c) ? (s[['color', 'secondary', 'ink', 'panel'][k]] = c) : fail(`${where} : couleur invalide`)));
    if (o.detail != null) s.detail = String(o.detail);
    if (o.valeur != null) s.value = num(o.valeur, 0);
    // un exemple du catalogue (« Camille Laurent ») ne doit jamais finir dans la vidéo
    if (o.texte == null || (item.detail && o.detail == null)) warnings.push(`${where} : « ${o.element} » garde un texte d’exemple (${[o.texte == null && item.text, item.detail && o.detail == null && item.detail].filter(Boolean).join(' / ')}), remplace-le ou mets ""`);
    if (item.detail && o.detail == null) s.detail = '';
    const size = item.size, wide = clamp(num(o.taille, 0.8), 0.2, 1.4);
    // taille : part de la largeur de l'image
    let scale = wide / 0.8;
    if (size) { const W = Math.max(A, 1), H = Math.max(1 / A, 1); scale = wide * W / (Math.min(W * 0.9 / size[0], H * 0.8 / size[1], Math.max(W * 0.9 / 520, H * 0.8 / 520)) * size[0]); }
    return make({ text: String(o.texte ?? item.text), words: null, style: s, start: span[0], out: round(span[1] - span[0]), ...place(o), scale, animOut: { type: 'fade', dur: 0.3 } });
  };
  list(plan.motion).forEach((o, i) => {
    const where = `motion ${i + 1}`, span = when(o, where, 3);
    if (!span) return;
    if (span[1] - span[0] < 1.5) warnings.push(`${where} : moins de 1,5 s, l’animation n’aura pas le temps de se poser`);
    const c = elementClip(o, where, span);
    if (!c) return;
    titles.take(...span)[0].push(c);
    zones.push({ where, a: span[0], b: span[1], x: c.x, y: c.y });
  });

  // ---------- scènes dessinées sur mesure : des calques liés, comme un modèle ----------
  list(plan.scenes).forEach((sc, i) => {
    const where = `scène ${i + 1}`, span = when(sc, where, 3.5), layers = list(sc.calques);
    if (!span) return;
    if (!layers.length) return fail(`${where} : aucun calque`);
    if (layers.length > 12) return fail(`${where} : 12 calques au plus`);
    const linkId = ctx.newId('model'), len = span[1] - span[0], rows = scenes.take(span[0], span[1], layers.length);
    layers.forEach((l, k) => {
      const w = `${where}, calque ${k + 1}`;
      const a = clamp(num(l.debut, 0), 0, len - 0.2), b = clamp(num(l.fin, len), a + 0.2, len), at = [round(span[0] + a), round(span[0] + b)];
      let c;
      if (l.svg) {
        const m = ctx.svg(sc, l);
        if (!m) return fail(`${w} : dessin SVG illisible`);
        // largeur : part de la largeur de l'image occupée par le dessin (absente : toute l'image)
        const k0 = Math.min(1, m.width / m.height / A);
        c = make({ mediaId: m.id, start: at[0], out: round(at[1] - at[0]), fit: 'contain', scale: l.largeur ? clamp(num(l.largeur, 1), 0.02, 3) / k0 : 1, ...place(l) });
      } else if (l.element) c = elementClip(l, w, at);
      else if (l.texte) {
        c = make({ text: String(l.texte), words: null, style: textStyle(l, w, true), start: at[0], out: round(at[1] - at[0]), ...place(l), scale: clamp(num(l.taille, 1), 0.2, 4) });
        readable(l.texte, ...at, w);
      } else return fail(`${w} : il faut « svg », « texte » ou « element »`);
      if (!c) return;
      Object.assign(c, { rot: num(l.rotation, 0), opacity: clamp(num(l.opacite, 1), 0, 1), linkId, modelName: sc.nom || `Motion design ${i + 1}` });
      if (l.entree && l.entree !== 'aucune' && known(l.entree, ctx.anims, w)) c.animIn = { type: l.entree, dur: clamp(num(l.dureeEntree, 0.5), 0.05, 3) };
      c.animOut = l.sortie === 'aucune' ? null : { type: known(l.sortie, ctx.anims, w) || 'fade', dur: 0.25 };
      if (l.boucle && known(l.boucle, ctx.loops, w)) c.animLoop = { type: l.boucle, speed: clamp(num(l.vitesseBoucle, 1), 0.1, 4) };
      if (list(l.cles).length) {
        let prev = { x: c.x, y: c.y, scale: 1, rot: c.rot, opacity: c.opacity };
        c.keys = list(l.cles).map((q) => ({ ...q, t: num(q.t, 0) })).sort((x, y) => x.t - y.t).map((q) => {
          prev = { x: num(q.x, prev.x), y: num(q.y, prev.y), scale: num(q.echelle, prev.scale), rot: num(q.rotation, prev.rot), opacity: clamp(num(q.opacite, prev.opacity), 0, 1) };
          return { t: round(clamp(q.t, 0, c.out)), ...prev, scale: round(prev.scale * c.scale) };
        });
      }
      rows[k].push(c);
    });
    // repère de la scène : le centre de ses objets, ou tout l'écran si un dessin le remplit
    const placed = layers.map(place), mean = (k) => placed.reduce((n, p) => n + p[k], 0) / placed.length;
    zones.push({ where, a: span[0], b: span[1], x: mean('x'), y: mean('y'), full: layers.some((l) => l.svg && !l.largeur) });
  });

  // ---------- voix off, sous-titres ----------
  list(plan.voix).forEach((o, i) => {
    const where = `voix ${i + 1}`, m = mediaFor(o.media, where);
    if (!m) return;
    const from = num(o.debut, 0), de = Math.max(0, num(o.de, 0)), a = Math.min(num(o.a, m.duration), m.duration);
    if (!(a > de) || from >= duration) return fail(`${where} : bornes invalides`);
    const out = Math.min(a, de + duration - from);
    if (a - out > 0.1) warnings.push(`${where} : coupée à la fin des images (${round(a - out)} s perdues)`);
    const c = make({ mediaId: m.id, start: round(from), in: round(de), out: round(out), volume: clamp(num(o.son, 1), 0, 2) });
    voices.take(from, end(c))[0].push(c);
    for (const w of words.get(m.id) || []) if (w.start >= de && w.end <= out + 0.05) spoken.push({ text: w.text, start: from + w.start - de, end: from + w.end - de });
  });
  spoken.sort((x, y) => x.start - y.start);
  const captions = [];
  const sub = plan.sousTitres === false ? null : typeof plan.sousTitres === 'object' && plan.sousTitres ? plan.sousTitres : {};
  if (sub && spoken.length) {
    const name = known(sub.modele, ctx.captions, 'sousTitres') || style.sousTitres;
    const s = { ...ctx.defaults, ...ctx.captions[name] };
    // mot prononcé : aux couleurs du montage, si elles se détachent du texte
    if (s.highlightMode === 'box') { s.highlightBg = colors[0]; s.highlight = contrast(colors[3], colors[0]) >= 3 ? colors[3] : colors[2]; } else if (contrast(colors[0], s.stroke) >= 3) s.highlight = colors[0];
    if (sub.accent) HEX.test(sub.accent) ? (s.highlight = sub.accent) : fail('sousTitres : accent invalide');
    const y = clamp(num(sub.y, tall ? 0.18 : 0.32), -0.45, 0.45);
    for (const g of ctx.group(spoken, { maxWords: clamp(Math.round(num(sub.mots, tall ? 3 : 6)), 1, 10), maxDur: 2.5 })) {
      const stop = Math.min(g.end, duration);
      if (stop - g.start < 0.05) continue;
      captions.push(make({ caption: true, text: g.words.map((w) => w.text).join(' '), words: g.words, style: { ...s }, start: round(g.start), out: round(stop - g.start), y }));
    }
    for (const z of zones) if (!z.full && Math.abs(z.y - y) < 0.1 && captions.some((c) => c.start < z.b && end(c) > z.a)) warnings.push(`${z.where} : superposé aux sous-titres (y ${y})`);
  }
  zones.forEach((p, i) => zones.slice(i + 1).forEach((q) => {
    if (p.a < q.b - 0.1 && q.a < p.b - 0.1 && !p.full && !q.full && Math.abs(p.y - q.y) < 0.13 && Math.abs(p.x - q.x) < 0.3) warnings.push(`${p.where} et ${q.where} : superposés de ${round(Math.max(p.a, q.a))} à ${round(Math.min(p.b, q.b))} s`);
  }));
  if (tall) for (const z of zones) if (!z.full && z.y > 0.37) warnings.push(`${z.where} : trop bas, caché par les boutons des réseaux`);

  // ---------- musique et bruitages ----------
  const music = [];
  if (plan.musique) {
    const m = mediaFor(plan.musique.media, 'musique');
    if (m && m.type !== 'audio') fail(`musique : « ${m.name} » n’est pas un son`);
    else if (m) {
      const de = clamp(num(plan.musique.de, 0), 0, Math.max(0, m.duration - 1)), talk = spoken.length > 0;
      let at = 0, from = de;
      while (at < duration - 0.05) {
        const len = Math.min(m.duration - from, duration - at);
        music.push(make({ mediaId: m.id, start: round(at), in: round(from), out: round(from + len), volume: clamp(num(plan.musique.volume, talk ? 0.35 : 0.8), 0, 2), ...(talk ? { duck: clamp(num(plan.musique.attenuation, 0.6), 0, 1) } : {}) }));
        at += len; from = 0;
        if (len < 0.5) break;
      }
      music[0].fadeIn = 0.2;
      const last = music.at(-1);
      last.fadeOut = Math.min(1.2, end(last) - last.start);
    }
  }
  const sounds = list(plan.bruitages).map((o, i) => ({ ...o, where: `bruitage ${i + 1}` }));
  if (plan.bruitagesAuto !== false && ctx.autoSounds) {
    const [whoosh, hit] = ctx.autoSounds;
    if (whoosh) for (const c of main) if (c.trans) sounds.push({ media: whoosh, debut: Math.max(0, c.start - 0.18), son: 0.35, where: 'bruitage' });
    if (hit && plan.textes?.[0]) { const first = titles.rows.flat().sort((x, y) => x.start - y.start)[0]; if (first) sounds.push({ media: hit, debut: first.start, son: 0.4, where: 'bruitage' }); }
  }
  for (const o of sounds) {
    const m = mediaFor(o.media, o.where);
    if (!m) continue;
    const span = when({ ...o, fin: null, duree: m.duration }, o.where, m.duration);
    if (span) effects.take(...span)[0].push(make({ mediaId: m.id, start: span[0], out: round(Math.min(m.duration, span[1] - span[0])), volume: clamp(num(o.son, 0.5), 0, 2) }));
  }

  // ---------- contrôle d'ensemble ----------
  if (duration < 10 || duration > 60) warnings.push(`durée ${duration} s : la cible est de 10 à 60 s`);
  if (duration && !zones.some((z) => z.a < 2) && !captions.some((c) => c.start < 2)) warnings.push('aucun texte ni motion design dans les 2 premières secondes : l’accroche est faible');
  const marks = [0, ...zones.map((z) => z.a).sort((x, y) => x - y), duration];
  marks.slice(1).forEach((m, i) => { if (m - marks[i] > 10) warnings.push(`rien à l’écran de ${round(marks[i])} à ${round(m)} s : ajoute un motion design ou une image`); });
  if (errors.length) throw Object.assign(Error('Plan refusé, rien n’a été modifié :\n- ' + errors.join('\n- ')), { plan: true });

  // ---------- numérotation des pistes, de bas en haut ----------
  const tracks = [], clips = [];
  const video = [main, ...overlays.rows, ...scenes.rows, ...titles.rows, captions].filter((r, i) => !i || r.length);
  const audio = [music, ...voices.rows, ...effects.rows].filter((r, i) => !i || r.length);
  video.forEach((row, i) => { const id = 'V' + (i + 1); tracks.unshift({ id, kind: 'video' }); row.forEach((c) => clips.push({ ...c, track: id })); });
  audio.forEach((row, i) => { const id = 'A' + (i + 1); tracks.push({ id, kind: 'audio' }); row.forEach((c) => clips.push({ ...c, track: id })); });
  return { aspect, background: colors[3], tracks, clips, warnings, duration, plans };
}
