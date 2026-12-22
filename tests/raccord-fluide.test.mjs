import test from 'node:test';
import assert from 'node:assert/strict';
import { mixAt } from '../src/exportFrames.js';
import { incomingTime } from '../src/frameTiming.js';

// Le plan entrant avance à demi-vitesse autour du raccord : chaque image
// exportée doit pourtant être différente de la précédente.
test('Le raccord fournit une image différente à chaque image exportée', () => {
  for (const source of [30, 60]) for (const fps of [30, 60]) {
    const seen = new Set();
    for (let i=0; i<fps*2; i++) {
      const t = incomingTime(1+i/fps,2,1)-1;
      const n = Math.floor(t*source+1e-6);
      seen.add((n+mixAt(t,n/source,(n+1)/source)).toFixed(4));
    }
    assert.equal(seen.size,fps*2,`rush ${source} i/s, export ${fps} i/s`);
  }
});

test('Pas de fondu sur une image exacte ni pendant une longue image fixe', () => {
  assert.equal(mixAt(1,1,1+1/60),0);
  assert.equal(mixAt(1+1/120,1,1+1/60).toFixed(3),'0.500');
  assert.equal(mixAt(1.5,1,2),0);
  assert.equal(mixAt(1,1,1),0);
});
