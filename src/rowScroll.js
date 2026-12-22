// Défilement vertical des pistes quand des lignes apparaissent ou disparaissent.
// rows : { id, top, height } de haut en bas ; before : ancienne position de la piste principale à l'écran.
export function rowScroll({ rows, main, added, before, view, ruler }) {
  const max = Math.max(0, rows.at(-1).top + rows.at(-1).height - view);
  const clamp = (y) => Math.max(0, Math.min(max, y));
  // Au plus près : `last` entièrement visible en bas, sans jamais cacher `first` sous la règle.
  const reveal = (y, first, last) => Math.min(first.top - ruler, Math.max(last.top + last.height - view, y));
  const i = rows.findIndex((r) => r.id === main);
  const kept = before == null ? max : rows[i].top - before;
  if (added) {
    const row = rows.find((r) => r.id === added);
    return clamp(reveal(kept, row, row)); // une seule piste ajoutée : c'est elle qu'on veut voir
  }
  return clamp(reveal(kept, rows[i], rows[i + 1] || rows[i]));
}
