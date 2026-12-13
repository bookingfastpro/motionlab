// Positions initiales immuables pendant le geste. Les seuils ne bougent pas
// avec les vignettes animées, sinon le curseur oscille entre deux insertions.
export function insertionPlan(blocks, id, pointer, proposed, margin) {
  const from = blocks.findIndex(b => b.id === id);
  if (from < 0 || blocks.length < 2) return null;
  const source = blocks[from];
  const duration = source.end - source.start;
  const first = blocks[0], last = blocks.at(-1);
  if (blocks.some((b, i) => i && b.start < blocks[i-1].end - 1e-6)) return null;
  const hits = blocks.some(b => b !== source && b.start < proposed + duration && b.end > proposed);
  if (!hits && pointer !== last.end &&
      !blocks.some(b => b !== source && pointer >= b.start - margin && pointer <= b.end + margin)) return null;

  let to = 0;
  for (const b of blocks) {
    if (b !== source && pointer >= (b.start + b.end) / 2) to++;
  }
  if (pointer <= first.start) to = 0;
  if (pointer >= last.end) to = blocks.length - 1;
  const positions = new Map();
  if (to < from) {
    for (let i = to; i < from; i++) positions.set(blocks[i].id, blocks[i].start + duration);
  } else {
    for (let i = from + 1; i <= to; i++) positions.set(blocks[i].id, blocks[i].start - duration);
  }
  const start = to > from ? blocks[to].end - duration : blocks[to].start;
  positions.set(id, start);
  return { to, start, positions };
}

// Pixels par seconde, avec une accélération progressive près des bords.
export function edgeSpeed(x, width) {
  const band = Math.min(64, width / 5);
  if (band <= 0) return 0;
  const distance = Math.min(x, width - x);
  if (distance >= band) return 0;
  return (x < width / 2 ? -1 : 1) * 780 * (1 - Math.max(0, distance) / band) ** 2;
}
