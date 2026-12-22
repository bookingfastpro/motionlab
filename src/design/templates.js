// Modèles du mode Image. Chaque modèle est décrit en proportions de la page (x, y, largeur, hauteur en fractions,
// tailles de texte en fraction du petit côté) : il s'adapte à tous les formats (carré, story, A4, bannière…).
// Les cadres photo restent vides : on y dépose ses propres photos.
import { isLine } from './shapes.js';
import { newPage, uid, imageLayer } from './model.js';
import { ART, artLayer, deviceLayers } from './art.js';
import { textHeight } from './render.js';
import { MORE_TEMPLATES } from './templates2.js';

const BASE = { rot: 0, opacity: 1, locked: false, hidden: false };
// Raccourcis de description
const T = (x, y, w, text, o = {}) => ({ t: 'text', x, y, w, text, ...o });
const S = (shape, x, y, w, h, o = {}) => ({ t: 'shape', shape, x, y, w, h, ...o });
const F = (x, y, w, h, o = {}) => ({ t: 'frame', x, y, w, h, ...o });
const solid = (color) => ({ type: 'color', color });
const grad = (a, b, angle = 135) => ({ type: 'gradient', angle, stops: [{ at: 0, color: a }, { at: 1, color: b }] });

const BASE_TEMPLATES = [
  // ---------- réseaux sociaux ----------
  { id: 'promo', name: 'Promo -30 %', cat: 'Promotions', tags: 'soldes réduction offre', bg: solid('#ffde59'), items: [
    S('ellipse', 0.55, -0.15, 0.7, 0.7, { fill: '#ff5757' }),
    T(0.08, 0.12, 0.6, 'SOLDES', { size: 0.07, font: 'Bebas Neue', weight: 400, color: '#1b1a22', align: 'left', letter: 12 }),
    T(0.08, 0.3, 0.84, '-30 %', { size: 0.3, font: 'Bebas Neue', weight: 400, color: '#1b1a22', align: 'left' }),
    T(0.08, 0.66, 0.6, 'Sur toute la boutique, ce week-end seulement', { size: 0.045, font: 'Montserrat', weight: 600, color: '#1b1a22', align: 'left' }),
    S('rounded', 0.08, 0.83, 0.38, 0.09, { fill: '#1b1a22', radius: 0.5 }),
    T(0.08, 0.845, 0.38, "J'EN PROFITE", { size: 0.035, font: 'Montserrat', weight: 800, color: '#ffde59' }),
  ] },
  { id: 'new', name: 'Nouveau produit', cat: 'Promotions', tags: 'lancement nouveauté produit', bg: solid('#f4f1ea'), items: [
    F(0.1, 0.08, 0.8, 0.55, { radius: 0.06, mask: 'rounded' }),
    T(0.1, 0.67, 0.8, 'NOUVEAU', { size: 0.035, font: 'Montserrat', weight: 800, color: '#ff914d', letter: 30 }),
    T(0.1, 0.73, 0.8, 'Le nom de ton produit', { size: 0.075, font: 'Playfair Display', weight: 700, color: '#1b1a22' }),
    T(0.1, 0.87, 0.8, 'Disponible dès maintenant', { size: 0.035, font: 'Montserrat', weight: 400, color: '#545454' }),
  ] },
  { id: 'flash', name: 'Vente flash', cat: 'Promotions', tags: 'urgence offre limitée', bg: grad('#ff512f', '#dd2476'), items: [
    S('burst', 0.62, 0.06, 0.32, 0.32, { fill: '#ffde59' }),
    T(0.64, 0.17, 0.28, '24H', { size: 0.07, font: 'Bebas Neue', weight: 400, color: '#1b1a22' }),
    T(0.07, 0.34, 0.86, 'VENTE\nFLASH', { size: 0.17, font: 'Bebas Neue', weight: 400, color: '#ffffff', align: 'left', lineHeight: 0.95 }),
    T(0.07, 0.72, 0.86, 'Jusqu’à -50 % sur une sélection', { size: 0.05, font: 'Montserrat', weight: 700, color: '#ffffff', align: 'left' }),
    S('line', 0.07, 0.86, 0.3, 0.012, { stroke: '#ffffff', strokeWidth: 0.008 }),
  ] },
  { id: 'quote', name: 'Citation', cat: 'Réseaux sociaux', tags: 'phrase inspiration motivation', bg: solid('#1b1a22'), items: [
    T(0.1, 0.12, 0.8, '“', { size: 0.3, font: 'Playfair Display', weight: 700, color: '#ffbd59' }),
    T(0.1, 0.36, 0.8, 'La simplicité est la sophistication suprême.', { size: 0.07, font: 'Playfair Display', weight: 700, color: '#ffffff', italic: true }),
    S('line', 0.42, 0.66, 0.16, 0.01, { stroke: '#ffbd59', strokeWidth: 0.006 }),
    T(0.1, 0.71, 0.8, 'Léonard de Vinci', { size: 0.038, font: 'Montserrat', weight: 600, color: '#a6a6a6', letter: 10 }),
  ] },
  { id: 'announce', name: 'Annonce', cat: 'Réseaux sociaux', tags: 'info nouvelle important', bg: solid('#5e17eb'), items: [
    S('rounded', 0.08, 0.08, 0.84, 0.84, { fill: null, stroke: '#ffffff', strokeWidth: 0.006, radius: 0.06 }),
    T(0.15, 0.2, 0.7, 'ANNONCE', { size: 0.04, font: 'Montserrat', weight: 800, color: '#c1ff72', letter: 40 }),
    T(0.15, 0.32, 0.7, 'Grande nouvelle !', { size: 0.1, font: 'Poppins', weight: 800, color: '#ffffff' }),
    T(0.15, 0.58, 0.7, 'Partage ici l’information importante avec ta communauté.', { size: 0.042, font: 'Poppins', weight: 400, color: '#e6e0ff' }),
  ] },
  { id: 'event', name: 'Événement', cat: 'Réseaux sociaux', tags: 'soirée date invitation concert', bg: grad('#0f2027', '#2c5364', 160), items: [
    F(0, 0, 1, 0.5),
    S('rect', 0, 0.5, 1, 0.5, { fill: '#0f2027' }),
    T(0.08, 0.55, 0.84, 'SAMEDI 21 JUIN · 20H', { size: 0.035, font: 'Montserrat', weight: 700, color: '#5ce1e6', letter: 20 }),
    T(0.08, 0.62, 0.84, 'Nom de l’événement', { size: 0.085, font: 'Oswald', weight: 700, color: '#ffffff' }),
    T(0.08, 0.8, 0.84, 'Lieu · Ville', { size: 0.04, font: 'Montserrat', weight: 400, color: '#d9d9d9' }),
  ] },
  { id: 'testimonial', name: 'Témoignage client', cat: 'Réseaux sociaux', tags: 'avis client étoiles', bg: solid('#ffffff'), items: [
    F(0.38, 0.08, 0.24, 0.24, { mask: 'ellipse' }),
    T(0.1, 0.36, 0.8, '★★★★★', { size: 0.06, font: 'Arial', weight: 400, color: '#ffbd59', letter: 10 }),
    T(0.1, 0.47, 0.8, '« Un service impeccable, je recommande à 100 % ! »', { size: 0.055, font: 'Poppins', weight: 600, color: '#1b1a22' }),
    T(0.1, 0.78, 0.8, 'Camille, cliente depuis 2024', { size: 0.035, font: 'Poppins', weight: 400, color: '#545454' }),
  ] },
  { id: 'beforeafter', name: 'Avant / Après', cat: 'Réseaux sociaux', tags: 'comparaison résultat', bg: solid('#1b1a22'), items: [
    F(0.03, 0.12, 0.455, 0.76), F(0.515, 0.12, 0.455, 0.76),
    S('rounded', 0.06, 0.15, 0.18, 0.07, { fill: '#ffffff', radius: 0.5 }), T(0.06, 0.165, 0.18, 'AVANT', { size: 0.03, font: 'Montserrat', weight: 800, color: '#1b1a22' }),
    S('rounded', 0.545, 0.15, 0.18, 0.07, { fill: '#ffde59', radius: 0.5 }), T(0.545, 0.165, 0.18, 'APRÈS', { size: 0.03, font: 'Montserrat', weight: 800, color: '#1b1a22' }),
  ] },
  { id: 'hiring', name: 'On recrute', cat: 'Réseaux sociaux', tags: 'emploi recrutement offre', bg: solid('#00bf63'), items: [
    S('ellipse', -0.2, 0.55, 0.7, 0.7, { fill: '#7ed957' }),
    T(0.08, 0.1, 0.84, 'ON RECRUTE', { size: 0.12, font: 'Bebas Neue', weight: 400, color: '#ffffff', align: 'left' }),
    T(0.08, 0.3, 0.84, 'Intitulé du poste', { size: 0.06, font: 'Montserrat', weight: 800, color: '#1b1a22', align: 'left' }),
    T(0.08, 0.42, 0.7, 'CDI · Temps plein · Ta ville\nEnvoie ta candidature !', { size: 0.04, font: 'Montserrat', weight: 500, color: '#1b1a22', align: 'left' }),
  ] },
  { id: 'welcome', name: 'Bienvenue', cat: 'Stories', tags: 'story accueil', bg: grad('#a18cd1', '#fbc2eb', 180), items: [
    F(0.15, 0.2, 0.7, 0.4, { mask: 'blob' }),
    T(0.1, 0.65, 0.8, 'Bienvenue !', { size: 0.11, font: 'Pacifico', weight: 400, color: '#ffffff' }),
    T(0.1, 0.8, 0.8, 'Suis-nous pour ne rien manquer', { size: 0.04, font: 'Poppins', weight: 600, color: '#5e17eb' }),
  ] },
  { id: 'poll', name: 'Question du jour', cat: 'Stories', tags: 'sondage question', bg: solid('#38b6ff'), items: [
    T(0.1, 0.2, 0.8, 'QUESTION DU JOUR', { size: 0.04, font: 'Montserrat', weight: 800, color: '#004aad', letter: 20 }),
    T(0.1, 0.3, 0.8, 'Plutôt mer ou montagne ?', { size: 0.09, font: 'Poppins', weight: 800, color: '#ffffff' }),
    S('rounded', 0.15, 0.6, 0.7, 0.1, { fill: '#ffffff', radius: 0.5 }), T(0.15, 0.625, 0.7, '🌊  La mer', { size: 0.045, font: 'Poppins', weight: 700, color: '#004aad' }),
    S('rounded', 0.15, 0.74, 0.7, 0.1, { fill: '#ffffff', radius: 0.5 }), T(0.15, 0.765, 0.7, '⛰️  La montagne', { size: 0.045, font: 'Poppins', weight: 700, color: '#004aad' }),
  ] },
  { id: 'yt', name: 'Miniature choc', cat: 'Miniatures', tags: 'youtube vignette', bg: solid('#ff3131'), items: [
    F(0.45, 0, 0.55, 1),
    S('triangle', 0.35, -0.1, 0.3, 1.2, { fill: '#ff3131', rot: 180 }),
    T(0.04, 0.12, 0.55, 'JE TESTE\nPENDANT\n30 JOURS', { size: 0.15, font: 'Bebas Neue', weight: 400, color: '#ffffff', align: 'left', lineHeight: 0.95, stroke: { width: 8, color: '#1b1a22' } }),
    S('arrow', 0.38, 0.7, 0.16, 0.14, { fill: '#ffde59', rot: -20 }),
  ] },
  { id: 'yt-clean', name: 'Miniature tutoriel', cat: 'Miniatures', tags: 'youtube tuto comment', bg: solid('#1b1a22'), items: [
    F(0.5, 0.08, 0.46, 0.84, { mask: 'rounded', radius: 0.06 }),
    S('rounded', 0.05, 0.12, 0.2, 0.1, { fill: '#c1ff72', radius: 0.3 }), T(0.05, 0.135, 0.2, 'TUTO', { size: 0.05, font: 'Montserrat', weight: 800, color: '#1b1a22' }),
    T(0.05, 0.3, 0.42, 'Comment faire en 5 minutes', { size: 0.1, font: 'Poppins', weight: 800, color: '#ffffff', align: 'left' }),
  ] },
  // ---------- impression ----------
  { id: 'flyer', name: 'Flyer soirée', cat: 'Impression', tags: 'affiche fête concert', bg: grad('#30cfd0', '#330867', 180), items: [
    S('star4', 0.75, 0.05, 0.18, 0.18, { fill: '#ffde59' }),
    T(0.08, 0.1, 0.84, 'SUMMER\nPARTY', { size: 0.16, font: 'Bebas Neue', weight: 400, color: '#ffffff', lineHeight: 0.9 }),
    F(0.15, 0.38, 0.7, 0.32, { mask: 'rounded', radius: 0.1 }),
    T(0.08, 0.75, 0.84, 'VENDREDI 12 JUILLET · 22H', { size: 0.04, font: 'Montserrat', weight: 800, color: '#ffde59', letter: 10 }),
    T(0.08, 0.82, 0.84, 'Entrée libre · DJ set · Plage du Nord', { size: 0.032, font: 'Montserrat', weight: 500, color: '#ffffff' }),
  ] },
  { id: 'menu', name: 'Menu restaurant', cat: 'Impression', tags: 'carte plats prix', bg: solid('#f4f1ea'), items: [
    T(0.1, 0.06, 0.8, 'Le Bistrot', { size: 0.09, font: 'Playfair Display', weight: 700, color: '#1b1a22' }),
    T(0.1, 0.16, 0.8, 'MENU DU JOUR', { size: 0.03, font: 'Montserrat', weight: 700, color: '#ff914d', letter: 40 }),
    S('line', 0.3, 0.22, 0.4, 0.008, { stroke: '#1b1a22', strokeWidth: 0.003 }),
    T(0.1, 0.27, 0.8, 'ENTRÉES', { size: 0.035, font: 'Montserrat', weight: 800, color: '#1b1a22', letter: 20 }),
    T(0.1, 0.32, 0.8, 'Velouté de saison ........ 7 €\nTartare de saumon ........ 11 €', { size: 0.03, font: 'Montserrat', weight: 400, color: '#545454', lineHeight: 1.7 }),
    T(0.1, 0.46, 0.8, 'PLATS', { size: 0.035, font: 'Montserrat', weight: 800, color: '#1b1a22', letter: 20 }),
    T(0.1, 0.51, 0.8, 'Filet de bœuf, frites maison ........ 22 €\nRisotto aux champignons ........ 17 €', { size: 0.03, font: 'Montserrat', weight: 400, color: '#545454', lineHeight: 1.7 }),
    T(0.1, 0.65, 0.8, 'DESSERTS', { size: 0.035, font: 'Montserrat', weight: 800, color: '#1b1a22', letter: 20 }),
    T(0.1, 0.7, 0.8, 'Tarte Tatin ........ 8 €\nMousse au chocolat ........ 7 €', { size: 0.03, font: 'Montserrat', weight: 400, color: '#545454', lineHeight: 1.7 }),
  ] },
  { id: 'card', name: 'Carte de visite', cat: 'Impression', tags: 'contact professionnel', bg: solid('#1b1a22'), items: [
    S('rect', 0, 0, 0.04, 1, { fill: '#ffbd59' }),
    T(0.1, 0.22, 0.8, 'Prénom Nom', { size: 0.12, font: 'Montserrat', weight: 800, color: '#ffffff', align: 'left' }),
    T(0.1, 0.42, 0.8, 'Ton métier', { size: 0.06, font: 'Montserrat', weight: 500, color: '#ffbd59', align: 'left' }),
    T(0.1, 0.62, 0.8, '06 12 34 56 78\ncontact@monsite.fr', { size: 0.05, font: 'Montserrat', weight: 400, color: '#d9d9d9', align: 'left' }),
  ] },
  { id: 'cv', name: 'CV moderne', cat: 'Impression', tags: 'curriculum emploi', bg: solid('#ffffff'), items: [
    S('rect', 0, 0, 0.34, 1, { fill: '#1d2b64' }),
    F(0.06, 0.05, 0.22, 0.22 * 0.707, { mask: 'ellipse' }),
    T(0.04, 0.24, 0.26, 'CONTACT', { size: 0.02, font: 'Montserrat', weight: 800, color: '#ffbd59', letter: 20, align: 'left' }),
    T(0.04, 0.27, 0.26, '06 12 34 56 78\nmail@exemple.fr\nParis', { size: 0.016, font: 'Montserrat', weight: 400, color: '#ffffff', align: 'left', lineHeight: 1.6 }),
    T(0.04, 0.4, 0.26, 'COMPÉTENCES', { size: 0.02, font: 'Montserrat', weight: 800, color: '#ffbd59', letter: 20, align: 'left' }),
    T(0.04, 0.43, 0.26, 'Gestion de projet\nCommunication\nMontage vidéo', { size: 0.016, font: 'Montserrat', weight: 400, color: '#ffffff', align: 'left', lineHeight: 1.6 }),
    T(0.4, 0.06, 0.55, 'Prénom Nom', { size: 0.05, font: 'Montserrat', weight: 800, color: '#1d2b64', align: 'left' }),
    T(0.4, 0.12, 0.55, 'Intitulé du poste recherché', { size: 0.022, font: 'Montserrat', weight: 500, color: '#545454', align: 'left' }),
    T(0.4, 0.2, 0.55, 'EXPÉRIENCE', { size: 0.02, font: 'Montserrat', weight: 800, color: '#1d2b64', letter: 20, align: 'left' }),
    T(0.4, 0.24, 0.55, 'Poste · Entreprise · 2022 – 2025\nDécris en une phrase tes réalisations.\n\nPoste · Entreprise · 2019 – 2022\nDécris en une phrase tes réalisations.', { size: 0.016, font: 'Montserrat', weight: 400, color: '#1b1a22', align: 'left', lineHeight: 1.6 }),
    T(0.4, 0.5, 0.55, 'FORMATION', { size: 0.02, font: 'Montserrat', weight: 800, color: '#1d2b64', letter: 20, align: 'left' }),
    T(0.4, 0.54, 0.55, 'Diplôme · École · 2019', { size: 0.016, font: 'Montserrat', weight: 400, color: '#1b1a22', align: 'left' }),
  ] },
  // ---------- collages ----------
  { id: 'collage3', name: 'Collage 3 photos', cat: 'Collages', tags: 'grille album souvenirs', bg: solid('#ffffff'), items: [
    F(0.03, 0.03, 0.94, 0.55, { mask: 'rounded', radius: 0.03 }), F(0.03, 0.6, 0.46, 0.3, { mask: 'rounded', radius: 0.05 }), F(0.51, 0.6, 0.46, 0.3, { mask: 'rounded', radius: 0.05 }),
    T(0.03, 0.915, 0.94, 'Nos souvenirs', { size: 0.04, font: 'Pacifico', weight: 400, color: '#1b1a22' }),
  ] },
  { id: 'polaroid', name: 'Polaroïd', cat: 'Collages', tags: 'photo souvenir vintage', bg: solid('#e8e2d6'), items: [
    S('rect', 0.12, 0.1, 0.76, 0.8, { fill: '#ffffff', rot: -3, shadow: { color: 'rgba(0,0,0,.25)', blur: 30, x: 0, y: 12 } }),
    F(0.17, 0.15, 0.66, 0.56, { rot: -3 }),
    T(0.15, 0.76, 0.7, 'Été 2026', { size: 0.06, font: 'Caveat', weight: 700, color: '#1b1a22', rot: -3 }),
  ] },
];

