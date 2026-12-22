import test from 'node:test';
import assert from 'node:assert/strict';
import { rowScroll } from '../src/rowScroll.js';

const make = (ids) => ids.map((id, i) => ({ id, top: 28 + i * 56, height: 56 }));
const layers = Array.from({ length: 10 }, (_, i) => 'V' + (11 - i));
const shown = (rows, id, y, view) => {
  const r = rows.find((x) => x.id === id);
  return r.top - y >= 28 && r.top + r.height - y <= view;
};

test('délier un modèle garde les vidéos et les sons à l’écran', () => {
  const rows = make([...layers, 'V1', 'A1']);
  for (const view of [180, 245, 385]) {
    const y = rowScroll({ rows, main: 'V1', added: null, before: 84, view, ruler: 28 });
    assert.ok(shown(rows, 'V1', y, view) && shown(rows, 'A1', y, view), `hauteur ${view}`);
  }
});

test('beaucoup de pistes audio ne cachent pas la piste vidéo', () => {
  const rows = make([...layers, 'V1', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6']);
  const y = rowScroll({ rows, main: 'V1', added: null, before: null, view: 245, ruler: 28 });
  assert.ok(shown(rows, 'V1', y, 245));
});

test('une piste ajoutée seule est montrée', () => {
  const rows = make([...layers, 'V1', 'A1']);
  const y = rowScroll({ rows, main: 'V1', added: 'V11', before: 84, view: 245, ruler: 28 });
  assert.ok(shown(rows, 'V11', y, 245));
});

test('tout tient dans le panneau : aucun défilement', () => {
  const rows = make(['V2', 'V1', 'A1']);
  assert.equal(rowScroll({ rows, main: 'V1', added: null, before: 28, view: 385, ruler: 28 }), 0);
});
