// Kit de marque : palette, polices des titres et des textes, logo. Enregistré sur l'appareil, commun à tous les designs.
// Web : localStorage. iPhone : un fichier, branché avec setBrandStore().
const KEY = 'ml.brand';
const EMPTY = { colors: [], titleFont: null, bodyFont: null, logo: null };
let store = {
  get: () => globalThis.localStorage?.getItem(KEY),
  set: (v) => globalThis.localStorage?.setItem(KEY, v),
};
export function setBrandStore(s) { store = s; }
export function brand() {
  try { return { ...EMPTY, ...JSON.parse(store.get() || '{}') }; } catch { return { ...EMPTY }; }
}
export function saveBrand(b) {
  try { store.set(JSON.stringify({ ...EMPTY, ...b })); }
  catch { throw new Error('Logo trop lourd pour être gardé dans la marque'); }
}
