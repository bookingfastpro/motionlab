// 100 styles de texte du mode Image (web et iPhone) : titres modernes, relief 3D, néon, luxe, rétro,
// manuscrit, fun, étiquettes, combinaisons prêtes à l'emploi et formats réseaux sociaux.
// `make(d, dark)` renvoie les calques à ajouter (centrés sur la page) ; `dark` = fond sombre.
import { textLayer, shapeLayer } from './model.js';

const m = (d) => Math.min(d.w, d.h);
/** Un texte : taille en fraction du petit côté, position verticale `cy` en fraction de la hauteur. */
function tx(d, text, o = {}) {
  const { size = 0.1, cy = 0.5, wf = 0.86, ...rest } = o;
  const px = Math.round(m(d) * size), lines = String(text).split('\n').length;
  const h = Math.round(px * (rest.lineHeight || 1.15) * lines + px * 0.2), w = Math.round(d.w * wf);
  return textLayer(d, 'title', { text, size: px, w, h, x: Math.round((d.w - w) / 2), y: Math.round(d.h * cy - h / 2), weight: 800, align: 'center', lineHeight: 1.15, ...rest });
}
const ink = (dark) => (dark ? '#ffffff' : '#141318');
const soft = (dark) => (dark ? '#c9c7d6' : '#5b5966');
const grad = (a, b, angle = 90) => ({ angle, stops: [{ at: 0, color: a }, { at: 1, color: b }] });
const grad3 = (a, b, c, angle = 90) => ({ angle, stops: [{ at: 0, color: a }, { at: 0.5, color: b }, { at: 1, color: c }] });
const chrome = grad3('#f5f7fa', '#8a93a3', '#fdfdfd', 180);
const gold = grad3('#f9e29c', '#b8872b', '#f6d77a', 180);
const glow = (c, blur = 30) => ({ color: c, base: c, alpha: 100, blur, x: 0, y: 0 });
const S = (id, name, cat, make) => ({ id, name, cat, make });
const one = (text, o) => (d, dark) => [tx(d, text, typeof o === 'function' ? o(dark, d) : o)];

const MODERN = 'Titres modernes', D3 = 'Relief et 3D', NEON = 'Néon et tech', LUX = 'Luxe et éditorial', RETRO = 'Rétro et vintage',
  HAND = 'Manuscrit et signature', FUN = 'Fun et BD', TAG = 'Étiquettes et badges', COMBO = 'Combinaisons', SOCIAL = 'Réseaux sociaux';

