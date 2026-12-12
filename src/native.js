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
// infos et vignette par AVFoundation, copie de travail 720p pour un aperçu fluide.
const MediaImport = registerPlugin('MediaImport');
export const hasNativeImport = isNative && platform === 'ios';

/** Ouvre la photothèque. onStart(n) est appelé dès la sélection, avant la copie des fichiers. */
export async function nativePick(onStart) {
  const sub = await MediaImport.addListener('pickStart', (d) => onStart?.(d.count));
  try {
    const { items } = await MediaImport.pick({ limit: 0 });
    return items || [];
  } finally {
    sub.remove();
  }
}
/** Copie de travail légère d'une vidéo ; renvoie null si l'original est déjà assez léger. */
export async function nativeProxy(path) {
  const r = await MediaImport.makeProxy({ path, maxSide: 1280 });
  return r.skipped ? null : r;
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

/** Écrit un fichier dans le cache de l'app par morceaux (évite de tout garder en double en mémoire). */
async function writeCacheFile(blob, name, onProgress) {
  const { Filesystem, Directory } = await fs();
  const CHUNK = 3 * 1024 * 1024; // multiple de 3 : chaque morceau donne un base64 complet
  await Filesystem.writeFile({ path: name, directory: Directory.Cache, data: '' });
  for (let o = 0; o < blob.size; o += CHUNK) {
    const data = await blobToBase64(blob.slice(o, o + CHUNK));
    await Filesystem.appendFile({ path: name, directory: Directory.Cache, data });
    onProgress?.(Math.min(1, (o + CHUNK) / blob.size));
  }
  const { uri } = await Filesystem.getUri({ path: name, directory: Directory.Cache });
  return uri;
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
    a.click();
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

/** Ouvre la feuille Partager d'iOS avec un fichier déjà écrit. */
export async function shareFile(uri, title = 'MotionLab') {
  const { Share } = await share();
  try {
    await Share.share({ title, files: [uri] });
  } catch (err) {
    if (!/cancel/i.test(String(err?.message))) throw err; // fermer la feuille n'est pas une erreur
  }
}
