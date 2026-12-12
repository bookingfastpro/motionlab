import test from 'node:test';
import assert from 'node:assert/strict';
import { transitionFx } from '../src/effects.js';
import { renderTransition } from '../src/transitions.js';

// Comparer les transformations des deux lecteurs au rendu prévu pour l'export.
for (const type of ['fade', 'slideLeft', 'slideRight', 'slideUp', 'slideDown', 'black', 'white']) {
  test('Le raccord direct reste conforme au rendu exporté : ' + type, () => {
    for (const p of [0, 0.1, 0.4, 0.5, 0.75, 1]) {
      const { out, inn, overlay } = transitionFx(type, p);
      const calls = new Map();
      const ctx = {
        globalAlpha: 1,
        save() {}, restore() { this.globalAlpha = 1; }, scale() {},
        translate(x, y) { this.x = x; this.y = y; },
        drawImage(id, x, y) { calls.set(id, [this.x + x, this.y + y, this.globalAlpha]); },
        fillRect() { this.overlay = { color: this.fillStyle, alpha: this.globalAlpha }; },
      };
      renderTransition(type, ctx, 'A', 'B', p, 540, 960, 0);
      for (const [id, f] of [['A', out], ['B', inn]]) {
        if (f.alpha <= 0.001) { assert.ok(!calls.has(id)); continue; }
        const [x, y, alpha] = calls.get(id);
        assert.ok(Math.abs(x - f.dx * 540) < 1e-6);
        assert.ok(Math.abs(y - f.dy * 960) < 1e-6);
        assert.equal(alpha, f.alpha);
      }
      assert.deepEqual(ctx.overlay ?? null, overlay);
    }
  });
}