export const TEMPLATES = [...BASE_TEMPLATES, ...MORE_TEMPLATES];

/** Construit une page à partir du modèle, aux dimensions du design. */
export function templatePage(t, d) {
  const m = Math.min(d.w, d.h);
  const page = newPage(t.bg);
  page.layers = t.items.flatMap((it) => {
    const x = it.x * d.w, y = it.y * d.h, w = it.w * d.w;
    const common = { ...BASE, id: uid(), x, y, w, rot: it.rot || 0 };
    if (it.t === 'text') {
      const { t: _t, x: _x, y: _y, w: _w, size: s0, text, rot: _r, ...rest } = it;
      const size = s0 * m;
      const lines = String(text).split('\n').length;
      const h = size * (it.lineHeight || 1.2) * lines + (it.box ? size * 0.6 : 0);
      const l = {
        ...common, type: 'text', name: 'Texte', h, text, font: 'Montserrat', size, weight: 400,
        italic: false, underline: false, strike: false, upper: false, align: 'center', color: '#1b1a22',
        lineHeight: 1.2, letter: 0, list: 'none', stroke: null, shadow: null, highlight: null, curve: 0, gradient: null, autoSize: true,
        ...rest,
      };
      // texte qui passe sur plusieurs lignes : la boîte s'agrandit vers le bas (le haut reste en place)
      try { l.h = Math.max(l.h, textHeight(l)); } catch { /* pas de mesure (tests hors navigateur) */ }
      return [l];
    }
    if (it.t === 'shape') {
      const line = isLine(it.shape);
      return [{
        ...common, type: 'shape', name: 'Forme', shape: it.shape, h: it.h * d.h, fill: it.fill === undefined ? (line ? null : '#7c5cff') : it.fill,
        gradient: it.gradient || null, stroke: it.stroke || null, strokeWidth: (it.strokeWidth || 0) * m, dash: it.dash || 'solid', radius: it.radius || 0,
        shadow: it.shadow || null, opacity: it.opacity ?? 1,
      }];
    }
    if (it.t === 'art') {
      // illustration : largeur en fraction de la page, hauteur selon ses proportions (sauf si `h` est donné)
      const a = ART[it.art];
      const h = it.h ? it.h * d.h : w / a.ratio;
      return [artLayer(d, it.art, { x, y, w, h, rot: it.rot || 0, colors: it.colors || [...a.colors], opacity: it.opacity ?? 1 })];
    }
    if (it.t === 'device') {
      // maquette : hauteur en fraction du petit côté, centrée sur (cx, cy) ; l'écran reste un cadre photo
      const a = ART[it.art];
      const h = it.size * m, wd = h * a.ratio;
      const box = { x: it.cx * d.w - wd / 2, y: it.cy * d.h - h / 2, w: wd, h };
      const parts = deviceLayers(d, it.art, null, box, imageLayer);
      if (it.colors) parts.filter((p) => p.type === 'art').forEach((p) => { p.colors = [...it.colors]; });
      return parts;
    }
    return [{
      ...common, type: 'image', name: 'Cadre photo', h: it.h * d.h, media: null, crop: { x: 0, y: 0, w: 1, h: 1 }, flipX: false, flipY: false,
      mask: it.mask || 'none', radius: it.radius || 0, adjust: {}, filter: null, stroke: it.stroke || null, shadow: it.shadow || null, fade: null, warp: null,
    }];
  });
  return page;
}