export const TEXT_STYLES_100 = [
  // ---------- titres modernes ----------
  S('grotesk', 'Grotesk serré', MODERN, one('Make it bold.', (k) => ({ font: 'Space Grotesk', size: 0.12, letter: -4, color: ink(k) }))),
  S('giant', 'Géant', MODERN, one('BIG\nIDEA', (k) => ({ font: 'Anton', size: 0.24, lineHeight: 0.95, color: ink(k), weight: 400 }))),
  S('syne', 'Syne large', MODERN, one('CRÉATIF', (k) => ({ font: 'Syne', size: 0.12, letter: 6, color: ink(k) }))),
  S('unbounded', 'Unbounded', MODERN, one('Nouvelle ère', (k) => ({ font: 'Unbounded', size: 0.09, color: ink(k) }))),
  S('bricolage', 'Bricolage', MODERN, one('Pensé pour toi', (k) => ({ font: 'Bricolage Grotesque', size: 0.1, letter: -3, color: ink(k) }))),
  S('archivo', 'Impact noir', MODERN, one('NO LIMITS', (k) => ({ font: 'Archivo Black', size: 0.12, color: ink(k), weight: 400 }))),
  S('gradientBold', 'Dégradé vif', MODERN, one('Énergie', { font: 'Poppins', size: 0.14, gradient: grad('#ff512f', '#dd2476') })),
  S('duoTone', 'Bicolore', MODERN, (d, k) => [tx(d, 'SIMPLE', { font: 'Montserrat', size: 0.11, color: ink(k), cy: 0.45, letter: 4 }), tx(d, 'EFFICACE', { font: 'Montserrat', size: 0.11, color: '#7c5cff', cy: 0.56, letter: 4 })]),
  S('outlineGiant', 'Contour géant', MODERN, one('FOCUS', (k) => ({ font: 'Anton', size: 0.22, weight: 400, color: ink(k), stroke: { width: 3, color: ink(k), hollow: true } }))),
  S('shoulders', 'Condensé haut', MODERN, one('TOUT EST\nPOSSIBLE', (k) => ({ font: 'Big Shoulders Display', size: 0.13, lineHeight: 0.95, color: ink(k) }))),
  // ---------- relief et 3D ----------
  S('extrudeOrange', 'Relief orange', D3, one('WOW', { font: 'Rubik', size: 0.2, color: '#ffbd59', effect: { type: 'extrude', color: '#c2410c', depth: 9 } })),
  S('extrudeBlack', 'Relief noir', D3, one('BOOM', { font: 'Archivo Black', size: 0.18, color: '#ffffff', weight: 400, effect: { type: 'extrude', color: '#141318', depth: 10 }, stroke: { width: 3, color: '#141318' } })),
  S('extrudePastel', 'Relief pastel', D3, one('hello', { font: 'Fredoka', size: 0.18, color: '#fbc2eb', effect: { type: 'extrude', color: '#a18cd1', depth: 8 } })),
  S('extrudeMint', 'Relief menthe', D3, one('FRESH', { font: 'Lilita One', size: 0.18, weight: 400, color: '#c1ff72', effect: { type: 'extrude', color: '#00bf63', depth: 9 } })),
  S('longShadow', 'Ombre longue', D3, one('LONG', { font: 'Bungee', size: 0.16, weight: 400, color: '#ffffff', effect: { type: 'long', color: '#5e17eb', depth: 18 } })),
  S('offsetSolid', 'Ombre pleine', D3, one('POP!', { font: 'Titan One', size: 0.18, weight: 400, color: '#ffde59', effect: { type: 'offset', color: '#ff3131', depth: 7 }, stroke: { width: 4, color: '#141318' } })),
  S('doubleOutline', 'Double contour', D3, one('SUPER', { font: 'Luckiest Guy', size: 0.17, weight: 400, color: '#ff66c4', effect: { type: 'double', color: '#141318', color2: '#ffffff' } })),
  S('splice', 'Décalé', D3, one('ÉCHO', (k) => ({ font: 'Montserrat', size: 0.16, color: ink(k), effect: { type: 'splice', color: '#ff3131', depth: 6 } }))),
  S('echoStack', 'Écho empilé', D3, one('REPEAT', (k) => ({ font: 'Anton', size: 0.15, weight: 400, color: ink(k), effect: { type: 'echo', color: '#7c5cff', depth: 22 } }))),
  S('glitch', 'Glitch', D3, one('GLITCH', (k) => ({ font: 'Rubik Mono One', size: 0.11, weight: 400, color: ink(k), effect: { type: 'glitch', depth: 6 } }))),
  // ---------- néon et tech ----------
  S('neonPink', 'Néon rose', NEON, one('Open late', { font: 'Pacifico', size: 0.13, weight: 400, color: '#ffffff', shadow: glow('#ff3df0', 35) })),
  S('neonBlue', 'Néon bleu', NEON, one('NIGHT', { font: 'Monoton', size: 0.14, weight: 400, color: '#d6f6ff', shadow: glow('#00b2ff', 30) })),
  S('cyber', 'Cyber', NEON, one('CYBER 2077', { font: 'Orbitron', size: 0.1, gradient: grad('#00f2fe', '#ff2bd6'), letter: 6 })),
  S('terminal', 'Terminal', NEON, one('> loading_', { font: 'VT323', size: 0.13, weight: 400, color: '#39ff6a', shadow: glow('#39ff6a', 14) })),
  S('pixel', 'Pixel', NEON, one('GAME OVER', { font: 'Press Start 2P', size: 0.06, weight: 400, color: '#ffde59', effect: { type: 'offset', color: '#ff3131', depth: 12 } })),
  S('chromeText', 'Chrome', NEON, one('CHROME', { font: 'Audiowide', size: 0.13, weight: 400, gradient: chrome, stroke: { width: 2, color: '#4b5563' } })),
  S('spaced', 'Espacé futuriste', NEON, one('FUTURE', (k) => ({ font: 'Michroma', size: 0.07, weight: 400, letter: 40, color: ink(k) }))),
  S('wallpoet', 'Stencil', NEON, one('ACCESS', { font: 'Wallpoet', size: 0.12, weight: 400, color: '#c1ff72' })),
  S('majorMono', 'Mono minimal', NEON, one('data driven', (k) => ({ font: 'Major Mono Display', size: 0.08, weight: 400, color: ink(k), letter: 4 }))),
  S('techGrad', 'Tech dégradé', NEON, one('AI POWERED', { font: 'Space Grotesk', size: 0.11, gradient: grad('#667eea', '#764ba2'), letter: 2 })),
  // ---------- luxe et éditorial ----------
  S('playfairItalic', 'Éditorial italique', LUX, one('La belle vie', (k) => ({ font: 'Playfair Display', size: 0.12, italic: true, weight: 700, color: ink(k) }))),
  S('bodoniSpaced', 'Bodoni espacé', LUX, one('MAISON', (k) => ({ font: 'Bodoni Moda', size: 0.1, letter: 30, weight: 400, color: ink(k) }))),
  S('cormorant', 'Cormorant', LUX, one('Collection été', (k) => ({ font: 'Cormorant Garamond', size: 0.11, weight: 600, italic: true, color: ink(k) }))),
  S('dmSerif', 'Magazine', LUX, one('The Issue', (k) => ({ font: 'DM Serif Display', size: 0.14, weight: 400, color: ink(k) }))),
  S('instrument', 'Serif fin', LUX, one('Moins mais mieux', (k) => ({ font: 'Instrument Serif', size: 0.12, weight: 400, italic: true, color: ink(k) }))),
  S('cinzelGold', 'Or impérial', LUX, one('PRESTIGE', { font: 'Cinzel', size: 0.11, letter: 12, gradient: gold })),
  S('prata', 'Prata', LUX, one('Atelier', (k) => ({ font: 'Prata', size: 0.13, weight: 400, color: ink(k) }))),
  S('yeseva', 'Yeseva', LUX, one('Élégance', { font: 'Yeseva One', size: 0.12, weight: 400, color: '#b08d57' })),
  S('caslon', 'Caslon', LUX, one('No. 05', (k) => ({ font: 'Libre Caslon Display', size: 0.16, weight: 400, color: ink(k) }))),
  S('fraunces', 'Fraunces doux', LUX, one('Fait main', { font: 'Fraunces', size: 0.13, color: '#8b5e34' })),
  // ---------- rétro et vintage ----------
  S('seventies', 'Années 70', RETRO, one('groovy', { font: 'Shrikhand', size: 0.15, weight: 400, color: '#ff914d', effect: { type: 'offset', color: '#8b3a1a', depth: 6 } })),
  S('bowlby', 'Affiche rétro', RETRO, one('SUMMER\nVIBES', { font: 'Bowlby One', size: 0.12, weight: 400, lineHeight: 1, color: '#ffde59', stroke: { width: 3, color: '#ff5757' } })),
  S('slab', 'Western', RETRO, one('SALOON', { font: 'Ultra', size: 0.13, weight: 400, color: '#7a3e1d', effect: { type: 'offset', color: '#e6b98a', depth: 5 } })),
  S('alfaSlab', 'Slab épais', RETRO, one('CLASSIC', (k) => ({ font: 'Alfa Slab One', size: 0.13, weight: 400, color: ink(k) }))),
  S('lobster', 'Diner', RETRO, one('Burger Club', { font: 'Lobster', size: 0.13, weight: 400, color: '#ff3131', stroke: { width: 3, color: '#ffffff' }, shadow: { color: 'rgba(0,0,0,.3)', blur: 0, x: 5, y: 5 } })),
  S('typewriter', 'Machine à écrire', RETRO, one('chapitre premier', (k) => ({ font: 'Special Elite', size: 0.08, weight: 400, color: ink(k) }))),
  S('righteous', 'Rétro rond', RETRO, one('RETRO', { font: 'Righteous', size: 0.15, weight: 400, gradient: grad('#ff9a9e', '#fad0c4', 180) })),
  S('rammetto', 'Jukebox', RETRO, one('ROCK', { font: 'Rammetto One', size: 0.15, weight: 400, color: '#38b6ff', effect: { type: 'extrude', color: '#004aad', depth: 7 } })),
  S('bagel', 'Bagel', RETRO, one('yummy', { font: 'Bagel Fat One', size: 0.16, weight: 400, color: '#ff66c4', effect: { type: 'offset', color: '#5e17eb', depth: 5 } })),
  S('caprasimo', 'Caprasimo', RETRO, one('Bonjour', { font: 'Caprasimo', size: 0.14, weight: 400, color: '#2e9e5b' })),
  // ---------- manuscrit et signature ----------
  S('vibes', 'Calligraphie', HAND, one('Merci', (k) => ({ font: 'Great Vibes', size: 0.18, weight: 400, color: ink(k) }))),
  S('sacramento', 'Fine plume', HAND, one('with love', { font: 'Sacramento', size: 0.16, weight: 400, color: '#e07a5f' })),
  S('yellowtail', 'Signature', HAND, one('Camille', (k) => ({ font: 'Yellowtail', size: 0.16, weight: 400, color: ink(k) }))),
  S('allura', 'Mariage', HAND, one('Save the date', { font: 'Allura', size: 0.14, weight: 400, gradient: gold })),
  S('pacifico', 'Surf', HAND, one('Aloha', { font: 'Pacifico', size: 0.15, weight: 400, color: '#0097b2' })),
  S('caveatNote', 'Note manuscrite', HAND, one('à ne pas oublier !', (k) => ({ font: 'Caveat', size: 0.1, color: ink(k), rot: -4 }))),
  S('marker', 'Feutre', HAND, one('YES!', { font: 'Permanent Marker', size: 0.16, weight: 400, color: '#ff3131', rot: -6 })),
  S('rockSalt', 'Craie', HAND, one('menu du jour', { font: 'Rock Salt', size: 0.07, weight: 400, color: '#ffffff' })),
  S('homemade', 'Écriture', HAND, one('cher journal', (k) => ({ font: 'Homemade Apple', size: 0.08, weight: 400, color: ink(k) }))),
  S('kaushan', 'Pinceau', HAND, one('Adventure', { font: 'Kaushan Script', size: 0.14, weight: 400, color: '#ff914d', skew: -6 })),
  // ---------- fun et BD ----------
  S('comic', 'Bande dessinée', FUN, one('KAPOW!', { font: 'Bangers', size: 0.17, weight: 400, color: '#ffde59', stroke: { width: 6, color: '#141318' }, effect: { type: 'offset', color: '#141318', depth: 6 } })),
  S('luckiest', 'Joyeux', FUN, one('HOURRA', { font: 'Luckiest Guy', size: 0.15, weight: 400, color: '#ff66c4', stroke: { width: 4, color: '#ffffff' }, shadow: { color: 'rgba(0,0,0,.25)', blur: 8, x: 0, y: 8 } })),
  S('titan', 'Bonbon', FUN, one('SWEET', { font: 'Titan One', size: 0.16, weight: 400, gradient: grad('#ff9a9e', '#a18cd1', 180) })),
  S('lilita', 'Jeu', FUN, one('LEVEL UP', { font: 'Lilita One', size: 0.14, weight: 400, color: '#ffffff', effect: { type: 'extrude', color: '#8c52ff', depth: 8 } })),
  S('chewy', 'Chewy', FUN, one('miam', { font: 'Chewy', size: 0.17, weight: 400, color: '#ff914d' })),
  S('sigmar', 'Gras rond', FUN, one('SUPER', { font: 'Sigmar', size: 0.15, weight: 400, color: '#38b6ff', stroke: { width: 3, color: '#ffffff' } })),
  S('modak', 'Bulle', FUN, one('blob', { font: 'Modak', size: 0.2, weight: 400, color: '#7ed957' })),
  S('fredoka', 'Pastel doux', FUN, one('coucou', { font: 'Fredoka', size: 0.15, color: '#a18cd1' })),
  S('boogaloo', 'Boogaloo', FUN, one('Party time', { font: 'Boogaloo', size: 0.14, weight: 400, color: '#ff5757', skew: -8 })),
  S('bungeeShade', 'Ombré', FUN, one('ARCADE', { font: 'Bungee Shade', size: 0.12, weight: 400, color: '#ff3131' })),
  // ---------- étiquettes et badges ----------
  S('pill', 'Pastille', TAG, one('NOUVEAUTÉ', { font: 'Montserrat', size: 0.062, color: '#ffffff', letter: 10, box: { color: '#7c5cff', radius: 0.9, pad: 0.7 } })),
  S('labelBox', 'Étiquette', TAG, one('ÉDITION LIMITÉE', { font: 'Space Grotesk', size: 0.062, color: '#141318', letter: 6, box: { color: '#c1ff72', radius: 0.15, pad: 0.6 } })),
  S('markerHl', 'Surligneur', TAG, one('à retenir', { font: 'Caveat', size: 0.1, color: '#141318', highlight: { color: '#ffde59' } })),
  S('outlineTag', 'Cadre fin', TAG, one('BIENTÔT', (k) => ({ font: 'Montserrat', size: 0.062, color: ink(k), letter: 14, box: { stroke: ink(k), radius: 0.2, pad: 0.7 } }))),
  S('stamp', 'Tampon', TAG, one('APPROUVÉ', { font: 'Black Ops One', size: 0.07, weight: 400, color: '#e63946', letter: 4, rot: -10, box: { stroke: '#e63946', radius: 0.1, pad: 0.4 } })),
  S('cta', 'Bouton', TAG, one('Réserver maintenant', { font: 'Poppins', size: 0.062, weight: 700, color: '#ffffff', box: { color: '#141318', radius: 0.9, pad: 0.9 } })),
  S('sticker', 'Autocollant', TAG, one('NEW', { font: 'Archivo Black', size: 0.08, weight: 400, color: '#141318', rot: 8, box: { color: '#ffde59', radius: 0.3, pad: 0.5, stroke: '#141318' } })),
  S('price', 'Prix', TAG, (d, k) => [tx(d, '49€', { font: 'Anton', size: 0.18, weight: 400, color: ink(k), cy: 0.47 }), tx(d, 'au lieu de 79€', { font: 'Montserrat', size: 0.035, weight: 500, color: soft(k), strike: true, cy: 0.6 })]),
  S('percent', 'Pourcentage', TAG, one('-30%', { font: 'Anton', size: 0.18, weight: 400, color: '#ffffff', box: { color: '#ff3131', radius: 0.2, pad: 0.35 }, rot: -6 })),
  S('hashtag', 'Hashtag', TAG, one('#bonplan', { font: 'Poppins', size: 0.07, weight: 700, color: '#5271ff', box: { color: '#e8edff', radius: 0.5, pad: 0.5 } })),
  // ---------- combinaisons ----------
  S('statCombo', 'Chiffre clé', COMBO, (d, k) => [tx(d, '98%', { font: 'Space Grotesk', size: 0.22, color: '#7c5cff', cy: 0.45, letter: -4 }), tx(d, 'de clients satisfaits', { font: 'Montserrat', size: 0.04, weight: 500, color: soft(k), cy: 0.6 })]),
  S('eventCombo', 'Date d’événement', COMBO, (d, k) => [tx(d, 'SAMEDI', { font: 'Montserrat', size: 0.04, letter: 20, color: '#ff5757', cy: 0.36 }), tx(d, '21.06', { font: 'Anton', size: 0.2, weight: 400, color: ink(k), cy: 0.5 }), tx(d, '20H · ENTRÉE LIBRE', { font: 'Montserrat', size: 0.035, letter: 10, color: soft(k), cy: 0.64 })]),
  S('quoteCombo', 'Citation signée', COMBO, (d, k) => [tx(d, '“', { font: 'Playfair Display', size: 0.2, color: '#ffbd59', cy: 0.3 }), tx(d, 'Le succès est un voyage, pas une destination.', { font: 'Playfair Display', size: 0.065, italic: true, weight: 700, color: ink(k), cy: 0.5, wf: 0.8 }), tx(d, '— Arthur Ashe', { font: 'Montserrat', size: 0.035, weight: 600, color: soft(k), cy: 0.66 })]),
  S('kickerCombo', 'Surtitre et titre', COMBO, (d, k) => [tx(d, 'GUIDE COMPLET', { font: 'Montserrat', size: 0.035, letter: 20, color: '#7c5cff', cy: 0.4 }), tx(d, 'Réussir son lancement', { font: 'Bricolage Grotesque', size: 0.09, letter: -2, color: ink(k), cy: 0.52, wf: 0.8 })]),
  S('promoCombo', 'Promo complète', COMBO, (d) => [tx(d, 'SOLDES', { font: 'Anton', size: 0.08, weight: 400, color: '#141318', letter: 14, cy: 0.33 }), tx(d, '-50%', { font: 'Anton', size: 0.24, weight: 400, color: '#ff3131', cy: 0.5 }), tx(d, 'CODE : ETE50', { font: 'Space Grotesk', size: 0.04, color: '#ffffff', cy: 0.68, box: { color: '#141318', radius: 0.9, pad: 0.6 } })]),
  S('soonCombo', 'Bientôt', COMBO, (d, k) => [tx(d, 'coming', { font: 'Great Vibes', size: 0.11, weight: 400, color: '#ff66c4', cy: 0.42 }), tx(d, 'SOON', { font: 'Anton', size: 0.18, weight: 400, color: ink(k), letter: 10, cy: 0.56 })]),
  S('nameCombo', 'Nom et métier', COMBO, (d, k) => [tx(d, 'Léa Martin', { font: 'DM Serif Display', size: 0.1, weight: 400, color: ink(k), cy: 0.46 }), tx(d, 'PHOTOGRAPHE · PARIS', { font: 'Montserrat', size: 0.032, letter: 18, color: soft(k), cy: 0.57 })]),
  S('stepCombo', 'Étape numérotée', COMBO, (d, k) => [tx(d, '01', { font: 'Space Grotesk', size: 0.16, color: '#7c5cff', cy: 0.4, stroke: { width: 3, color: '#7c5cff', hollow: true } }), tx(d, 'Choisis ton format', { font: 'Montserrat', size: 0.06, color: ink(k), cy: 0.55 })]),
  S('lineCombo', 'Titre encadré de lignes', COMBO, (d, k) => {
    const t = tx(d, 'ÉDITION 2026', { font: 'Cinzel', size: 0.06, letter: 10, color: ink(k), wf: 0.5 });
    const lw = d.w * 0.12, y = d.h * 0.5;
    return [shapeLayer(d, 'line', { x: d.w * 0.12, y: y - 2, w: lw, h: 4, stroke: ink(k), strokeWidth: 2 }), t, shapeLayer(d, 'line', { x: d.w * 0.76, y: y - 2, w: lw, h: 4, stroke: ink(k), strokeWidth: 2 })];
  }),
  S('splitCombo', 'Deux polices', COMBO, (d, k) => [tx(d, 'Créer', { font: 'Instrument Serif', size: 0.14, weight: 400, italic: true, color: ink(k), cy: 0.43 }), tx(d, 'SANS LIMITE', { font: 'Archivo Black', size: 0.09, weight: 400, color: ink(k), cy: 0.56 })]),
  // ---------- réseaux sociaux ----------
  S('handle', 'Pseudo', SOCIAL, one('@monlabo', { font: 'Poppins', size: 0.06, weight: 700, color: '#ffffff', box: { color: grad('#f58529', '#dd2a7b'), radius: 0.9, pad: 0.6 } })),
  S('linkBio', 'Lien en bio', SOCIAL, one('Lien en bio', (k) => ({ font: 'Poppins', size: 0.062, weight: 600, color: ink(k), box: { stroke: ink(k), radius: 0.9, pad: 0.6 } }))),
  S('swipe', 'Glisse', SOCIAL, one('Swipe »', { font: 'Space Grotesk', size: 0.06, color: '#141318', box: { color: '#ffffff', radius: 0.9, pad: 0.6 } })),
  S('newPost', 'Nouveau post', SOCIAL, one('NOUVEAU POST', { font: 'Anton', size: 0.09, weight: 400, color: '#ffffff', letter: 6, box: { color: grad('#7c5cff', '#ff66c4'), radius: 0.15, pad: 0.45 } })),
  S('liveText', 'En direct', SOCIAL, one('LIVE', { font: 'Montserrat', size: 0.062, color: '#ffffff', letter: 6, box: { color: '#ff3131', radius: 0.3, pad: 0.5 } })),
  S('poll', 'Question', SOCIAL, (d, k) => [tx(d, 'TA PRÉFÉRENCE ?', { font: 'Montserrat', size: 0.04, letter: 12, color: soft(k), cy: 0.38 }), tx(d, 'Thé ou café ?', { font: 'Poppins', size: 0.09, color: ink(k), cy: 0.5 })]),
  S('caption', 'Légende surlignée', SOCIAL, one('Week-end parfait', { font: 'Poppins', size: 0.06, weight: 600, color: '#ffffff', highlight: { color: '#141318', round: true } })),
  S('follow', 'Abonne-toi', SOCIAL, one('Abonne-toi', { font: 'Poppins', size: 0.062, weight: 700, color: '#ffffff', box: { color: '#ff3b5c', radius: 0.5, pad: 0.8 } })),
  S('comment', 'Commentaire', SOCIAL, one('Trop beau !', { font: 'Poppins', size: 0.062, weight: 500, color: '#141318', box: { color: '#ffffff', radius: 0.6, pad: 0.7 }, shadow: { color: 'rgba(0,0,0,.18)', blur: 20, x: 0, y: 8 } })),
  S('reelTitle', 'Titre de Reel', SOCIAL, one('3 astuces\nqui changent tout', { font: 'Montserrat', size: 0.08, color: '#141318', lineHeight: 1.1, highlight: { color: '#ffde59' } })),
];
export const TEXT_CATS = [...new Set(TEXT_STYLES_100.map((s) => s.cat))];
