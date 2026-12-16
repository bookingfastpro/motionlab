import test from 'node:test';
import assert from 'node:assert/strict';
import { blockAt, selectedLane, timeOnBlock } from '../src/playheadSelection.js';
import { blockRows } from '../src/cut.js';
import { clipEnd } from '../src/state.js';

const clip = (id, track, start, duration, type = 'video') =>
  ({ id, track, start, in: 1, out: duration + 1, speed: 1, type });
const a = clip('a', 'V1', 0, 6);
a.speed = 2;
const b = clip('b','V1',3,2);
const top = clip('top','V2',0,8);
const title = clip('title','V1',0,8,'text');
const audio = clip('audio','A1',0,8,'audio');
const cover = {...clip('cover','V2',6,1), frame: {}, linkId:'m'};
const base = {...clip('base','V1',5.5,2), linkId:'m'};
const rows = blockRows({
  tracks: ['V2','V1','A1'].map(id => ({id,kind:id==='A1'?'audio':'video'})),
  clips: [top,b,a,title,audio,cover,base],
});
const lane = selected => selectedLane(rows, selected, c=>c.type, clipEnd);

test('Sans sélection, ou sur un titre ou un son, aucun suivi vidéo', () => {
  for (const selected of [null,title,audio]) assert.deepEqual(lane(selected),[]);
});
test('Le suivi reste sur la piste visible, dans les deux sens et aux raccords', () => {
  assert.equal(blockAt(lane(a),3,'a'),'b');
  assert.equal(blockAt(lane(b),2.999,'b'),'a');
  assert.equal(blockAt(lane(top),3,'top'),'top');
  assert.equal(blockAt(lane(b),5.2,'b'),'b');
  assert.equal(blockAt(lane(b),5.5,'b'),'cover');
  assert.equal(blockAt(lane(cover),4,'cover'),'b');
});
test('Le clic revient juste avant la coupe ou au début et garde une position intérieure', () => {
  assert.equal(timeOnBlock(5,0,3),2.999);
  assert.equal(timeOnBlock(3,0,3),2.999);
  assert.equal(timeOnBlock(1,3,5),3);
  assert.equal(timeOnBlock(3.57,3,5),3.57);
});
