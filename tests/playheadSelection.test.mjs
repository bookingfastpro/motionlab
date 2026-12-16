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
const title = clip('title','V3',0,3,'text');
const caption = clip('caption','V3',3,2,'text');
const element = clip('element','V3',5,1,'element');
const audio = clip('audio','A1',0,3,'audio');
const music = clip('music','A1',3,3,'audio');
const fx = clip('fx','A2',0,8,'audio');
const image = clip('image','V1',5,.25,'image');
const cover = {...clip('cover','V2',6,1), frame: {}, linkId:'m'};
const base = {...clip('base','V1',5.5,2), linkId:'m'};
const rows = blockRows({
  tracks: ['V3','V2','V1','A1','A2'].map(id => ({id,kind:id.startsWith('A')?'audio':'video'})),
  clips: [top,b,a,title,caption,element,audio,music,fx,image,cover,base],
});
rows.find(r => r.track.id === 'V1').sounds = [a,b];
const lane = (selected,soundOnly=false) => selectedLane(rows, selected, soundOnly, clipEnd);

test('Sans sélection le curseur reste libre', () => {
  assert.equal(blockAt(lane(null),3,null),null);
});
test('Musique et bruitages restent sur la ligne choisie', () => {
  assert.equal(blockAt(lane(audio),3,'audio'),'music');
  assert.equal(blockAt(lane(music),2,'music'),'audio');
  assert.equal(blockAt(lane(fx),3,'fx'),'fx');
});
test('Le suivi traverse titres, sous-titres et éléments sur la même ligne', () => {
  assert.equal(blockAt(lane(title),3,'title'),'caption');
  assert.equal(blockAt(lane(caption),5,'caption'),'element');
  assert.equal(blockAt(lane(element),1,'element'),'title');
});
test('Le son intégré suit les ondes, sans basculer sur une image ou un modèle', () => {
  assert.equal(blockAt(lane(a,true),3,'a'),'b');
  assert.equal(blockAt(lane(b,true),5.1,'b'),'b');
  assert.equal(blockAt(lane(b,true),6,'b'),'b');
  assert.equal(blockAt(lane(b),5.1,'b'),'image');
});
test('Le suivi reste sur la piste visible, dans les deux sens et aux raccords', () => {
  assert.equal(blockAt(lane(a),3,'a'),'b');
  assert.equal(blockAt(lane(b),2.999,'b'),'a');
  assert.equal(blockAt(lane(top),3,'top'),'top');
  assert.equal(blockAt(lane(b),5.4,'b'),'b');
  assert.equal(blockAt(lane(b),5.5,'b'),'cover');
  assert.equal(blockAt(lane(cover),4,'cover'),'b');
});
test('Le clic revient juste avant la coupe ou au début et garde une position intérieure', () => {
  assert.equal(timeOnBlock(5,0,3),2.999);
  assert.equal(timeOnBlock(3,0,3),2.999);
  assert.equal(timeOnBlock(1,3,5),3);
  assert.equal(timeOnBlock(3.57,3,5),3.57);
});
