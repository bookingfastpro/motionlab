import test from 'node:test';
import assert from 'node:assert/strict';
import { createDesign, formatOf, addPage, addLayer, textLayer, shapeLayer } from '../src/design/model.js';
import { TEMPLATES, templatePage } from '../src/design/templates.js';
import { ART } from '../src/design/art.js';
import { videoPlan, entryFor } from '../src/design/toVideo.js';
import { warpCorners, inpaint } from '../src/design/tools.js';
import { qrMatrix, wifiText } from '../src/design/qr.js';
import { nearestAspect } from '../src/design/model.js';

test('Modèles : identifiants uniques, page complète et proportionnelle à chaque format', () => {
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, TEMPLATES.length);
  for (const id of ['ig-post', 'story', 'yt-thumb', 'a4']) {
    const d = createDesign(formatOf(id));
    for (const t of TEMPLATES) {
      const p = templatePage(t, d);
      const expected = t.items.reduce((n, it) => n + (it.t === 'device' ? (ART[it.art].top ? 3 : 2) : 1), 0); // maquette : corps, écran (et dessus)
      assert.equal(p.layers.length, expected, t.id);
      assert.ok(p.layers.every((l) => Number.isFinite(l.x + l.y + l.w + l.h) && l.w > 0 && l.h > 0), `${t.id} ${id}`);
      assert.ok(new Set(p.layers.map((l) => l.id)).size === p.layers.length);
    }
  }
  const square = templatePage(TEMPLATES[0], createDesign(formatOf('ig-post')));
  const story = templatePage(TEMPLATES[0], createDesign(formatOf('story')));
  assert.equal(story.layers[1].size, square.layers[1].size); // même petit côté : même taille de texte
  assert.ok(story.layers[1].y > square.layers[1].y);
});

test('Animer en vidéo : fond puis calques en cascade, pages à la suite, pistes plafonnées', () => {
  const d = createDesign(formatOf('ig-post'));
  for (let i = 0; i < 3; i++) addLayer(d.pages[0], textLayer(d, 'body'));
  addLayer(d.pages[0], shapeLayer(d, 'star'));
  const p2 = addPage(d);
  for (let i = 0; i < 20; i++) addLayer(p2, shapeLayer(d, 'rect'));
  const plan = videoPlan(d, { duration: 4, style: 'cascade', maxTracks: 6 });
  assert.equal(plan.length, 8);
  assert.equal(plan.aspect, '1:1');
  assert.deepEqual(plan.pages[0].items.map((i) => i.start), [0, 0.25, 0.5, 0.75]);
  assert.deepEqual(plan.pages[0].items.map((i) => i.anim.type), ['slideUp', 'slideUp', 'slideUp', 'pop']);
  assert.equal(plan.pages[1].items.length, 5); // 6 pistes au plus, dont le fond
  assert.equal(plan.pages[1].items.at(-1).layers.length, 16); // les derniers calques partagent la dernière piste
  assert.equal(plan.pages[1].start, 4);
  assert.equal(plan.tracks, 6);
  assert.equal(videoPlan(d, { style: 'none' }).pages[0].items[0].anim, null);
  assert.equal(entryFor({ type: 'image' }, 'fade').type, 'fade');
  assert.deepEqual([nearestAspect(1080, 1920), nearestAspect(1280, 720), nearestAspect(2480, 3508), nearestAspect(1000, 1000)], ['9:16', '16:9', '4:5', '1:1']);
});

test('Déformer : réglages neutres sans déformation, perspective qui resserre un côté', () => {
  assert.equal(warpCorners({ h: 0, v: 0, skew: 0 }), null);
  const c = warpCorners({ h: 40 });
  assert.deepEqual(c[0], [0, 0.2]);
  assert.deepEqual(c[3], [0, 0.8]);
  assert.deepEqual(c[1], [1, 0]);
  const s = warpCorners({ skew: 20 });
  assert.ok(s[0][0] > 0 && s[2][0] < 1);
});

test('Gomme magique : la zone effacée prend la couleur de son entourage', () => {
  const W = 20, H = 20, px = new Uint8ClampedArray(W * H * 4), mask = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) { px.set([40, 120, 200, 255], i * 4); }
  for (let y = 8; y < 12; y++) for (let x = 8; x < 12; x++) { px.set([255, 0, 0, 255], (y * W + x) * 4); mask[y * W + x] = 1; }
  const out = inpaint(px, W, H, mask);
  const i = (10 * W + 10) * 4;
  assert.deepEqual([...out.slice(i, i + 4)].map((v) => Math.round(v)), [40, 120, 200, 255]);
  assert.deepEqual([...out.slice(0, 4)], [40, 120, 200, 255]);
});

test('QR code : matrice carrée avec motifs de repérage, Wi-Fi échappé, texte trop long refusé', () => {
  const m = qrMatrix('https://motionlab.app/réservation');
  assert.ok(m.length >= 25 && m.every((r) => r.length === m.length));
  assert.ok(m[0][0] && m[0][6] && m[6][0] && !m[1][1] && m[3][3]); // coin haut gauche : carré de repérage
  assert.equal(wifiText({ ssid: 'Café;Wifi', password: 'a:b' }), 'WIFI:T:WPA;S:Café\\;Wifi;P:a\\:b;;');
  assert.equal(qrMatrix('x'.repeat(4000)), null);
});
