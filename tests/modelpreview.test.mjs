import test from 'node:test';
import assert from 'node:assert/strict';
import { modelPose, modelScene } from '../src/modelpreview.js';

const clip = { id: 'a', start: 5, in: 0, out: 2, speed: 0.5,
  x: -.25, frame: { w: .5, h: 1, r: .1, z0: 1, z1: 1.2 }, animIn: { type: 'slideLeft', dur: .5 } };
const pose = t => modelPose(clip, t, 640, 360, 640, 360);

test('Cadre animé : positions, recadrage, entrée et durée du ralenti', () => {
  assert.deepEqual(pose(4.99), []);
  assert.equal(pose(5)[0], 0);
  assert.deepEqual(pose(7).slice(0, 11), [1,160,180,0,1,1,-160,-180,320,360,32]);
  assert.deepEqual(pose(7).slice(11), [-352,-198,704,396]);
  assert.deepEqual(pose(9), []);
});

test('Un calque par vidéo, textes indépendants, repli si un effet exige le canvas', async () => {
  const title = { text: 'Titre' };
  const plan = { visual: [clip, title], start: 5, end: 9, size: [640,360],
    tiles: new Map([['a',{ x: 448, y: 0, side: 448, width: 640, height: 360 }]]) };
  const render = () => modelScene(plan, new AbortController().signal);
  const scene = await render();
  assert.equal(scene.layers.length, 1);
  assert.equal(scene.layers[0].poses.length, 120);
  plan.request = { fps: 60 };
  const fast = await render();
  assert.equal(fast.layers[0].poses.length, 240);
  assert.deepEqual(fast.layers[0].poses[90], scene.layers[0].poses[45]);
  assert.deepEqual(scene.layers[0].crop, [448,0,448]);
  plan.visual = [title, clip];
  assert.equal(await render(), null);
  plan.visual = [{ ...clip, mask: 'circle' }];
  assert.equal(await render(), null);
});
