// Pont vers les fonctions natives d'iOS (app Capacitor). Dans un navigateur, tout retombe sur le comportement web.
import { Capacitor, registerPlugin } from '@capacitor/core';

export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform(); // 'ios', 'android' ou 'web'
/** iPhone / iPad, dans l'app comme dans Safari (les iPad récents se présentent comme un Mac tactile). */
export const isIOS = platform === 'ios' || /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Les plugins ne sont chargés que dans l'app : la version web reste légère.
const lazy = (load) => { let p; return () => (p ||= load()); };
const haptics = lazy(() => import('@capacitor/haptics'));
const fs = lazy(() => import('@capacitor/filesystem'));
const share = lazy(() => import('@capacitor/share'));
const media = lazy(() => import('@capacitor-community/media'));
const awake = lazy(() => import('@capacitor-community/keep-awake'));

/** Préparation au lancement : classes CSS, barre d'état, écran de démarrage. */
export async function initNative() {
  document.documentElement.classList.add(`platform-${platform}`);
  watchKeyboard();
  // iOS coupe le son de Web Audio en mode silencieux : on se déclare comme lecteur média
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  if (!isNative) return;
  document.documentElement.classList.add('native');
  // pas de zoom à deux doigts ni au double-tap dans l'app : l'interface est déjà adaptée à l'écran
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: Style.Dark });
  } catch {}
  try {
    const { Keyboard } = await import('@capacitor/keyboard');
    Keyboard.setAccessoryBarVisible?.({ isVisible: true });
  } catch {}
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    requestAnimationFrame(() => SplashScreen.hide({ fadeOutDuration: 200 }));
  } catch {}
}

/**
 * Clavier à l'écran : on publie sa hauteur dans --kb (et la classe kb-open) pour que le panneau
 * remonte au-dessus, puis on recentre le champ en cours de saisie.
 * App iOS : événements du plugin Keyboard. Navigateur mobile : visualViewport.
 */
