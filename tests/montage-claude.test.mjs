import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect } from 'node:net';
import { inflateRawSync } from 'node:zlib';
import { compile, phrases, tightenWords, correctWords, contrast, tint } from '../src/autoPlan.js';
import { STYLES, TYPES } from '../src/autoStyles.js';
import { musicIndex } from '../src/music.js';
import { openBridge, connectorFile } from '../windows/claude/bridge.mjs';
import { TOOLS } from '../windows/claude/tools.mjs';

const read = (f) => readFile(new URL('../' + f, import.meta.url), 'utf8');
const word = (text, start, end) => ({ text, start, end });
const talk = [word('Le', 1, 1.2), word('café', 1.2, 1.7), word('chaud', 3, 3.5), word('arrive', 3.5, 4)];
const base = {
  media: [{ id: 'v', name: 'v.mp4', type: 'video', duration: 20, width: 1080, height: 1920 }, { id: 'h', name: 'h.mp4', type: 'video', duration: 8, width: 1920, height: 1080 },
    { id: 'p', name: 'p.jpg', type: 'image', width: 1000, height: 1000 }, { id: 'a', name: 'a.mp3', type: 'audio', duration: 6 }],
  words: new Map([['v', talk]]), scores: new Map(), beats: () => [2.2, 4.3], presets: {}, captions: Object.fromEntries(STYLES.map((s) => [s.sousTitres, { stroke: '#000000', highlight: '#ffd400' }])),
  items: new Map([['kSlab', { key: 'kSlab', text: 'Nom', detail: 'Rôle', size: [520, 200], style: { ink: '#ffffff', panel: '#101010' } }]]),
  transitions: { fade: {}, punch: {} }, filters: new Map([['nb', {}]]), anims: { pop: {}, fade: {} }, loops: {}, textAnims: { none: '' }, fonts: new Set(['Anton']),
  defaults: { color: '#ffffff', stroke: '#000000', strokeW: 8, mixWord: 'none', fill: 'solid', textAnim: 'none', bg: false }, svg: () => ({ id: 'g', width: 300, height: 300 }),
  group: (w) => [{ start: w[0].start, end: w.at(-1).end, words: w }],
};
const run = (plan, ctx = {}) => { let n = 0; return compile({ style: 'reseaux', ...plan }, { ...base, newId: (p) => p + ++n, ...ctx }); };
const len = (c) => (c.out - c.in) / c.speed;

test('un plan devient des clips bout à bout, sous-titrés aux bons instants', () => {
  const r = run({ plans: [{ media: 'p', duree: 2 }, { media: 'v', de: 1, a: 4, son: 1 }] });
  const main = r.clips.filter((c) => c.track === 'V1');
  assert.equal(main.length, 2);
  assert.equal(main[1].start, main[0].start + len(main[0]));
  assert.equal(r.duration, 5);
  const cap = r.clips.find((c) => c.caption);
  assert.deepEqual(cap.words.map((w) => [w.text, +w.start.toFixed(2)]), [['Le', 2], ['café', 2.2], ['chaud', 4], ['arrive', 4.5]]);
  assert.equal(main[1].trans, undefined, 'pas de transition automatique sur une voix');
});

test('« serrer » coupe le silence et la voix reste synchronisée', () => {
  const hop = 512 / 16000, scores = new Float32Array(Math.ceil(20 / hop));
  for (const [a, b] of [[1, 1.7], [3, 4]]) scores.fill(0.95, Math.floor(a / hop), Math.ceil(b / hop));
  const r = run({ plans: [{ media: 'v', de: 0.9, a: 4.1, son: 1, serrer: true }] }, { scores: new Map([['v', scores]]) });
  const main = r.clips.filter((c) => c.track === 'V1');
  assert.ok(main.length >= 2 && r.duration < 2.6, `${main.length} morceaux, ${r.duration} s`);
  const chaud = r.clips.find((c) => c.caption).words.find((w) => w.text === 'chaud');
  const piece = main.find((c) => 3.2 >= c.in && 3.2 < c.out);
  assert.ok(Math.abs(chaud.start - (piece.start + Math.max(0, 3 - piece.in))) < 0.02);
  assert.notEqual(main[0].scale, main[1].scale, 'le cadre change pour masquer la coupe');
});

