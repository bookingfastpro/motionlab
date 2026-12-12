// Filtres prêts à l'emploi. Valeurs de −100 à 100 (0 = neutre), appliquées selon l'intensité choisie.
// brightness, contrast, saturation, temperature (chaud +), tint (magenta +, vert −), hue, sepia, fade (délavé),
// vignette, blur, sharpen (netteté), clarity (contraste local), grain, bloom (halo), scanlines (lignes VHS),
// rgbShift, shadowAmt + shadowColor / highlightAmt + highlightColor (tons séparés), duoAmt + duo (bichromie),
// leak + leakColor (fuite de lumière), posterize (nombre de niveaux).

const Q = 'Qualité', P = 'Portrait', C = 'Cinéma', V = 'Vintage', B = 'Noir & blanc', A = 'Ambiance', K = 'Créatif';

export const FILTERS = [
  // ---------- qualité ----------
  { id: 'hd', name: 'HD', cat: Q, p: { sharpen: 35, clarity: 15, contrast: 5, saturation: 5 } },
  { id: '4k', name: 'Netteté 4K', cat: Q, p: { sharpen: 60, clarity: 32, contrast: 8, saturation: 6 } },
  { id: '8k', name: 'Ultra net 8K', cat: Q, p: { sharpen: 85, clarity: 55, contrast: 12, saturation: 10, brightness: 2 } },
  { id: 'clarte', name: 'Clarté', cat: Q, p: { clarity: 60, contrast: 4 } },
  { id: 'eclat', name: 'Éclat', cat: Q, p: { clarity: 30, sharpen: 30, saturation: 22, contrast: 10, brightness: 4 } },
  { id: 'hdr', name: 'Effet HDR', cat: Q, p: { clarity: 80, sharpen: 30, saturation: 25, contrast: -5, vignette: 20 } },

  // ---------- portrait ----------
  { id: 'peau', name: 'Peau douce', cat: P, p: { bloom: 25, brightness: 5, contrast: -6, saturation: 4, temperature: 6 } },
  { id: 'lumineux', name: 'Lumineux', cat: P, p: { brightness: 12, contrast: -4, bloom: 18, saturation: 8 } },
  { id: 'peche', name: 'Pêche', cat: P, p: { temperature: 18, tint: 8, brightness: 6, highlightAmt: 30, highlightColor: '#ffc9a8', saturation: 6 } },
  { id: 'porcelaine', name: 'Porcelaine', cat: P, p: { brightness: 10, saturation: -18, temperature: -6, contrast: 6, bloom: 15 } },
  { id: 'dore', name: 'Doré', cat: P, p: { temperature: 32, highlightAmt: 40, highlightColor: '#ffd27a', saturation: 10, contrast: 6 } },
  { id: 'naturel', name: 'Naturel', cat: P, p: { saturation: 8, contrast: 6, clarity: 12, temperature: 4 } },

  // ---------- cinéma ----------
  { id: 'tealorange', name: 'Bleu-orange', cat: C, p: { shadowAmt: 55, shadowColor: '#1f6f8b', highlightAmt: 45, highlightColor: '#ffa45c', contrast: 18, saturation: 5, vignette: 20 } },
  { id: 'blockbuster', name: 'Blockbuster', cat: C, p: { contrast: 30, saturation: -10, shadowAmt: 45, shadowColor: '#14324f', highlightAmt: 25, highlightColor: '#ffcf8a', clarity: 20, vignette: 35 } },
  { id: 'nuit', name: 'Nuit américaine', cat: C, p: { brightness: -22, temperature: -60, saturation: -35, contrast: 15, shadowAmt: 50, shadowColor: '#0a1f44', vignette: 40 } },
  { id: 'filmnoir', name: 'Film noir', cat: C, p: { saturation: -100, contrast: 45, brightness: -6, grain: 30, vignette: 55 } },
  { id: 'thriller', name: 'Thriller', cat: C, p: { saturation: -40, tint: -25, contrast: 25, shadowAmt: 40, shadowColor: '#1b3a2a', vignette: 40 } },
  { id: 'melancolie', name: 'Mélancolie', cat: C, p: { saturation: -45, temperature: -25, fade: 35, contrast: -5, vignette: 25 } },
  { id: 'western', name: 'Western', cat: C, p: { temperature: 45, saturation: -20, contrast: 22, sepia: 25, grain: 15, vignette: 40 } },
  { id: 'cinedoux', name: 'Ciné doux', cat: C, p: { fade: 30, temperature: 12, contrast: -6, saturation: -10, highlightAmt: 25, highlightColor: '#ffe0b8' } },

  // ---------- vintage ----------
  { id: 'kodak', name: 'Pellicule chaude', cat: V, p: { temperature: 25, saturation: 12, contrast: 12, fade: 15, grain: 18, highlightAmt: 20, highlightColor: '#ffd9a0' } },
  { id: 'polaroid', name: 'Instantané', cat: V, p: { fade: 40, shadowAmt: 45, shadowColor: '#2f6f73', highlightAmt: 30, highlightColor: '#fff0c8', contrast: -8, saturation: -8, vignette: 20 } },
  { id: '70s', name: 'Années 70', cat: V, p: { temperature: 38, saturation: -15, sepia: 20, fade: 25, grain: 25, vignette: 30 } },
  { id: 'camescope', name: 'Caméscope 90', cat: V, p: { scanlines: 45, rgbShift: 30, saturation: -15, contrast: 10, grain: 25, blur: 1 } },
  { id: 'super8', name: 'Super 8', cat: V, p: { temperature: 30, grain: 40, vignette: 60, fade: 20, saturation: -10, contrast: 10, blur: 1.5 } },
  { id: 'sepia', name: 'Sépia', cat: V, p: { sepia: 85, contrast: 8, vignette: 30 } },
  { id: 'delave', name: 'Délavé', cat: V, p: { fade: 55, saturation: -30, contrast: -10 } },
  { id: 'argentique', name: 'Argentique', cat: V, p: { grain: 30, fade: 18, contrast: 12, saturation: -12, shadowAmt: 25, shadowColor: '#29434e' } },

  // ---------- noir & blanc ----------
  { id: 'nb', name: 'Noir & blanc', cat: B, p: { saturation: -100, contrast: 12 } },
  { id: 'nbfort', name: 'N&B contrasté', cat: B, p: { saturation: -100, contrast: 55, clarity: 25, vignette: 30 } },
  { id: 'nbdoux', name: 'N&B doux', cat: B, p: { saturation: -100, fade: 30, contrast: -10, bloom: 15 } },
  { id: 'selenium', name: 'Sélénium', cat: B, p: { saturation: -100, contrast: 18, duoAmt: 45, duo: ['#0f1a2e', '#dfe8f5'] } },
  { id: 'nbchaud', name: 'N&B chaud', cat: B, p: { saturation: -100, contrast: 15, duoAmt: 50, duo: ['#2a1a0e', '#f3e2c7'], grain: 15 } },

  // ---------- ambiance ----------
  { id: 'vif', name: 'Vif', cat: A, p: { saturation: 40, contrast: 15, brightness: 3 } },
  { id: 'pop', name: 'Pop', cat: A, p: { saturation: 70, contrast: 25, hue: -5, clarity: 10 } },
  { id: 'pastel', name: 'Pastel', cat: A, p: { fade: 35, saturation: -10, brightness: 10, contrast: -15, tint: 6 } },
  { id: 'ete', name: 'Été', cat: A, p: { temperature: 25, saturation: 25, brightness: 6, leak: 25, leakColor: '#ffb347' } },
  { id: 'automne', name: 'Automne', cat: A, p: { temperature: 30, hue: -4, saturation: 10, contrast: 10, shadowAmt: 30, shadowColor: '#4a2a12' } },
  { id: 'hiver', name: 'Hiver', cat: A, p: { temperature: -40, saturation: -20, brightness: 8, contrast: 6, highlightAmt: 30, highlightColor: '#e8f4ff' } },
  { id: 'neonnuit', name: 'Néon nuit', cat: A, p: { shadowAmt: 60, shadowColor: '#3a0ca3', highlightAmt: 40, highlightColor: '#ff4fd8', contrast: 20, saturation: 25, bloom: 20 } },
  { id: 'sunset', name: 'Coucher de soleil', cat: A, p: { temperature: 35, tint: 10, leak: 45, leakColor: '#ff7a3d', saturation: 15, vignette: 25 } },
  { id: 'tropical', name: 'Tropical', cat: A, p: { saturation: 45, hue: 6, temperature: 8, contrast: 12, clarity: 10 } },

  // ---------- créatif ----------
  { id: 'duobleurose', name: 'Duo bleu-rose', cat: K, p: { duoAmt: 90, duo: ['#1b1f6b', '#ff7ab6'], contrast: 10 } },
  { id: 'duojaune', name: 'Duo violet-jaune', cat: K, p: { duoAmt: 90, duo: ['#3c096c', '#ffd60a'], contrast: 12 } },
  { id: 'popart', name: 'Pop art', cat: K, p: { posterize: 5, saturation: 60, contrast: 25 } },
  { id: 'reve', name: 'Rêve', cat: K, p: { bloom: 60, brightness: 8, contrast: -15, saturation: 15, blur: 1 } },
  { id: 'vhs', name: 'VHS', cat: K, p: { scanlines: 60, rgbShift: 55, grain: 30, saturation: -25, fade: 15, blur: 1.5 } },
  { id: 'infrarouge', name: 'Infrarouge', cat: K, p: { hue: -40, saturation: 35, contrast: 15, highlightAmt: 40, highlightColor: '#ffb3e6' } },
  { id: 'glace', name: 'Glace', cat: K, p: { temperature: -70, saturation: -10, brightness: 10, clarity: 25, highlightAmt: 35, highlightColor: '#c9f2ff' } },
  { id: 'lueur', name: 'Lueur', cat: K, p: { bloom: 85, brightness: 4, contrast: 5 } },
];
