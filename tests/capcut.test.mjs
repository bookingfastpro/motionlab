import test from 'node:test';
import assert from 'node:assert/strict';
import { state, clipEnd, undo, redo } from '../src/state.js';
import { applySpeedCurve, removeSpeedCurve, speedCurveOf, SPEED_CURVES, insertFreeze, toggleMarker, nextMarker, parseCaptions } from '../src/capcut.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≈ ${b}`);
function setup() {
  state.media = [{ id: 'mv', type: 'video', name: 'plan.mp4', duration: 20, width: 1920, height: 1080 }, { id: 'mi', type: 'image', name: 'photo.jpg' }];
  state.tracks = [{ id: 'V1', kind: 'video' }, { id: 'A1', kind: 'audio' }];
  state.markers = [];
  state.clips = [
    { id: 'a', mediaId: 'mv', track: 'V1', start: 0, in: 2, out: 8, speed: 1, volume: 1, scale: 1.2, x: 0.1, y: 0, opacity: 1, animIn: { type: 'fade', dur: 0.5 }, animOut: { type: 'zoom', dur: 0.5 } },
    { id: 'b', mediaId: 'mi', track: 'V1', start: 6, in: 0, out: 4, speed: 1, volume: 0, scale: 1, x: 0, y: 0, opacity: 1 },
    { id: 'm', mediaId: 'mv', track: 'A1', start: 0, in: 0, out: 10, speed: 1, volume: 1, audioOnly: true, scale: 1, x: 0, y: 0, opacity: 1 },
  ];
}

test('Courbes de vitesse : morceaux contigus, toute la source, suite décalée, puis retour à l’original', () => {
  for (const id of Object.keys(SPEED_CURVES)) {
    setup();
    const parts = applySpeedCurve(state.clips[0], id);
    assert.ok(parts.length >= (id === 'jump' ? 2 : 8), id);
    if (id === 'jump') assert.equal(parts.length, 2);
    near(parts[0].in, 2); near(parts.at(-1).out, 8);
    for (let i = 1; i < parts.length; i++) { near(parts[i].start, clipEnd(parts[i - 1]), 1e-9); near(parts[i].in, parts[i - 1].out, 1e-9); }
    assert.ok(parts.every((p) => p.speed >= 0.25 && p.speed <= 4 && p.scale === 1.2));
    assert.deepEqual(parts[0].animIn, { type: 'fade', dur: 0.5 }); assert.equal(parts[1].animIn, null); assert.deepEqual(parts.at(-1).animOut, { type: 'zoom', dur: 0.5 });
    const end = clipEnd(parts.at(-1));
    near(state.clips.find((c) => c.id === 'b').start, end, 1e-9); // la photo suit
    assert.equal(state.clips.find((c) => c.id === 'm').start, 0); // la musique ne bouge pas
    assert.equal(speedCurveOf(parts.at(-1)), id);
    // changer de courbe depuis n'importe quel morceau, puis la retirer
    applySpeedCurve(parts.at(-1), "hero");
    const orig = removeSpeedCurve(state.clips.find((c) => c.curve));
    assert.equal(state.clips.filter((c) => c.track === 'V1').length, 2);
    assert.equal(orig.id, 'a'); near(orig.in, 2); near(orig.out, 8); assert.equal(orig.speed, 1); assert.equal(orig.curve, undefined);
    near(state.clips.find((c) => c.id === 'b').start, 6, 1e-9);
  }
  // une seule étape d'annulation
  setup();
  applySpeedCurve(state.clips[0], 'montage');
  undo();
  assert.equal(state.clips.length, 3); assert.equal(state.clips[0].speed, 1);
  redo();
  assert.ok(state.clips.some((c) => c.curve));
});

test('Image figée : coupe au curseur, photo de 3 s au même cadrage, suite décalée', () => {
  setup();
  const still = { id: 'f', type: 'image', name: 'figée.png', width: 1920, height: 1080 };
  const c = state.clips[0];
  const f = insertFreeze(c, 2.5, still, 3);
  const v1 = state.clips.filter((x) => x.track === 'V1').sort((a, b) => a.start - b.start);
  assert.deepEqual(v1.map((x) => [x.mediaId, x.start, +clipEnd(x).toFixed(3)]), [['mv', 0, 2.5], ['mi', 2.5, 5.5], ['mv', 5.5, 9], ['mi', 9, 13]].map(([m, a, b], i) => [i === 1 ? 'f' : m, a, b]));
  assert.equal(f.scale, 1.2); assert.equal(f.x, 0.1); assert.equal(f.volume, 0);
  assert.equal(c.out, 4.5); // 2 + 2,5 s
  assert.ok(state.media.includes(still));
  assert.equal(state.clips.find((x) => x.id === 'm').start, 0);
});

test('Marqueurs : poser, retirer, naviguer, annuler', () => {
  setup();
  assert.equal(toggleMarker(4), true); assert.equal(toggleMarker(1), true); assert.equal(toggleMarker(9), true);
  assert.deepEqual(state.markers.map((m) => m.t), [1, 4, 9]);
  assert.equal(nextMarker(1, 1).t, 4); assert.equal(nextMarker(4, -1).t, 1); assert.equal(nextMarker(9, 1), null);
  assert.equal(toggleMarker(4.02), false);
  assert.deepEqual(state.markers.map((m) => m.t), [1, 9]);
  undo();
  assert.deepEqual(state.markers.map((m) => m.t), [1, 4, 9]);
});

test('Sous-titres SRT et WebVTT', () => {
  const [a, b] = parseCaptions('WEBVTT\n\n00:01.200 --> 00:02.200\nBonjour <b>tout</b> le monde\n\n2\n00:00:03,000 --> 00:00:04,000\nFin');
  assert.equal(a.start, 1.2); assert.equal(a.words.length, 4); assert.equal(a.words[1].text, 'tout');
  assert.equal(b.start, 3); assert.equal(b.end, 4);
  assert.throws(() => parseCaptions('rien'));
});
