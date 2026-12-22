import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FORMATS, formatOf, createDesign, textLayer, shapeLayer, imageLayer, addLayer, bounds, hitLayer, snapMove, snapAngle,
  reorder, align, distribute, group, ungroup, duplicateLayers, resizeDesign, History, addPage, duplicatePage, movePage,
  removePage, documentColors, replaceColor, customFormat, sizeLabel, layersInRect, usedMedia, resizeLayer,
} from '../src/design/model.js';
import { shapePath, maskPath, svgPath } from '../src/design/shapes.js';
import { SHAPES } from '../src/design/model.js';

const box = (l) => [l.x, l.y, l.w, l.h].map((v) => Math.round(v));

test('Formats : publication carrée, A4 à 300 dpi et taille personnalisée', () => {
  assert.equal(formatOf('ig-post').w, 1080);
  const a4 = createDesign(formatOf('a4'));
  assert.deepEqual([a4.w, a4.h, a4.unit], [2480, 3508, 'mm']);
  assert.equal(sizeLabel(a4), '210 × 297 mm');
  assert.deepEqual([customFormat(10, 15, 'cm').w, customFormat(800, 600).h], [1181, 600]);
  assert.throws(() => customFormat(5, 5));
  assert.ok(FORMATS.every((f) => f.w > 0 && f.h > 0 && f.name));
});

test('Calques : texte centré, forme, photo au bon ratio, clic sur le plus haut', () => {
  const d = createDesign(formatOf('ig-post'));
  const p = d.pages[0];
  const t = addLayer(p, textLayer(d, 'title'));
  assert.ok(Math.abs(t.x + t.w / 2 - 540) < 1 && t.size > 80);
  const s = addLayer(p, shapeLayer(d, 'ellipse'));
  const img = addLayer(p, imageLayer(d, { id: 'm1', w: 2000, h: 1000 }));
  assert.equal(Math.round(img.w / img.h), 2);
  assert.equal(hitLayer(p, 540, 540).id, img.id);
  img.hidden = true;
  assert.equal(hitLayer(p, 540, 540).id, s.id);
  assert.equal(hitLayer(p, 2, 2), null);
});

test('Rotation : boîte englobante et clic dans le repère tourné', () => {
  const d = createDesign(formatOf('ig-post'));
  const l = addLayer(d.pages[0], shapeLayer(d, 'rect', { x: 100, y: 100, w: 200, h: 100, rot: 90 }));
  assert.deepEqual(box(bounds(l)), [150, 50, 100, 200]);
  assert.equal(hitLayer(d.pages[0], 200, 60)?.id, l.id);
  assert.equal(hitLayer(d.pages[0], 110, 150), null);
});

test('Aimantation au centre de la page et aux bords d’un autre calque, angle tous les 15°', () => {
  const d = createDesign(formatOf('ig-post'));
  const other = addLayer(d.pages[0], shapeLayer(d, 'rect', { x: 100, y: 700, w: 200, h: 100 }));
  const s = snapMove({ x: 437, y: 200, w: 200, h: 100 }, d.pages[0], d, []);
  assert.equal(s.dx, 3); // centre du calque sur le centre de la page (540)
  assert.ok(s.guides.some((g) => g.axis === 'x' && g.pos === 540));
  const e = snapMove({ x: 303, y: 646, w: 50, h: 50 }, d.pages[0], d, []);
  assert.deepEqual([e.dx, e.dy], [-3, 4]); // bord droit et haut de l'autre calque
  assert.equal(snapMove({ x: 0, y: 0, w: 10, h: 10 }, d.pages[0], d, [other.id], 0).guides.length, 2);
  assert.deepEqual([snapAngle(88), snapAngle(46), snapAngle(31), snapAngle(-2), snapAngle(37)], [90, 45, 30, 0, 37]);
});

test('Ordre, alignement, répartition, groupe et dégroupe', () => {
  const d = createDesign(formatOf('ig-post'));
  const p = d.pages[0];
  const [a, b, c] = [0, 1, 2].map((i) => addLayer(p, shapeLayer(d, 'rect', { x: 100 + i * 50, y: 100, w: 100, h: 100 })));
  reorder(p, [a.id], 'front');
  assert.deepEqual(p.layers.map((l) => l.id), [b.id, c.id, a.id]);
  reorder(p, [a.id], 'backward');
  assert.deepEqual(p.layers.map((l) => l.id), [b.id, a.id, c.id]);
  reorder(p, [c.id], 'back');
  assert.equal(p.layers[0].id, c.id);
  align(p, [a.id], 'right', d);
  assert.equal(a.x + a.w, 1080);
  align(p, [b.id, c.id], 'top', d);
  c.x = 900;
  distribute(p, [a.id, b.id, c.id], 'x');
  const xs = [b, c, a].map((l) => l.x).sort((m, n) => m - n);
  assert.equal(xs[1] - xs[0], xs[2] - xs[1]);
  const g = group(p, [a.id, b.id]);
  assert.equal(p.layers.length, 2);
  assert.equal(g.children.length, 2);
  resizeLayer(g, g.w * 2, g.h * 2);
  const kids = ungroup(p, g.id);
  assert.equal(kids[0].w, 200);
  assert.equal(p.layers.length, 3);
});

