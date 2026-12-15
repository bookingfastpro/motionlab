// Même analyse d'exposition et de balance des blancs sur le web et sur mobile.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function autoLook(frames) {
  const hist = new Uint32Array(256);
  let n = 0, ssat = 0, sl = 0;
  const px = []; // [saturation, r, g, b] des pixels ni trop sombres ni brûlés
  for (const d of frames) {
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], gg = d[i + 1], b = d[i + 2];
      const l = Math.round(0.299 * r + 0.587 * gg + 0.114 * b);
      hist[l]++; sl += l; n++;
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
      const sat = mx ? (mx - mn) / mx : 0;
      ssat += sat;
      if (l > 45 && mx < 245) px.push([sat, r, gg, b]);
    }
  }
  const pct = (p) => { let acc = 0; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * p) return i; } return 255; };
  const lo = pct(0.01), hi = pct(0.99), mean = sl / n, sat = ssat / n;
  // niveaux : on étale doucement l'histogramme [lo, hi] vers [16, 235] (contraste qui pivote autour du gris moyen)
  const span = Math.max(20, hi - lo);
  const k = clamp((219 * lo / span + 112) / 128, 0.88, 1.35);
  const bm = clamp(219 / (k * span), 0.85, 1.6);
  // balance des blancs : on regarde seulement les pixels les moins colorés (blancs, gris, nuages),
  // supposés neutres. Un paysage plein de ciel ou d'eau n'est donc pas pris pour une « dominante bleue ».
  let wb = null;
  if (px.length > 200) {
    px.sort((p1, p2) => p1[0] - p2[0]);
    const take = px.slice(0, Math.max(50, Math.floor(px.length * 0.06)));
    let nr = 0, ng = 0, nb = 0;
    for (const [, r, gg, b] of take) { nr += r; ng += gg; nb += b; }
    nr /= take.length; ng /= take.length; nb /= take.length;
    const na = (nr + ng + nb) / 3;
    // on ne corrige que si ces pixels « neutres » ont vraiment une teinte, et jamais plus de ±15 %
    const g3 = [na / nr, na / ng, na / nb].map((x) => clamp(1 + (x - 1) * 0.7, 0.85, 1.15));
    if (Math.max(...g3.map((x) => Math.abs(x - 1))) > 0.025) wb = g3.map((x) => +x.toFixed(3));
  }
  const auto = {
    on: true,
    amount: 100,
    brightness: Math.round((bm - 1) * 100),
    contrast: Math.round((k - 1) * 100),
    saturation: sat < 0.15 ? 18 : sat < 0.25 ? 8 : 0,
    wb,
  };
  return { auto, mean };
}