export function setKeyboardHeight(h) {
  const open = h > 80;
  document.documentElement.style.setProperty('--kb', `${open ? Math.round(h) : 0}px`);
  document.body.classList.toggle('kb-open', open);
  if (!open) return;
  setTimeout(() => {
    const a = document.activeElement;
    if (a && a.matches('input:not([type="range"]):not([type="color"]), textarea, [contenteditable="true"]')) {
      a.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, 260); // après l'animation du panneau
}

async function watchKeyboard() {
  if (isNative) {
    try {
      const { Keyboard } = await import('@capacitor/keyboard');
      Keyboard.addListener('keyboardWillShow', (info) => setKeyboardHeight(info.keyboardHeight));
      Keyboard.addListener('keyboardWillHide', () => setKeyboardHeight(0));
      return;
    } catch {}
  }
  const vv = window.visualViewport;
  if (!vv || !matchMedia('(pointer: coarse)').matches) return;
  const update = () => setKeyboardHeight(window.innerHeight - vv.height - vv.offsetTop);
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
}

// ---------- import natif (app iOS) ----------
// Module Swift de l'app (ios/App/App/MediaImportPlugin.swift) : sélecteur Photos sans conversion,
// infos et vignette par AVFoundation, copie de travail 540p pour un aperçu fluide.
const MediaImport = registerPlugin('MediaImport');
export const livePreview = {
  listen: fn => MediaImport.addListener('previewClock', fn),
  open: options => MediaImport.openPreview(options),
  control: options => MediaImport.controlPreview(options),
};
export const hasNativeImport = isNative && platform === 'ios';
export const nativeFiles = (audioOnly = false) => MediaImport.pickFile({ audioOnly });
export async function nativeScrubFrame(file, time) {
  const { image } = await MediaImport.scrubFrame({ file, time });
  const frame = new Image();
  frame.src = image;
  await frame.decode();
  return frame;
}

export async function makeSequence(plan, signal) {
  const { uri, frames } = await encodeNative(plan, null, signal, () => {});
  const release = () => MediaImport.remove({ paths: [decodeURIComponent(new URL(uri).pathname)] }).catch(() => {});
  try {
    signal.throwIfAborted();
    if (frames.length !== (plan.tiled ? 0 : plan.video.length - 1)) throw Error('Raccord incomplet');
    const images = await Promise.all(frames.map(async src => {
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    }));
    return { url: Capacitor.convertFileSrc(uri), images, release };
  } catch (error) {
    release();
    throw error;
  }
}

export async function encodeNative(plan, wav, signal, progress) {
  const job = crypto.randomUUID?.() || String(Date.now());
  const sub = await MediaImport.addListener('exportProgress', e => {
    if (job === e.job && !signal.aborted) progress(e.progress, e.copied, e.codec);
  });
  const cancel = () => MediaImport.cancelExport({ job }).catch(() => {});
  const name = job + '.wav';
  try {
    const mixFile = wav ? await writeCacheFile(wav, name) : null;
    signal.throwIfAborted();
    signal.addEventListener('abort', cancel, { once: true });
    return await MediaImport.exportMovie({ ...plan, job, mixFile });
  } finally {
    signal.removeEventListener('abort', cancel);
    await sub.remove().catch(() => {});
    if (wav) {
      const { Filesystem, Directory } = await fs();
      await Filesystem.deleteFile({ path: name, directory: Directory.Cache }).catch(() => {});
    }
  }
}

/** Ouvre la photothèque. onStart(n) est appelé dès la sélection, avant la copie des fichiers. */
export async function nativePick(onStart, imagesOnly=false) {
  const sub = await MediaImport.addListener('pickStart', (d) => onStart?.(d.count));
  try {
    const { items } = await MediaImport.pick({ limit: 0, imagesOnly });
    return items || [];
  } finally {
    sub.remove();
  }
}
/** Copie de travail légère d'une vidéo ; renvoie null si l'original est déjà assez léger. */
export async function nativeProxy(path, { startAttempt = 0, force = false, onProgress = null, fps = 30 } = {}) {
  const sub = onProgress ? await MediaImport.addListener('proxyProgress', (d) => { if (d.path === path) onProgress(d.progress); }) : null;
  try {
    const r = await MediaImport.makeProxy({ path, maxSide: 960, startAttempt, force, fps });
    return r.skipped ? null : r;
  } finally {
    sub?.remove();
  }
}

/** Son seul d'une vidéo (.m4a), quand sa copie de travail est impossible. null si la vidéo n'a pas de son. */
export async function nativeExtractAudio(path) {
  const r = await MediaImport.extractAudio({ path });
  return r.none ? null : r;
}

/** Adresse lisible par la vue web d'un fichier du dossier des médias de l'app (les chemins changent à chaque mise à jour). */
export async function mediaFileUrl(file) {
  const { Filesystem, Directory } = await fs();
  const { uri } = await Filesystem.getUri({ directory: Directory.Library, path: `Application Support/media/${file}` });
  try { await Filesystem.stat({ path: uri }); } catch { return null; }
  return Capacitor.convertFileSrc(uri);
}

/** Chemin natif d'un fichier du dossier des médias (pour fabriquer sa copie de travail). */
export async function mediaFilePath(file) {
  const { Filesystem, Directory } = await fs();
  const { uri } = await Filesystem.getUri({ directory: Directory.Library, path: `Application Support/media/${file}` });
  return decodeURIComponent(new URL(uri).pathname);
}

/** Petite vibration : 'light' (aimantation, sélection), 'medium' (couper, supprimer), 'success', 'warning'. */
export function haptic(kind = 'light') {
  if (!isNative) return;
  haptics().then(({ Haptics, ImpactStyle, NotificationType }) => {
    if (kind === 'success') return Haptics.notification({ type: NotificationType.Success });
    if (kind === 'warning') return Haptics.notification({ type: NotificationType.Warning });
    if (kind === 'select') return Haptics.selectionChanged();
    return Haptics.impact({ style: kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
  }).catch(() => {});
}

/** Garde l'écran allumé (export, rendu long). */
export function keepAwake(on) {
  if (!isNative) return;
  awake().then(({ KeepAwake }) => (on ? KeepAwake.keepAwake() : KeepAwake.allowSleep())).catch(() => {});
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export const soundBankBridge = {
  importSound: options => MediaImport.importSound(options),
  cancelSound: options => MediaImport.cancelSound(options),
};

/** Écrit un fichier dans le cache de l'app par morceaux (évite de tout garder en double en mémoire). */
async function writeCacheFile(blob, name, onProgress) {
  const { Filesystem, Directory } = await fs();
  const CHUNK = 3 * 1024 * 1024; // multiple de 3 : chaque morceau donne un base64 complet
  if (!blob.size) throw new Error('Fichier temporaire vide.');
  for (let o = 0; o < blob.size; o += CHUNK) {
    const data = await blobToBase64(blob.slice(o, o + CHUNK));
    const chunk = { path: name, directory: Directory.Cache, data };
    if (o === 0) await Filesystem.writeFile(chunk);
    else await Filesystem.appendFile(chunk);
    onProgress?.(Math.min(1, (o + CHUNK) / blob.size));
  }
  const { uri } = await Filesystem.getUri({ path: name, directory: Directory.Cache });
  return uri;
}

// Dossier privé pour un seul export. Les rushs déjà natifs restent à leur emplacement.
export async function exportWorkspace(signal) {
  const { Filesystem, Directory } = await fs();
  const path = 'ml-render-' + Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  const directory = Directory.Cache;
  await Filesystem.mkdir({path,directory});
  let serial = 0;
  async function write(name,data) {
    signal.throwIfAborted();
    await Filesystem.writeFile({path:path+'/'+name,directory,data});
    return name;
  }
  return {
    path,
    texture: data => write('overlay-'+(serial++)+'.png',data),
    cube: async blob => write('grade-'+(serial++)+'.lut',await blobToBase64(blob)),
    frame: (index,data) => write('frame-'+index+'.jpg',data),
    async original(media) {
      const ext = media.name?.match(/\.(mov|mp4|m4v|webm|mkv|avi|mp3|wav|m4a|aac|aif|aiff|caf)$/i)?.[1] || 'mp4';
      const file = 'source-'+(serial++)+'.'+ext;
      const response = await fetch(media.url,{signal});
      if (!response.ok) throw Error('Rush inaccessible : '+media.name);
      await writeCacheFile(await response.blob(),path+'/'+file,()=>signal.throwIfAborted());
      return file;
    },
    async release() {
      await Filesystem.rmdir({path,directory,recursive:true}).catch(e=>console.warn('Nettoyage export',e));
    },
  };
}

/**
 * Livre un fichier produit par l'app.
 * - Navigateur : téléchargement classique.
 * - iOS : vidéo enregistrée dans Photos ; autre fichier ouvert dans la feuille Partager.
 * Renvoie { savedToPhotos, uri } pour proposer ensuite « Partager ».
 */
export async function deliverFile(blob, name, { video = false, onProgress } = {}) {
  if (!isNative) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    const pending = window.motionLabWindows?.download(url);
    a.click();
    if (pending) {
      const state = await pending;
      if (state !== 'completed') {
        URL.revokeObjectURL(url);
        if (state === 'cancelled') throw new DOMException('Enregistrement annulé.', 'AbortError');
        throw Error('Enregistrement interrompu. Vérifie l’espace disque disponible.');
      }
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return { savedToPhotos: false, url };
  }
  const uri = await writeCacheFile(blob, name, onProgress);
  if (video) {
    try {
      const { Media } = await media();
      await Media.saveVideo({ path: uri });
      return { savedToPhotos: true, uri };
    } catch (err) {
      console.warn('Enregistrement dans Photos impossible', err);
    }
  }
  await shareFile(uri, name);
  return { savedToPhotos: false, uri };
}

/** Son brut (WAV 16 bits) d'un AudioBuffer stéréo, pour l'assemblage natif de l'export. */
export function audioBufferToWav(buf) {
  const ch = Math.min(2, buf.numberOfChannels), sr = buf.sampleRate, n = buf.length;
  const data = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); data.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, ch, true);
  data.setUint32(24, sr, true); data.setUint32(28, sr * ch * 2, true); data.setUint16(32, ch * 2, true); data.setUint16(34, 16, true);
  str(36, 'data'); data.setUint32(40, n * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const v = Math.max(-1, Math.min(1, chans[c][i]));
      data.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([data.buffer], { type: 'audio/wav' });
}

/**
 * App iOS : enregistre la vidéo exportée AVEC son. La vidéo (sans son) et le mixage (WAV) sont assemblés
 * par iOS (module natif) : vidéo recopiée sans perte, son en AAC. Puis enregistrement dans Photos.
 */
export async function deliverVideoWithAudio(videoBlob, wavBlob, name, onStatus) {
  const { Filesystem, Directory } = await fs();
  const toPath = (uri) => decodeURIComponent(new URL(uri).pathname);
  onStatus?.('Ajout du son…');
  const vName = `v-${name}`, aName = `a-${name.replace(/\.\w+$/, '')}.wav`;
  let path;
  try {
    const vUri = await writeCacheFile(videoBlob, vName);
    const aUri = await writeCacheFile(wavBlob, aName);
    ({ path } = await MediaImport.addAudio({ video: toPath(vUri), audio: toPath(aUri) }));
  } finally {
    for (const p of [vName, aName]) Filesystem.deleteFile({ path: p, directory: Directory.Cache }).catch(() => {});
  }
  onStatus?.('Enregistrement dans Photos');
  return saveMovie(`file://${path}`, name);
}

export async function saveMovie(uri, name) {
  try {
    const { Media } = await media();
    await Media.saveVideo({ path: uri });
    return { savedToPhotos: true, uri };
  } catch (err) {
    console.warn('Enregistrement dans Photos impossible', err);
    await shareFile(uri, name);
    return { savedToPhotos: false, uri };
  }
}

/** Ouvre la feuille Partager d'iOS avec un fichier déjà écrit. */
export async function shareFile(uri, title = 'MotionLab') {
  const { Share } = await share();
  try {
    await Share.share({ title, files: [uri] });
  } catch (err) {
    if (!/cancel/i.test(String(err?.message))) throw err; // fermer la feuille n'est pas une erreur
  }
}
