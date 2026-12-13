// Une extraction à la fois, au plus une position en attente par calque.
// Les demandes d'un lecteur retiré ne doivent jamais repeindre un autre rush.
export function scrubQueue(read, redraw, fallback) {
  const pending = new Map();
  let running = false;
  async function pump() {
    if (running) return;
    running = true;
    try {
      while (pending.size) {
        const [entry, time] = pending.entries().next().value;
        pending.delete(entry);
        try {
          const image = await read(entry.file, time);
          if (entry.disposed) continue;
          entry.el = image;
          entry.frameTime = time;
          redraw();
        } catch {
          if (!entry.disposed && !pending.has(entry)) fallback(entry);
        }
      }
    } finally { running = false; }
  }
  return {
    seek(entry, time) {
      if (entry.disposed || entry.target === time) return;
      entry.target = time;
      pending.set(entry, time);
      pump();
    },
    remove(entry) {
      pending.delete(entry);
      entry.disposed = true;
    },
  };
}
