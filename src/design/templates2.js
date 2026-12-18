// 81 modèles supplémentaires : des mises en page professionnelles (lancement d'app sur iPhone, site web,
// grille « bento », couverture, affiche typographique, néon, années 70, luxe…) déclinées dans des ambiances
// de couleurs et de polices. Positions et tailles en fractions de la page : chaque modèle s'adapte à tous les formats.
// Les cadres photo et les écrans des appareils restent vides : on y dépose ses images.

const T = (x, y, w, text, o = {}) => ({ t: 'text', x, y, w, text, ...o });
const S = (shape, x, y, w, h, o = {}) => ({ t: 'shape', shape, x, y, w, h, ...o });
const F = (x, y, w, h, o = {}) => ({ t: 'frame', x, y, w, h, ...o });
const A = (art, x, y, w, o = {}) => ({ t: 'art', art, x, y, w, ...o });
const DV = (art, cx, cy, size, o = {}) => ({ t: 'device', art, cx, cy, size, ...o });
const solid = (color) => ({ type: 'color', color });
const grad = (a, b, angle = 135) => ({ type: 'gradient', angle, stops: [{ at: 0, color: a }, { at: 1, color: b }] });
const g2 = (a, b, angle = 90) => ({ angle, stops: [{ at: 0, color: a }, { at: 1, color: b }] });
/** Texte lisible sur la couleur d'accent : noir sur les accents clairs, blanc sur les foncés. */
const on = (c) => { const n = parseInt(String(c).slice(1), 16) || 0; return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 150 ? '#141318' : '#ffffff'; };

// ---------- ambiances ----------
export const THEMES = {
  noir: { name: 'Noir', bg: solid('#0f0f12'), ink: '#ffffff', soft: '#a3a1b1', accent: '#ffd54a', accent2: '#7c5cff', card: '#1c1b22', title: 'Anton', body: 'Montserrat', tw: 400 },
  creme: { name: 'Crème', bg: solid('#f4efe6'), ink: '#1b1a22', soft: '#6b5e52', accent: '#c2410c', accent2: '#2e9e5b', card: '#ffffff', title: 'Playfair Display', body: 'Montserrat', tw: 700 },
  lilas: { name: 'Lilas', bg: solid('#efe9ff'), ink: '#2a1f5c', soft: '#6b62a0', accent: '#7c5cff', accent2: '#ff66c4', card: '#ffffff', title: 'Unbounded', body: 'Poppins', tw: 800 },
  menthe: { name: 'Menthe', bg: solid('#e6fbef'), ink: '#0b3d2c', soft: '#4c7a66', accent: '#00bf63', accent2: '#ffbd59', card: '#ffffff', title: 'Bricolage Grotesque', body: 'Poppins', tw: 800 },
  corail: { name: 'Corail', bg: solid('#ff6f61'), ink: '#ffffff', soft: '#ffe3df', accent: '#ffde59', accent2: '#1b1a22', card: '#ff8a7e', title: 'Archivo Black', body: 'Poppins', tw: 400 },
  ocean: { name: 'Océan', bg: grad('#0f2027', '#2c5364', 160), ink: '#ffffff', soft: '#b9d8e3', accent: '#5ce1e6', accent2: '#ffbd59', card: '#1b3a48', title: 'Syne', body: 'Montserrat', tw: 800 },
  brut: { name: 'Brutal', bg: solid('#ffde59'), ink: '#141318', soft: '#3d3a2a', accent: '#ff3131', accent2: '#141318', card: '#ffffff', title: 'Archivo Black', body: 'Space Grotesk', tw: 400 },
  luxe: { name: 'Luxe', bg: solid('#111111'), ink: '#f5e6c8', soft: '#a89a80', accent: '#c9a45c', accent2: '#f5e6c8', card: '#1d1d1d', title: 'Cinzel', body: 'Montserrat', tw: 700 },
  neon: { name: 'Néon', bg: grad('#0b0b1e', '#1a0b2e', 180), ink: '#ffffff', soft: '#b7b3d9', accent: '#ff2bd6', accent2: '#00e5ff', card: '#17153a', title: 'Orbitron', body: 'Space Grotesk', tw: 800 },
  seventies: { name: 'Années 70', bg: solid('#f6e7cb'), ink: '#5a2d0c', soft: '#8b5e34', accent: '#ff914d', accent2: '#e9b44c', card: '#fff6e5', title: 'Shrikhand', body: 'Poppins', tw: 400 },
  swiss: { name: 'Suisse', bg: solid('#ffffff'), ink: '#111111', soft: '#666666', accent: '#e63946', accent2: '#111111', card: '#f2f2f2', title: 'Archivo Black', body: 'Inter', tw: 400 },
  aurora: { name: 'Aurore', bg: grad('#667eea', '#764ba2'), ink: '#ffffff', soft: '#e3defa', accent: '#c1ff72', accent2: '#ffde59', card: '#ffffff33', title: 'Space Grotesk', body: 'Poppins', tw: 800 },
};

