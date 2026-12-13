let serial = 0;

export async function importBankSound(sound, signal, active, bridge, importNative) {
  if (signal.aborted || !active()) return;
  const token = Date.now() + '-' + ++serial;
  const options = { token, id: sound.id };
  if (sound.url) Object.assign(options, { url: sound.url, bytes: sound.bytes });
  const cancel = () => bridge.cancelSound({ token }).catch(() => {});
  signal.addEventListener('abort', cancel, { once: true });
  let file;
  try {
    file = await bridge.importSound(options);
  } finally {
    signal.removeEventListener('abort', cancel);
  }
  if (signal.aborted || !active()) return;
  if (!file?.path || !file.url || !Number.isFinite(file.duration) || file.duration <= 0) {
    throw Object.assign(Error('MP3 invalide'), { code: 'SOUND_INVALID' });
  }
  const [id] = await importNative(async () => [{
    ...file, type: 'audio', name: sound.title + '.mp3', hasAudio: true,
  }]);
  return id;
}

export function soundError(error, signal) {
  if (signal.reason === 'timeout') return 'Délai dépassé. Réessaie dans un instant.';
  switch (error?.code) {
    case 'SOUND_MISSING': return 'Ce bruitage manque dans l’application.';
    case 'SOUND_STORAGE': return 'Enregistrement du son impossible. Vérifie l’espace disponible.';
    case 'SOUND_NETWORK': return 'Téléchargement de la musique impossible. Vérifie ta connexion.';
    case 'SOUND_INVALID': return 'Le fichier audio est incomplet ou illisible.';
    default: return 'Le son n’a pas pu être ajouté au projet.';
  }
}
