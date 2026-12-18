// QR codes du mode Image (liens, Wi-Fi, contact) : matrice de modules, partagée web / iPhone.
import qrcode from 'qrcode-generator';

// La bibliothèque coupe chaque caractère à un octet : on encode en UTF-8 pour garder les accents.
qrcode.stringToBytes = (s) => [...new TextEncoder().encode(s)];

const cache = new Map();
/** Matrice carrée de booléens (true = module foncé), correction d'erreur M ; null si le texte est trop long. */
export function qrMatrix(text) {
  const key = String(text);
  if (cache.has(key)) return cache.get(key);
  let m = null;
  try {
    const qr = qrcode(0, 'M');
    qr.addData(key, 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    m = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
  } catch { m = null; }
  if (cache.size > 50) cache.clear();
  cache.set(key, m);
  return m;
}
/** Texte d'un QR code Wi-Fi (le téléphone propose de se connecter au scan). */
export const wifiText = ({ ssid, password = '', security = 'WPA' }) =>
  `WIFI:T:${security};S:${esc(ssid)};P:${esc(password)};;`;
const esc = (s) => String(s).replace(/([\\;,:"])/g, '\\$1');