test('les plans muets se calent sur la musique', () => {
  const r = run({ caleRythme: true, musique: { media: 'a' }, plans: [{ media: 'h', de: 0, a: 2 }, { media: 'p', duree: 2 }] });
  assert.deepEqual(r.plans.map((p) => p.fin), [2.2, 4.3]);
});

test('un élément suit le mot prononcé et un cadrage ne laisse jamais de vide', () => {
  const r = run({ plans: [{ media: 'p', duree: 2 }, { media: 'v', de: 1, a: 4, son: 1 }], motion: [{ element: 'kSlab', texte: 'Chaud', detail: '', mot: 'chaud', duree: 1 }] });
  assert.equal(r.clips.find((c) => c.text === 'Chaud').start, 4);
  const pan = run({ plans: [{ media: 'h', de: 0, a: 4, mouvement: 'gauche', sujet: { x: 0, y: 0.5 } }] }).clips[0];
  const width = (16 / 9) / (9 / 16);
  for (const k of pan.keys) assert.ok(Math.abs(k.x) <= (width * k.scale - 1) / 2 + 1e-6);
});

test('la musique boucle jusqu’à la fin et baisse sous la voix', () => {
  const r = run({ musique: { media: 'a' }, plans: [{ media: 'v', de: 0, a: 15, son: 1 }] });
  const music = r.clips.filter((c) => c.mediaId === 'a');
  assert.equal(music.reduce((n, c) => n + len(c), 0), 15);
  assert.ok(music[0].duck > 0 && music.at(-1).fadeOut > 0);
});

test('une scène sur mesure est groupée, et deux calques simultanés ont leur piste', () => {
  const r = run({ plans: [{ media: 'p', duree: 5 }], scenes: [{ nom: 'Schéma', debut: 1, duree: 3, calques: [{ svg: '<svg/>', largeur: 0.5 }, { texte: '92°', cles: [{ t: 0, echelle: 0.5 }, { t: 1, echelle: 1 }] }] }] });
  const layers = r.clips.filter((c) => c.modelName === 'Schéma');
  assert.equal(new Set(layers.map((c) => c.linkId)).size, 1);
  assert.equal(new Set(layers.map((c) => c.track)).size, 2);
  assert.ok(Math.abs(layers[0].scale - 0.5) < 1e-9, 'un carré de 50 % de la largeur en 9:16');
});

test('un plan faux est refusé en bloc avec toutes ses erreurs', () => {
  assert.throws(() => run({ style: 'x', plans: [{ media: 'zz' }, { media: 'v', de: 5, a: 4 }], textes: [{ texte: '' }] }), (e) => /style inconnu/.test(e.message) && /zz/.test(e.message) && /bornes/.test(e.message) && /texte 1/.test(e.message));
});

test('pistes sans chevauchement', () => {
  const r = run({ plans: [{ media: 'v', de: 0, a: 12, son: 1 }], textes: [0, 0.5, 1].map((debut) => ({ texte: 'Salut', debut, duree: 2 })), superpositions: [{ media: 'p', debut: 1 }, { media: 'h', debut: 2 }] });
  for (const t of r.tracks) {
    const row = r.clips.filter((c) => c.track === t.id).sort((a, b) => a.start - b.start);
    row.slice(1).forEach((c, i) => assert.ok(c.start >= row[i].start + len(row[i]) - 0.002, t.id));
  }
});

test('transcription : prises répétées, hésitations, mots étirés, corrections', () => {
  const say = (s, t) => s.split(' ').map((x, i) => word(x, t + i * 0.2, t + i * 0.2 + 0.2));
  const p = phrases([...say('Euh bonjour à tous.', 0), ...say('Le café est trop amer.', 2), ...say('Le café est vraiment trop amer.', 5)]);
  assert.match(p[0].notes[0], /hésitation/);
  assert.match(p[1].notes[0], /répétée/);
  assert.equal(p[2].notes, undefined);
  const scores = new Float32Array(100); scores.fill(1, 0, 10);
  assert.ok(tightenWords([word('fin', 0, 2.5)], scores)[0].end < 0.4);
  const c = correctWords([word('une', 0, 1), word('autre', 1, 2), word('chose.', 2, 3)], { 'autre chose': 'eau trop chaude', rien: 'x' });
  assert.deepEqual(c.words.map((w) => w.text), ['une', 'eau', 'trop', 'chaude']);
  assert.equal(c.words.at(-1).end, 3);
  assert.deepEqual(c.missing, ['rien']);
});

