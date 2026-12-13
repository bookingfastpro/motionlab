export async function encoderDeadline(task, signal, ms) {
  let timer, abort;
  const deadline = new Promise((_, reject) => {
    abort = () => reject(signal.reason);
    if (signal.aborted) return abort();
    timer = setTimeout(() => reject(new Error('Encodeur vidéo sans réponse. Réessaie avec une cadence ou une résolution inférieure.')), ms);
    signal.addEventListener('abort', abort, { once: true });
  });
  try { return await Promise.race([task, deadline]); }
  finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}

// Pas de boucle de scrutation quand la file de l'encodeur est pleine.
export async function waitForCapacity(encoder, signal, timeout = 15000) {
  if (encoder.encodeQueueSize <= 4) return;
  let check;
  try {
    const ready = new Promise(resolve => {
      check = () => { if (encoder.encodeQueueSize <= 4 || encoder.state === 'closed') resolve(); };
      encoder.addEventListener('dequeue', check);
      check();
    });
    await encoderDeadline(ready, signal, timeout);
  } finally {
    encoder.removeEventListener('dequeue', check);
  }
}
