// La piste visible peut réunir plusieurs calques d'un modèle en un seul bloc.
export function selectedLane(rows, selected, soundOnly, endOf) {
  if (!selected) return [];
  // Les sons intégrés partagent les identifiants des vidéos, mais ont leur propre ligne.
  const key = soundOnly ? 'sounds' : 'clips';
  const row = rows.find(r => r[key]?.some(b => selected.linkId
    ? b.linkId === selected.linkId : b.id === selected.id));
  return row ? row[key].map(b => ({ id: b.id, start: b.start, end: endOf(b) })) : [];
}

export function blockAt(lane, time, current) {
  let match = null;
  for (const b of lane) {
    if (time < b.start || time >= b.end) continue;
    if (b.id === current) return current;
    if (!match || b.start > match.start) match = b;
  }
  // Garder la piste active en traversant un espace vide.
  return match?.id ?? current;
}

export function timeOnBlock(time, start, end) {
  // La borne de fin appartient déjà au plan suivant.
  if (time >= end) return Math.max(start, end - 0.001);
  return Math.max(time, start);
}