test('Dupliquer décale la copie, verrouiller protège de la suppression du groupe', () => {
  const d = createDesign(formatOf('ig-post'));
  const p = d.pages[0];
  const a = addLayer(p, textLayer(d, 'body'));
  const [copy] = duplicateLayers(p, [a.id]);
  assert.notEqual(copy.id, a.id);
  assert.equal(copy.x, a.x + 24);
  assert.equal(p.layers[1].id, copy.id);
  copy.locked = true;
  assert.equal(group(p, [a.id, copy.id]), null);
  assert.equal(layersInRect(p, { x: 0, y: 0, w: 1080, h: 1080 }).length, 1);
});

test('Redimensionner : la composition suit le nouveau format', () => {
  const d = createDesign(formatOf('ig-post'));
  const p = d.pages[0];
  addLayer(p, shapeLayer(d, 'rect', { x: 0, y: 0, w: 1080, h: 1080 }));
  const t = addLayer(p, textLayer(d, 'title'));
  const story = resizeDesign(d, formatOf('story'));
  const [bg, title] = story.pages[0].layers;
  assert.deepEqual(box(bg), [0, 0, 1080, 1920]);
  assert.ok(Math.abs(title.y + title.h / 2 - 960) < 1);
  assert.equal(Math.round(title.size), Math.round(t.size));
  assert.equal(d.w, 1080); // l'original reste intact
  const wide = resizeDesign(d, formatOf('yt-thumb'));
  assert.ok(wide.pages[0].layers[1].size < t.size);
});

test('Pages, historique, couleurs du document et médias utilisés', () => {
  const d = createDesign(formatOf('ig-post'));
  const h = new History();
  h.push(d);
  addLayer(d.pages[0], textLayer(d, 'title', { color: '#112233' }));
  const second = addPage(d);
  addLayer(second, imageLayer(d, { id: 'photo', w: 10, h: 10 }));
  duplicatePage(d, 1);
  assert.equal(d.pages.length, 3);
  assert.notEqual(d.pages[2].layers[0].id, d.pages[1].layers[0].id);
  movePage(d, 2, 0);
  removePage(d, 0);
  assert.equal(d.pages.length, 2);
  assert.deepEqual(documentColors(d).sort(), ['#112233', '#ffffff']);
  replaceColor(d, '#112233', '#ff0000');
  assert.equal(d.pages[0].layers[0].color, '#ff0000');
  assert.deepEqual([...usedMedia(d)], ['photo']);
  const back = h.undo(d);
  assert.equal(back.pages.length, 1);
  assert.equal(h.redo(back).pages.length, 2);
});

test('Formes : chaque forme a un tracé fermé dans sa boîte, export SVG lisible', () => {
  for (const name of Object.keys(SHAPES)) {
    const cmds = shapePath(name, 200, 100, 0.2);
    assert.ok(cmds.length >= 2, name);
    // on suit la courbe elle-même : ses points de contrôle ont le droit de sortir de la boîte
    let from = [0, 0];
    for (const c of cmds) {
      const p = [from];
      for (let i = 1; i < c.length; i += 2) p.push([c[i], c[i + 1]]);
      if (p.length < 2) continue;
      for (let s = c[0] === 'M' ? 10 : 0; s <= 10; s++) {
        let q = p; const t = s / 10;
        while (q.length > 1) q = q.slice(1).map((b, i) => [q[i][0] + (b[0] - q[i][0]) * t, q[i][1] + (b[1] - q[i][1]) * t]);
        const [x, y] = q[0];
        assert.ok(x >= -3 && x <= 203 && y >= -3 && y <= 103, `${name} ${c} → ${x.toFixed(1)}, ${y.toFixed(1)}`);
      }
      from = p.at(-1);
    }
  }
  assert.equal(maskPath('none', 10, 10), null);
  assert.match(svgPath(shapePath('rect', 10, 10)), /^M0 0 L10 0 L10 10 L0 10 Z$/);
});
