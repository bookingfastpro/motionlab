import test from 'node:test';
import assert from 'node:assert/strict';
import { insertionPlan, edgeSpeed } from '../src/reorder.js';
import { state, clipGroup, clipEnd, checkpoint, resetHistory, undo } from '../src/state.js';

const row = [{ id:'a', start:0, end:3 }, { id:'b', start:3, end:8 }, { id:'c', start:8, end:10 }];

test('Le dernier rush crée sa place entre deux plans ou en tête', () => {
  const middle = insertionPlan(row, 'c', 3, 2, .2);
  assert.deepEqual([...middle.positions], [['b',5], ['c',3]]);
  const first = insertionPlan(row, 'c', -1, 0, .2);
  assert.deepEqual([...first.positions], [['a',2], ['b',5], ['c',0]]);
  assert.deepEqual(row.map(b => b.start), [0,3,8]);
});

test('Vers la droite le trou se referme, sans allonger la piste', () => {
  const middle = insertionPlan(row, 'a', 8, 7, .2);
  assert.deepEqual([...middle.positions], [['b',0], ['a',5]]);
  const last = insertionPlan(row, 'a', 10, 12, .2);
  assert.deepEqual([...last.positions], [['b',0], ['c',5], ['a',7]]);
});

test('Une piste superposée, une zone libre et un bloc isolé gardent le placement libre', () => {
  assert.equal(insertionPlan([...row, { id:'d', start:9, end:12 }], 'a', 9, 8, .2), null);
  assert.equal(insertionPlan(row, 'c', 14, 13, .2), null);
  assert.equal(insertionPlan(row.slice(0,1), 'a', 2, 1, .2), null);
});

test('Les deux bords accélèrent progressivement et la zone centrale reste immobile', () => {
  for (const w of [300, 1200]) {
    assert.equal(edgeSpeed(w/2,w),0);
    assert.ok(edgeSpeed(0,w) < edgeSpeed(32,w) && edgeSpeed(32,w) < 0);
    assert.equal(edgeSpeed(w-10,w),-edgeSpeed(10,w));
    assert.equal(edgeSpeed(w+100,w),edgeSpeed(w,w));
  }
});

test('Déplacer un modèle lié garde les offsets internes et la musique, puis une annulation restaure tout', () => {
  resetHistory();
  const part = (id,start,out,track,linkId) => ({ id,start,in:0,out,speed:1,track,linkId });
  state.clips = [part('a',0,3,'V1'),part('b',3,5,'V1'),part('c',8,2,'V1','link'),
    part('top',8.5,1,'V2','link'),part('song',0,30,'A1')];
  const groups = state.clips.slice(0,3).map(c => ({ id:c.id,...clipGroup(c) }));
  const plan = insertionPlan(groups,'c',3,2,.2);
  checkpoint();
  for (const g of groups) if (plan.positions.has(g.id)) g.moveTo(plan.positions.get(g.id));
  assert.deepEqual(state.clips.map(c => c.start),[0,5,3,3.5,0]);
  assert.equal(clipEnd(state.clips[1]),10);
  undo();
  assert.deepEqual(state.clips.map(c => c.start),[0,3,8,8.5,0]);
});