test('les styles sont complets, lisibles, et leurs références existent', async () => {
  const [text, kit, trans, effects] = await Promise.all(['src/text.js', 'src/motionKit.js', 'src/transitions.js', 'src/filters.js'].map(read));
  const songs = new Set(musicIndex(JSON.parse(await read('src/freepd.json'))).map((s) => s.title));
  const sources = text + await read('src/textLibrary.js').catch(() => '') + await read('src/textMotion.js').catch(() => '');
  for (const s of STYLES) {
    for (const m of s.motion) assert.ok(kit.includes(`'${m}'`), m);
    for (const m of s.musiques) assert.ok(songs.has(m), m);
    assert.ok(effects.includes(s.filtre[0]), s.filtre[0]);
    assert.ok(contrast(s.couleurs[2], s.couleurs[3]) > 7, s.id);
    const bubble = tint({ bg: true, bgOpacity: 1, bgColor: '#000000', color: '#ffffff', mixWord: 'none' }, s.couleurs);
    assert.ok(contrast(bubble.color, bubble.bgColor) >= 4.5, s.id);
  }
  assert.ok(sources && trans);
  for (const t of TYPES) for (const id of t.styles) assert.ok(STYLES.some((s) => s.id === id), id);
});

test('canal local : clé obligatoire, connecteur utilisable de bout en bout', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ml-'));
  const seen = [];
  const bridge = await openBridge({ dir, app: '', args: [], run: async (tool, args) => { if (tool === 'monter') throw Error('refus'); seen.push([tool, args]); return { texte: 'é'.repeat(3), images: ['QUJD'] }; } });
  t.after(async () => { bridge.close(); await rm(dir, { recursive: true, force: true }); });
  const raw = (line) => new Promise((ok) => { const s = connect(bridge.pipe); let d = ''; s.on('data', (x) => { d += x; }); s.on('close', () => ok(d)); s.on('error', () => {}); s.write(line + '\n'); });
  assert.equal(await raw('{"token":"faux","tool":"etat"}'), '');
  assert.equal(seen.length, 0);

  // archive du connecteur, relue et lancée comme le ferait Claude Desktop
  const zip = await connectorFile({ version: '9.9.9', bridge: join(dir, 'claude-bridge.json'), icon: new URL('../resources/icon-1024.png', import.meta.url) });
  const files = {};
  for (let i = 0; zip.readUInt32LE(i) === 0x04034b50;) {
    const size = zip.readUInt32LE(i + 18), n = zip.readUInt16LE(i + 26), name = zip.toString('utf8', i + 30, i + 30 + n);
    files[name] = inflateRawSync(zip.subarray(i + 30 + n, i + 30 + n + size)); i += 30 + n + size;
  }
  for (const n of ['server.mjs', 'tools.mjs']) await writeFile(join(dir, n), files[n]);
  const { env } = JSON.parse(files['manifest.json']).server.mcp_config;
  const p = spawn(process.execPath, [join(dir, 'server.mjs')], { env: { ...process.env, ...env } });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  const ask = (id, method, params) => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  ask(1, 'initialize', { protocolVersion: '2025-06-18' }); ask(2, 'tools/list'); ask(3, 'tools/call', { name: 'etat', arguments: { a: 1 } }); ask(4, 'tools/call', { name: 'monter', arguments: {} }); ask(5, 'inconnu');
  p.stdin.end();
  await new Promise((ok) => p.on('close', ok));
  const r = Object.fromEntries(out.trim().split('\n').map((l) => JSON.parse(l)).map((m) => [m.id, m]));
  assert.equal(r[1].result.protocolVersion, '2025-06-18');
  assert.equal(r[2].result.tools.length, TOOLS.length);
  assert.deepEqual(r[3].result.content, [{ type: 'text', text: 'ééé' }, { type: 'image', data: 'QUJD', mimeType: 'image/jpeg' }]);
  assert.equal(r[4].result.isError, true);
  assert.equal(r[5].error.code, -32601);
  assert.deepEqual(seen, [['etat', { a: 1 }]]);
});

test('le connecteur est livré avec l’application', async () => {
  assert.match(await read('windows/electron-builder.yml'), /claude\/\*\*/);
  assert.match(await read('windows/build.mjs'), /'windows\/claude'/);
});