// ---------- mises en page ----------
const L = {
  appLaunch: (t) => [
    A('orb', 0.45, 0.05, 0.6, { colors: [t.accent2, t.accent], opacity: 0.55 }),
    T(0.07, 0.2, 0.46, 'Ton app,\nenfin là.', { size: 0.085, font: t.title, weight: t.tw, color: t.ink, align: 'left', lineHeight: 1.05 }),
    T(0.07, 0.46, 0.42, 'Planifie, partage et suis tout au même endroit.', { size: 0.033, font: t.body, color: t.soft, align: 'left' }),
    T(0.07, 0.62, 0.32, 'Télécharger', { size: 0.034, font: t.body, weight: 700, color: on(t.accent), box: { color: t.accent, radius: 0.9, pad: 0.8 } }),
    DV('iphone', 0.74, 0.52, 0.8),
  ],
  appCenter: (t) => [
    T(0.08, 0.05, 0.84, 'NOUVELLE VERSION', { size: 0.03, font: t.body, weight: 800, letter: 30, color: t.accent }),
    T(0.08, 0.1, 0.84, 'Plus rapide que jamais', { size: 0.055, font: t.title, weight: t.tw, color: t.ink }),
    DV('iphoneTitan', 0.5, 0.63, 0.64),
    A('sparkles', 0.75, 0.3, 0.16, { colors: [t.accent] }),
  ],
  twoPhones: (t) => [
    T(0.06, 0.07, 0.88, 'Avant / Après', { size: 0.07, font: t.title, weight: t.tw, color: t.ink }),
    DV('iphone', 0.32, 0.6, 0.66), DV('iphoneBlue', 0.68, 0.57, 0.66),
    A('arrowHand', 0.42, 0.25, 0.16, { colors: [t.accent] }),
  ],
  laptop: (t) => [
    T(0.08, 0.08, 0.84, 'Ton site, en grand.', { size: 0.075, font: t.title, weight: t.tw, color: t.ink }),
    T(0.15, 0.2, 0.7, 'Mise en ligne le 3 mars', { size: 0.032, font: t.body, color: t.soft }),
    DV('macbook', 0.5, 0.62, 0.46),
  ],
  tablet: (t) => [
    DV('ipad', 0.32, 0.52, 0.72),
    T(0.6, 0.3, 0.36, 'Lis.\nNote.\nCrée.', { size: 0.075, font: t.title, weight: t.tw, color: t.ink, align: 'left', lineHeight: 1.05 }),
    T(0.6, 0.62, 0.34, 'Sur iPad, partout.', { size: 0.032, font: t.body, color: t.soft, align: 'left' }),
  ],
  website: (t) => [
    A('mesh', 0, 0, 1, { h: 1, colors: [t.accent2, t.accent, t.card] , opacity: 0.35 }),
    T(0.08, 0.07, 0.84, 'Nouveau site en ligne', { size: 0.06, font: t.title, weight: t.tw, color: t.ink }),
    DV('browser', 0.5, 0.58, 0.58),
  ],
  watch: (t) => [
    A('orb', 0.15, 0.15, 0.7, { colors: [t.accent, t.accent2], opacity: 0.5 }),
    DV('watch', 0.5, 0.48, 0.62),
    T(0.08, 0.82, 0.84, 'Bouge plus, chaque jour.', { size: 0.045, font: t.title, weight: t.tw, color: t.ink }),
  ],
  bento: (t) => [
    T(0.06, 0.05, 0.88, 'Nos services', { size: 0.06, font: t.title, weight: t.tw, color: t.ink, align: 'left' }),
    S('rounded', 0.06, 0.17, 0.52, 0.42, { fill: t.accent, radius: 0.08 }), T(0.09, 0.42, 0.46, 'Design\nsur mesure', { size: 0.05, font: t.title, weight: t.tw, color: on(t.accent), align: 'left' }),
    F(0.61, 0.17, 0.33, 0.42, { mask: 'rounded', radius: 0.12 }),
    S('rounded', 0.06, 0.62, 0.33, 0.32, { fill: t.card, radius: 0.12 }), T(0.06, 0.7, 0.33, '24/7', { size: 0.08, font: t.title, weight: t.tw, color: t.ink }), T(0.06, 0.82, 0.33, 'Support', { size: 0.028, font: t.body, color: t.soft }),
    S('rounded', 0.42, 0.62, 0.52, 0.32, { fill: t.accent2, radius: 0.08 }), A('rocket', 0.46, 0.66, 0.13), T(0.6, 0.72, 0.32, 'Lancement rapide', { size: 0.035, font: t.body, weight: 700, color: '#ffffff', align: 'left' }),
  ],
  cover: (t) => [
    F(0, 0, 1, 1),
    S('rect', 0, 0, 1, 0.22, { gradient: g2('rgba(0,0,0,0.55)', 'rgba(0,0,0,0)', 180), fill: '#000000', opacity: 0.6 }),
    T(0.04, 0.03, 0.92, 'MAGAZINE', { size: 0.13, font: t.title, weight: t.tw, color: '#ffffff', letter: 8 }),
    T(0.06, 0.74, 0.6, 'Les 10 tendances de la saison', { size: 0.055, font: t.title, weight: t.tw, color: '#ffffff', align: 'left' }),
    T(0.06, 0.9, 0.4, 'N°12 · Printemps', { size: 0.028, font: t.body, color: '#ffffff', align: 'left', letter: 6 }),
  ],
  bigType: (t) => [
    T(0.04, 0.12, 0.92, 'DO\nMORE', { size: 0.3, font: t.title, weight: t.tw, color: t.ink, lineHeight: 0.88, align: 'left' }),
    S('rect', 0.06, 0.78, 0.2, 0.012, { fill: t.accent }),
    T(0.06, 0.82, 0.6, 'Un manifeste pour avancer sans attendre.', { size: 0.033, font: t.body, color: t.soft, align: 'left' }),
  ],
  quote: (t) => [
    A('quotes', 0.08, 0.1, 0.18, { colors: [t.accent] }),
    T(0.08, 0.32, 0.84, 'La créativité, c’est l’intelligence qui s’amuse.', { size: 0.07, font: t.title, weight: t.tw, color: t.ink, align: 'left' }),
    T(0.08, 0.76, 0.84, '— Albert Einstein', { size: 0.035, font: t.body, color: t.soft, align: 'left' }),
  ],
  stat: (t) => [
    T(0.06, 0.12, 0.88, 'RÉSULTATS 2026', { size: 0.03, font: t.body, weight: 800, letter: 30, color: t.soft }),
    T(0.06, 0.22, 0.88, '+248%', { size: 0.22, font: t.title, weight: t.tw, color: t.accent }),
    T(0.12, 0.6, 0.76, 'de croissance en un an grâce à notre communauté.', { size: 0.04, font: t.body, color: t.ink }),
    A('progress', 0.2, 0.8, 0.6, { colors: [t.accent, t.card] }),
  ],
  event: (t) => [
    F(0.06, 0.06, 0.88, 0.5, { mask: 'rounded', radius: 0.06 }),
    T(0.06, 0.6, 0.6, 'Soirée\nde lancement', { size: 0.07, font: t.title, weight: t.tw, color: t.ink, align: 'left', lineHeight: 1.05 }),
    S('rounded', 0.7, 0.6, 0.24, 0.26, { fill: t.accent, radius: 0.12 }),
    T(0.7, 0.62, 0.24, 'JUIN', { size: 0.03, font: t.body, weight: 800, color: on(t.accent), letter: 10 }),
    T(0.7, 0.67, 0.24, '21', { size: 0.1, font: t.title, weight: t.tw, color: on(t.accent) }),
    T(0.06, 0.88, 0.6, '20h · Paris 11e', { size: 0.032, font: t.body, color: t.soft, align: 'left' }),
  ],
  sale: (t) => [
    A('burst', 0.1, 0.1, 0.8, { colors: [t.accent2], opacity: 0.18 }),
    T(0.06, 0.12, 0.88, 'BLACK FRIDAY', { size: 0.07, font: t.title, weight: t.tw, color: t.ink, letter: 4 }),
    A('saleStar', 0.25, 0.3, 0.5, { colors: [t.accent, '#ffffff'] }),
    T(0.06, 0.84, 0.88, 'Sur tout le site · Jusqu’à dimanche', { size: 0.035, font: t.body, color: t.soft }),
  ],
  product: (t) => [
    A('blob', 0.12, 0.08, 0.76, { colors: [t.accent2], opacity: 0.35 }),
    F(0.2, 0.12, 0.6, 0.6, { mask: 'ellipse' }),
    A('tag', 0.58, 0.62, 0.34, { colors: [t.ink, t.accent] }),
    T(0.06, 0.76, 0.52, 'Le nouvel essentiel', { size: 0.05, font: t.title, weight: t.tw, color: t.ink, align: 'left' }),
    T(0.06, 0.91, 0.52, 'Disponible en 3 couleurs', { size: 0.03, font: t.body, color: t.soft, align: 'left' }),
  ],
  tips: (t) => [
    T(0.07, 0.07, 0.86, '3 astuces pour réussir', { size: 0.065, font: t.title, weight: t.tw, color: t.ink, align: 'left' }),
    ...[0, 1, 2].map((i) => [
      S('ellipse', 0.07, 0.27 + i * 0.22, 0.12, 0.12, { fill: t.accent }),
      T(0.07, 0.29 + i * 0.22, 0.12, `${i + 1}`, { size: 0.06, font: t.title, weight: t.tw, color: on(t.accent) }),
      T(0.23, 0.28 + i * 0.22, 0.7, ['Prépare un plan simple', 'Publie avec régularité', 'Écoute ta communauté'][i], { size: 0.042, font: t.body, weight: 700, color: t.ink, align: 'left' }),
      T(0.23, 0.34 + i * 0.22, 0.7, 'Une phrase pour expliquer le conseil.', { size: 0.028, font: t.body, color: t.soft, align: 'left' }),
    ]).flat(),
  ],
  carousel: (t) => [
    T(0.07, 0.3, 0.86, 'Comment\ndoubler ses ventes', { size: 0.085, font: t.title, weight: t.tw, color: t.ink, align: 'left', lineHeight: 1.05 }),
    T(0.07, 0.62, 0.5, 'Le guide en 5 étapes', { size: 0.035, font: t.body, color: t.soft, align: 'left' }),
    T(0.62, 0.86, 0.32, 'Glisse »', { size: 0.034, font: t.body, weight: 700, color: on(t.accent), box: { color: t.accent, radius: 0.9, pad: 0.7 } }),
    A('sparkles', 0.75, 0.08, 0.18, { colors: [t.accent] }),
  ],
  y2k: (t) => [
    A('orb', 0.05, 0.05, 0.9, { colors: [t.accent, t.accent2], opacity: 0.7 }),
    A('sparkles', 0.08, 0.1, 0.22, { colors: ['#ffffff'] }), A('sparkles', 0.72, 0.7, 0.2, { colors: ['#ffffff'] }),
    T(0.05, 0.38, 0.9, 'Y2K\nVIBES', { size: 0.17, font: 'Audiowide', color: '#ffffff', lineHeight: 0.95, gradient: { angle: 180, stops: [{ at: 0, color: '#ffffff' }, { at: 0.5, color: '#9aa3b5' }, { at: 1, color: '#ffffff' }] }, stroke: { width: 2, color: '#4b5563' } }),
  ],
  neonNight: (t) => [
    A('grid', 0, 0.55, 1, { h: 0.45, colors: [t.accent2], opacity: 0.35 }),
    T(0.05, 0.3, 0.9, 'Open\nlate', { size: 0.16, font: 'Pacifico', color: '#ffffff', lineHeight: 1, shadow: { color: t.accent, base: t.accent, alpha: 100, blur: 40, x: 0, y: 0 } }),
    T(0.05, 0.74, 0.9, 'VENDREDI · 23H', { size: 0.035, font: t.body, color: t.accent2, letter: 20, shadow: { color: t.accent2, base: t.accent2, alpha: 100, blur: 16, x: 0, y: 0 } }),
  ],
  minimal: (t) => [
    T(0.1, 0.36, 0.8, 'L’Atelier', { size: 0.1, font: t.title, weight: t.tw, color: t.ink, letter: 4 }),
    A('divider', 0.3, 0.52, 0.4, { colors: [t.accent] }),
    T(0.1, 0.58, 0.8, 'MAISON FONDÉE EN 1987', { size: 0.026, font: t.body, color: t.soft, letter: 30 }),
  ],
  retro: (t) => [
    A('sun', 0.2, 0.08, 0.6, { colors: ['#ffbd59', t.accent === '#ffde59' ? '#ff914d' : t.accent] }),
    T(0.04, 0.55, 0.92, 'Stay\ngroovy', { size: 0.13, font: t.title, weight: t.tw, color: t.ink, lineHeight: 0.95, effect: { type: 'offset', color: t.accent, depth: 6 } }),
  ],
  polaroids: (t) => [
    A('polaroid', 0.08, 0.14, 0.4, { rot: -8 }), F(0.105, 0.165, 0.35, 0.29, { rot: -8 }),
    A('polaroid', 0.5, 0.2, 0.4, { rot: 6 }), F(0.525, 0.225, 0.35, 0.29, { rot: 6 }),
    A('tape', 0.4, 0.12, 0.2, { colors: [t.accent], rot: -4 }),
    T(0.06, 0.76, 0.88, 'Souvenirs d’été', { size: 0.075, font: 'Caveat', weight: 700, color: t.ink }),
  ],
  podcast: (t) => [
    F(0.18, 0.08, 0.64, 0.64, { mask: 'ellipse' }),
    S('ellipse', 0.15, 0.05, 0.7, 0.7, { fill: null, stroke: t.accent, strokeWidth: 0.012 }),
    A('music', 0.75, 0.06, 0.14, { colors: [t.accent] }),
    T(0.06, 0.78, 0.88, 'LE PODCAST', { size: 0.07, font: t.title, weight: t.tw, color: t.ink, letter: 6 }),
    T(0.06, 0.88, 0.88, 'Épisode 42 · avec Léa Martin', { size: 0.03, font: t.body, color: t.soft }),
  ],
  recipe: (t) => [
    F(0, 0, 1, 0.5),
    T(0.06, 0.54, 0.88, 'Tarte aux fraises', { size: 0.07, font: t.title, weight: t.tw, color: t.ink, align: 'left' }),
    T(0.06, 0.66, 0.42, 'INGRÉDIENTS', { size: 0.026, font: t.body, weight: 800, color: t.accent, align: 'left', letter: 12 }),
    T(0.06, 0.71, 0.42, '250 g de farine\n125 g de beurre\n500 g de fraises\n80 g de sucre', { size: 0.028, font: t.body, color: t.ink, align: 'left', lineHeight: 1.6 }),
    T(0.54, 0.66, 0.4, 'PRÉPARATION', { size: 0.026, font: t.body, weight: 800, color: t.accent, align: 'left', letter: 12 }),
    T(0.54, 0.71, 0.4, '45 min · 6 personnes', { size: 0.03, font: t.body, weight: 700, color: t.ink, align: 'left' }),
  ],
  realEstate: (t) => [
    F(0, 0, 1, 0.62),
    S('rounded', 0.06, 0.54, 0.3, 0.1, { fill: t.accent, radius: 0.3 }),
    T(0.06, 0.565, 0.3, 'À VENDRE', { size: 0.03, font: t.body, weight: 800, color: on(t.accent), letter: 8 }),
    T(0.06, 0.68, 0.88, 'Maison lumineuse avec jardin', { size: 0.05, font: t.title, weight: t.tw, color: t.ink, align: 'left' }),
    T(0.06, 0.8, 0.5, '4 ch. · 140 m² · Nantes', { size: 0.032, font: t.body, color: t.soft, align: 'left' }),
    T(0.56, 0.78, 0.38, '420 000 €', { size: 0.06, font: t.title, weight: t.tw, color: t.accent, align: 'right' }),
  ],
  fitness: (t) => [
    F(0.35, 0, 0.65, 1),
    S('rect', 0, 0, 0.42, 1, { fill: t.bg.color || '#0f0f12' }),
    T(0.04, 0.2, 0.5, 'NO\nPAIN\nNO\nGAIN', { size: 0.12, font: t.title, weight: t.tw, color: t.ink, align: 'left', lineHeight: 0.92, skew: -8 }),
    T(0.04, 0.8, 0.4, 'Coaching 6 semaines', { size: 0.03, font: t.body, weight: 700, color: on(t.accent), align: 'left', box: { color: t.accent, radius: 0.2, pad: 0.5 } }),
  ],
  webinar: (t) => [
    T(0.06, 0.08, 0.88, 'WEBINAIRE GRATUIT', { size: 0.03, font: t.body, weight: 800, color: t.accent, letter: 20, align: 'left' }),
    T(0.06, 0.14, 0.6, 'Lancer son activité en ligne', { size: 0.065, font: t.title, weight: t.tw, color: t.ink, align: 'left' }),
    F(0.62, 0.36, 0.32, 0.32, { mask: 'ellipse' }),
    T(0.62, 0.7, 0.32, 'Léa Martin\nexperte e-commerce', { size: 0.026, font: t.body, color: t.soft, lineHeight: 1.4 }),
    A('calendar', 0.06, 0.48, 0.2), T(0.3, 0.52, 0.3, 'Jeudi 18h\nsur Zoom', { size: 0.04, font: t.body, weight: 700, color: t.ink, align: 'left', lineHeight: 1.3 }),
  ],
  thanks: (t) => [
    A('confetti', 0, 0, 1, { h: 1, colors: [t.accent, t.accent2, '#38b6ff', '#ff66c4'] }),
    T(0.05, 0.36, 0.9, 'Merci', { size: 0.2, font: 'Great Vibes', color: t.ink }),
    T(0.05, 0.62, 0.9, 'POUR VOTRE CONFIANCE', { size: 0.032, font: t.body, color: t.soft, letter: 20 }),
  ],
  announce: (t) => [
    A('mesh', 0, 0, 1, { h: 1, colors: [t.accent, t.accent2, t.card] }),
    T(0.06, 0.32, 0.88, 'Grande\nnouvelle', { size: 0.13, font: t.title, weight: t.tw, color: '#141318', lineHeight: 0.98 }),
    T(0.06, 0.68, 0.88, 'On vous dit tout demain à 18h', { size: 0.035, font: t.body, weight: 600, color: '#141318' }),
  ],
  countdown: (t) => [
    T(0.06, 0.14, 0.88, 'ENCORE', { size: 0.04, font: t.body, weight: 800, color: t.soft, letter: 30 }),
    T(0.06, 0.24, 0.88, 'J-3', { size: 0.3, font: t.title, weight: t.tw, color: t.accent, effect: { type: 'extrude', color: t.accent2, depth: 6 } }),
    T(0.06, 0.74, 0.88, 'avant l’ouverture des inscriptions', { size: 0.035, font: t.body, color: t.ink }),
  ],
  review: (t) => [
    S('rounded', 0.08, 0.18, 0.84, 0.6, { fill: t.card, radius: 0.08, shadow: { color: 'rgba(0,0,0,.15)', blur: 40, x: 0, y: 16 } }),
    A('rating', 0.25, 0.25, 0.5, { colors: [t.accent2 === '#141318' ? '#ffbd59' : t.accent, '#d9d9d9'] }),
    T(0.14, 0.38, 0.72, '« Une équipe au top, résultat au-delà de nos attentes. »', { size: 0.045, font: t.body, weight: 700, color: t.ink === '#ffffff' && t.card === '#ffffff' ? '#141318' : t.ink }),
    T(0.14, 0.66, 0.72, 'Marc D. · client vérifié', { size: 0.028, font: t.body, color: t.soft }),
  ],
};

