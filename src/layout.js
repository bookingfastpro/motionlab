// Panneaux redimensionnables : poignées entre Médias / aperçu / Réglages et au-dessus de la timeline.
const KEY = 'ml.layout';
const root = document.body;
const $ = (s) => document.querySelector(s);
let sizes = {};
try { sizes = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { sizes = {}; }

const MIN_VIEWER = 320; // l'aperçu garde toujours au moins cette largeur
const LIMITS = {
  drawer: [220, 560],
  insp: [260, 560],
  tl: [150, 0.72], // hauteur max = 72 % de la fenêtre
};

let onChange = () => {};
export const onLayoutChange = (fn) => { onChange = fn; };

function apply() {
  root.style.setProperty('--drawer-w', sizes.drawer ? `${sizes.drawer}px` : '');
  root.style.setProperty('--insp-w', sizes.insp ? `${sizes.insp}px` : '');
  root.style.setProperty('--tl-h', sizes.tl ? `${sizes.tl}px` : '');
  if (!sizes.drawer) root.style.removeProperty('--drawer-w');
  if (!sizes.insp) root.style.removeProperty('--insp-w');
  if (!sizes.tl) root.style.removeProperty('--tl-h');
}
const save = () => localStorage.setItem(KEY, JSON.stringify(sizes));

const gutters = {
  drawer: Object.assign(document.createElement('div'), { className: 'gutter v', title: 'Glisse pour redimensionner (double-clic : taille d\'origine)' }),
  insp: Object.assign(document.createElement('div'), { className: 'gutter v', title: 'Glisse pour redimensionner (double-clic : taille d\'origine)' }),
  tl: Object.assign(document.createElement('div'), { className: 'gutter h', title: 'Glisse pour redimensionner (double-clic : taille d\'origine)' }),
};
Object.values(gutters).forEach((g) => root.appendChild(g));

/** Place les poignées dans les espaces entre les panneaux. */
export function placeGutters() {
  const drawer = $('#drawer').getBoundingClientRect();
  const viewer = $('.viewer').getBoundingClientRect();
  const insp = $('#inspector').getBoundingClientRect();
  const tl = $('.timeline').getBoundingClientRect();
  const ws = $('.workspace').getBoundingClientRect();
  const set = (g, x, y, w, h, show) => Object.assign(g.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, display: show ? '' : 'none' });
  const drawerOpen = !root.classList.contains('drawer-closed') && drawer.width > 10;
  set(gutters.drawer, drawer.right, ws.top, Math.max(8, viewer.left - drawer.right), ws.height, drawerOpen);
  set(gutters.insp, viewer.right, ws.top, Math.max(8, insp.left - viewer.right), ws.height, insp.width > 10);
  set(gutters.tl, tl.left, ws.bottom, tl.width, Math.max(8, tl.top - ws.bottom), true);
}

function drag(which, e) {
  e.preventDefault();
  const g = gutters[which];
  g.setPointerCapture(e.pointerId);
  g.classList.add('dragging');
  root.classList.add('resizing', which === 'tl' ? 'h-resize' : 'v-resize');
  const drawer = $('#drawer').getBoundingClientRect();
  const insp = $('#inspector').getBoundingClientRect();
  const tl = $('.timeline').getBoundingClientRect();
  const viewer = $('.viewer').getBoundingClientRect();
  const start = { x: e.clientX, y: e.clientY, drawer: drawer.width, insp: insp.width, tl: tl.height, viewer: viewer.width };
  let raf = 0;
  g.onpointermove = (ev) => {
    const dx = ev.clientX - start.x, dy = ev.clientY - start.y;
    if (which === 'drawer') {
      const max = Math.min(LIMITS.drawer[1], start.drawer + start.viewer - MIN_VIEWER);
      sizes.drawer = Math.round(Math.max(LIMITS.drawer[0], Math.min(max, start.drawer + dx)));
    } else if (which === 'insp') {
      const max = Math.min(LIMITS.insp[1], start.insp + start.viewer - MIN_VIEWER);
      sizes.insp = Math.round(Math.max(LIMITS.insp[0], Math.min(max, start.insp - dx)));
    } else {
      const max = window.innerHeight * LIMITS.tl[1];
      sizes.tl = Math.round(Math.max(LIMITS.tl[0], Math.min(max, start.tl - dy)));
    }
    apply();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => { placeGutters(); onChange(which); });
  };
  g.onpointerup = () => {
    g.onpointermove = null;
    g.onpointerup = null;
    g.classList.remove('dragging');
    root.classList.remove('resizing', 'h-resize', 'v-resize');
    save();
    placeGutters();
    onChange(which);
  };
}

for (const [which, g] of Object.entries(gutters)) {
  g.addEventListener('pointerdown', (e) => drag(which, e));
  g.addEventListener('dblclick', () => { delete sizes[which]; apply(); save(); requestAnimationFrame(() => { placeGutters(); onChange(which); }); });
}

apply();
window.addEventListener('resize', () => requestAnimationFrame(placeGutters));
// les panneaux changent aussi quand on replie le panneau de gauche
new MutationObserver(() => requestAnimationFrame(placeGutters)).observe(root, { attributes: true, attributeFilter: ['class'] });
requestAnimationFrame(placeGutters);
