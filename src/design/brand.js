// Kit de marque : palette, polices des titres et des textes, logo. Enregistré sur l'appareil, commun à tous les designs.
const KEY = 'ml.brand';
const EMPTY = { colors: [], titleFont: null, bodyFont: null, logo: null };
export function brand() {
  try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...EMPTY }; }
}
export function saveBrand(b) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...EMPTY, ...b })); }
  catch { throw new Error('Logo trop lourd pour être gardé dans la marque'); }
}