// ---------- catalogue : mise en page × ambiance ----------
const PLAN = [
  ['appLaunch', 'noir', 'Lancement d’app', 'Maquettes iPhone'], ['appLaunch', 'lilas', 'App lilas', 'Maquettes iPhone'], ['appLaunch', 'aurora', 'App aurore', 'Maquettes iPhone'],
  ['appLaunch', 'menthe', 'App fraîche', 'Maquettes iPhone'], ['appCenter', 'neon', 'Mise à jour néon', 'Maquettes iPhone'], ['appCenter', 'swiss', 'Mise à jour épurée', 'Maquettes iPhone'],
  ['appCenter', 'ocean', 'App océan', 'Maquettes iPhone'], ['twoPhones', 'lilas', 'Deux écrans', 'Maquettes iPhone'], ['twoPhones', 'brut', 'Comparatif d’écrans', 'Maquettes iPhone'],
  ['twoPhones', 'noir', 'Écrans duo', 'Maquettes iPhone'],
  ['laptop', 'swiss', 'Site sur MacBook', 'Maquettes ordinateur'], ['laptop', 'aurora', 'Lancement web', 'Maquettes ordinateur'], ['laptop', 'creme', 'Portfolio', 'Maquettes ordinateur'],
  ['website', 'lilas', 'Nouveau site', 'Maquettes ordinateur'], ['website', 'menthe', 'Site en ligne', 'Maquettes ordinateur'], ['tablet', 'creme', 'App iPad', 'Maquettes ordinateur'],
  ['tablet', 'noir', 'Tablette sombre', 'Maquettes ordinateur'], ['watch', 'neon', 'Montre connectée', 'Maquettes ordinateur'], ['watch', 'menthe', 'Santé connectée', 'Maquettes ordinateur'],
  ['bento', 'lilas', 'Bento services', 'Réseaux sociaux'], ['bento', 'noir', 'Bento sombre', 'Réseaux sociaux'], ['bento', 'brut', 'Bento brutal', 'Réseaux sociaux'],
  ['bento', 'creme', 'Bento naturel', 'Réseaux sociaux'], ['cover', 'luxe', 'Couverture luxe', 'Éditorial'], ['cover', 'swiss', 'Couverture magazine', 'Éditorial'],
  ['cover', 'noir', 'Une sombre', 'Éditorial'], ['bigType', 'brut', 'Manifeste', 'Typographie'], ['bigType', 'swiss', 'Affiche suisse', 'Typographie'],
  ['bigType', 'noir', 'Typo géante', 'Typographie'], ['bigType', 'corail', 'Typo corail', 'Typographie'], ['quote', 'creme', 'Citation crème', 'Réseaux sociaux'],
  ['quote', 'ocean', 'Citation océan', 'Réseaux sociaux'], ['quote', 'lilas', 'Citation pastel', 'Réseaux sociaux'], ['quote', 'luxe', 'Citation dorée', 'Réseaux sociaux'],
  ['stat', 'noir', 'Chiffre clé', 'Entreprise'], ['stat', 'swiss', 'Résultats', 'Entreprise'], ['stat', 'aurora', 'Croissance', 'Entreprise'],
  ['event', 'creme', 'Invitation', 'Événements'], ['event', 'noir', 'Soirée', 'Événements'], ['event', 'menthe', 'Atelier', 'Événements'],
  ['sale', 'brut', 'Black Friday', 'Promotions'], ['sale', 'noir', 'Soldes sombres', 'Promotions'], ['sale', 'corail', 'Promo corail', 'Promotions'],
  ['product', 'lilas', 'Produit vedette', 'Promotions'], ['product', 'creme', 'Produit naturel', 'Promotions'], ['product', 'menthe', 'Produit frais', 'Promotions'],
  ['tips', 'swiss', 'Liste d’astuces', 'Réseaux sociaux'], ['tips', 'lilas', 'Conseils pastel', 'Réseaux sociaux'], ['tips', 'noir', 'Conseils sombres', 'Réseaux sociaux'],
  ['carousel', 'brut', 'Carrousel brutal', 'Réseaux sociaux'], ['carousel', 'aurora', 'Carrousel aurore', 'Réseaux sociaux'], ['carousel', 'creme', 'Carrousel crème', 'Réseaux sociaux'],
  ['y2k', 'neon', 'Y2K chrome', 'Tendances'], ['y2k', 'aurora', 'Y2K aurore', 'Tendances'], ['neonNight', 'neon', 'Néon de nuit', 'Tendances'],
  ['neonNight', 'ocean', 'Néon océan', 'Tendances'], ['minimal', 'luxe', 'Luxe minimal', 'Éditorial'], ['minimal', 'creme', 'Atelier crème', 'Éditorial'],
  ['minimal', 'swiss', 'Minimal blanc', 'Éditorial'], ['retro', 'seventies', 'Années 70', 'Tendances'], ['retro', 'corail', 'Rétro corail', 'Tendances'],
  ['polaroids', 'creme', 'Polaroïds', 'Collages'], ['polaroids', 'lilas', 'Souvenirs pastel', 'Collages'], ['podcast', 'noir', 'Podcast sombre', 'Audio et vidéo'],
  ['podcast', 'seventies', 'Podcast rétro', 'Audio et vidéo'], ['podcast', 'aurora', 'Podcast aurore', 'Audio et vidéo'], ['recipe', 'creme', 'Recette', 'Cuisine'],
  ['recipe', 'menthe', 'Recette fraîche', 'Cuisine'], ['realEstate', 'swiss', 'Annonce immobilière', 'Entreprise'], ['realEstate', 'luxe', 'Prestige immobilier', 'Entreprise'],
  ['fitness', 'noir', 'Coaching sportif', 'Sport'], ['fitness', 'corail', 'Fitness corail', 'Sport'], ['webinar', 'swiss', 'Webinaire', 'Entreprise'],
  ['webinar', 'lilas', 'Masterclass', 'Entreprise'], ['thanks', 'creme', 'Carte de remerciement', 'Événements'], ['thanks', 'lilas', 'Merci pastel', 'Événements'],
  ['announce', 'noir', 'Grande nouvelle', 'Réseaux sociaux'], ['announce', 'creme', 'Annonce douce', 'Réseaux sociaux'], ['countdown', 'noir', 'Compte à rebours', 'Événements'],
  ['review', 'swiss', 'Avis client', 'Entreprise'], ['review', 'lilas', 'Témoignage pastel', 'Entreprise'],
];
export const MORE_TEMPLATES = PLAN.map(([layout, theme, name, cat], i) => {
  const t = THEMES[theme];
  return { id: `${layout}-${theme}`, name, cat, tags: `${layout} ${t.name}`.toLowerCase(), bg: t.bg, items: L[layout](t) , order: i };
});
