// Montage automatique : types de vidéos (structure du récit) et styles (rythme, habillage).
// Un style remplit tout ce que Claude ne précise pas dans son plan.
// plan : durée conseillée d'un plan (s) ; transitions : appliquées seulement entre plans sans parole.
const style = (id, nom, pour, o) => ({ id, nom, pour, ...o });

export const STYLES = [
  style('reseaux', 'Réseaux percutant', 'conseil face caméra, astuce, accroche forte', {
    plan: [1.2, 3.5], transitions: ['punch', 'whipLeft', 'zoomBlur'], dur: 0.3, filtre: ['clarte', 45],
    sousTitres: 'TikTok', accroche: 'Accroche', titre: 'Bloc révélateur', appel: 'Lien en bio',
    motion: ['kArrow', 'kCircle', 'kDigits', 'kFollow'], musiques: ['Chill Beat', 'Funkeriffic', 'Groovin', 'Backbeat'],
    couleurs: ['#ffd54a', '#ff4d6d', '#ffffff', '#15131d'], mouvements: ['punch', 'fixe'], sons: ['fx-02', 'fx-14'] }),
  style('premium', 'Premium épuré', 'produit haut de gamme, marque, immobilier, beauté', {
    plan: [2, 4.5], transitions: ['fade', 'wipeSoft', 'blur'], dur: 0.6, filtre: ['cinedoux', 55],
    sousTitres: 'Discret', accroche: 'Reflet premium', titre: 'Élégant', appel: 'Minimal',
    motion: ['kLine', 'kGlass', 'kMask'], musiques: ['Electro Softie', 'Light and Lush', 'Inspiration', 'Chill Soft'],
    couleurs: ['#e9d3a6', '#8b7355', '#ffffff', '#14120f'], mouvements: ['zoomAvant', 'gauche', 'zoomArriere'], sons: ['fx-07', null] }),
  style('cinema', 'Cinématique', 'voyage, paysage, mariage, histoire', {
    plan: [2.5, 5], transitions: ['fade', 'black', 'leak'], dur: 0.8, filtre: ['tealorange', 60],
    sousTitres: 'Jaune cinéma', accroche: 'Cinéma', titre: 'Cinéma', appel: 'Générique',
    motion: ['kLine', 'kPin', 'kMask'], musiques: ['Inventing Flight', 'Horizon Flare', 'Emotional Blockbuster 2', 'Dreams of Vain'],
    couleurs: ['#f2c879', '#5fb6c4', '#ffffff', '#0d1218'], mouvements: ['zoomAvant', 'droite', 'zoomArriere'], sons: ['fx-07', 'fx-17'] }),
  style('promo', 'Promo énergique', 'offre, soldes, lancement, boutique', {
    plan: [0.8, 2.2], transitions: ['md-volt', 'zoomBlur', 'whipLeft', 'md-diamonds'], dur: 0.4, filtre: ['pop', 45],
    sousTitres: 'Punch vert', accroche: 'Impact', titre: 'Éclat promo', appel: 'Étiquette de prix',
    motion: ['kSwing', 'kStampS', 'kPush', 'kExtrude', 'kCoupon'], musiques: ['Energizing', 'City Sunshine', 'Motions', 'Funky Energy Loop'],
    couleurs: ['#ff4b3e', '#ffd23e', '#ffffff', '#1a1022'], mouvements: ['punch', 'zoomAvant', 'zoomArriere'], sons: ['fx-03', 'fx-17'] }),
  style('tuto', 'Tutoriel clair', 'explication, recette, étapes, démonstration', {
    plan: [2, 5], transitions: ['slideLeft', 'coverLeft'], dur: 0.4, filtre: ['lumineux', 40],
    sousTitres: 'Pastille', accroche: 'Étape par étape', titre: 'Encadré info', appel: 'Lien en bio',
    motion: ['kSteps', 'kArrow', 'kCallout', 'kCircle'], musiques: ['From Page to Practice', 'Happy Whistling Ukulele', 'Advertime', 'Ukulele Song'],
    couleurs: ['#5b8cff', '#ffc857', '#ffffff', '#172038'], mouvements: ['zoomAvant', 'fixe'], sons: ['fx-07', 'fx-22'] }),
  style('gourmand', 'Gourmand', 'restaurant, cuisine, artisan de bouche', {
    plan: [1, 2.8], transitions: ['whipUp', 'zoom', 'fade'], dur: 0.4, filtre: ['kodak', 50],
    sousTitres: 'Capsule lilas', accroche: 'Fait maison', titre: 'Coup de pinceau', appel: 'Écusson',
    motion: ['kRibbon', 'kStars', 'kPin'], musiques: ['Funshine', 'Le Baguette', 'Pina Colada', 'Martini Sunset'],
    couleurs: ['#ffb347', '#c4472d', '#fff6e6', '#2a1510'], mouvements: ['zoomAvant', 'gauche', 'droite'], sons: ['fx-05', 'fx-18'] }),
  style('sport', 'Sport intense', 'sport, salle, moto, jet-ski, action', {
    plan: [0.5, 1.8], transitions: ['shake', 'whipLeft', 'glitch', 'punch'], dur: 0.3, filtre: ['blockbuster', 60],
    sousTitres: 'Un mot percutant', accroche: 'Diagonale sport', titre: 'Énergie', appel: 'Impact',
    motion: ['kSlice', 'kEcho', 'kDigits', 'kTrophy'], musiques: ['Limit 70', 'Action Strike', 'Epic Blockbuster 2', 'Rush'],
    couleurs: ['#e9ff57', '#ff551c', '#ffffff', '#14151c'], mouvements: ['punch', 'zoomAvant', 'droite'], sons: ['fx-10', 'fx-14'] }),
  style('souvenir', 'Souvenir tendre', 'famille, anniversaire, bébé, hommage', {
    plan: [2.5, 4.5], transitions: ['fade', 'dissolve', 'leak'], dur: 0.8, filtre: ['peche', 45],
    sousTitres: 'Dégradé lilas', accroche: 'Manuscrit', titre: 'Poésie', appel: 'Manuscrit',
    motion: ['kUnder', 'kBalloons', 'kEnvelope'], musiques: ['Lovely Piano Song', 'Nostalgic Piano', 'Emotional Piano', 'Romantic Inspiration'],
    couleurs: ['#ffc6b3', '#b98ac9', '#fffaf4', '#3a2530'], mouvements: ['zoomAvant', 'zoomArriere'], sons: [null, null] }),
  style('tech', 'Tech et appli', 'application, logiciel, start-up, démonstration d’écran', {
    plan: [1.5, 3.5], transitions: ['md-bracket', 'slideUp', 'zoom'], dur: 0.45, filtre: ['clarte', 35],
    sousTitres: 'Néon karaoké', accroche: 'Techno douce', titre: 'Bloc vertical', appel: 'Bloc pop',
    motion: ['kBrowser', 'kCurve', 'kDonut', 'kLayers', 'kSearch'], musiques: ['Tech Talk', 'Circuit', 'Chronos', 'Arpent'],
    couleurs: ['#7af0ff', '#7c5cff', '#ffffff', '#0c1024'], mouvements: ['zoomAvant', 'fixe'], sons: ['fx-32', 'fx-24'] }),
  style('retro', 'Rétro', 'vintage, musique, mode, humour nostalgique', {
    plan: [1.2, 3], transitions: ['tv', 'burn', 'md-reel'], dur: 0.45, filtre: ['super8', 60],
    sousTitres: 'Ombre rose', accroche: 'Bandes rétro', titre: 'VHS', appel: 'Disco',
    motion: ['kVhs', 'kSynth', 'kReel', 'kNeon'], musiques: ['Electronic Q 80s Incarnate', 'Downtown Boogie', '80s Smooth Rocker', 'Soundtrack From the Starcourt Mall'],
    couleurs: ['#ff8f5a', '#35c2c9', '#fff1d8', '#2b1633'], mouvements: ['zoomAvant', 'fixe'], sons: ['fx-37', 'fx-16'] }),
  style('pro', 'Entreprise crédible', 'service, témoignage, recrutement, bilan', {
    plan: [2, 4.5], transitions: ['wipe', 'fade', 'md-tide'], dur: 0.5, filtre: ['naturel', 40],
    sousTitres: 'Bandeau', accroche: 'Double bloc', titre: 'Présentation', appel: 'Encadré info',
    motion: ['kSlab', 'kLine', 'kBars', 'kDonut', 'kStars'], musiques: ['Inspiration', 'From Page to Practice', 'Motions', 'Advertime'],
    couleurs: ['#3f7cff', '#19c5a4', '#ffffff', '#101a2e'], mouvements: ['zoomAvant', 'fixe', 'gauche'], sons: ['fx-07', null] }),
  style('fun', 'Fun et coloré', 'humour, réaction, vlog, enfants, animaux', {
    plan: [0.9, 2.5], transitions: ['bounce', 'md-sun', 'star', 'spin'], dur: 0.4, filtre: ['vif', 45],
    sousTitres: 'Comic pop', accroche: 'Bulle de BD', titre: 'Lettres dansantes', appel: 'Autocollant',
    motion: ['kDrop', 'kRays', 'kConfetti', 'kLike'], musiques: ['Happy Whistling Ukulele', 'Silly Boy', 'Spring Chicken', 'Funshine'],
    couleurs: ['#ff7ac6', '#ffe14d', '#ffffff', '#2b1a4f'], mouvements: ['punch', 'zoomAvant'], sons: ['fx-28', 'fx-18'] }),
];

export const TYPES = [
  { id: 'conseil', nom: 'Conseil ou avis face caméra', indices: 'une personne parle à la caméra, donne un avis ou une astuce',
    styles: ['reseaux', 'pro'], duree: [20, 60], structure: 'Accroche (la phrase la plus forte, 0–2 s) → problème → 1 à 3 idées, un motion design par idée → conclusion → appel à l’action' },
  { id: 'produit', nom: 'Présentation de produit', indices: 'objet filmé sous plusieurs angles, gros plans, emballage',
    styles: ['premium', 'promo', 'tech'], duree: [12, 30], structure: 'Plan le plus désirable → bénéfice principal → 2 ou 3 détails en gros plan avec légende → produit utilisé → nom, prix ou lien' },
  { id: 'offre', nom: 'Promotion ou offre', indices: 'prix, remise, date limite, boutique',
    styles: ['promo'], duree: [10, 20], structure: 'Offre annoncée en moins de 2 s → produits enchaînés sur la musique → conditions et date → où acheter' },
  { id: 'lieu', nom: 'Lieu, voyage ou immobilier', indices: 'paysages, pièces, drone, façade',
    styles: ['cinema', 'premium'], duree: [15, 45], structure: 'Image la plus spectaculaire → situation du lieu → découverte du large au détail → moment fort → nom du lieu' },
  { id: 'cuisine', nom: 'Restaurant ou recette', indices: 'plats, ingrédients, gestes de cuisine',
    styles: ['gourmand', 'tuto'], duree: [12, 45], structure: 'Résultat final appétissant → gestes rapides et gros plans → étapes courtes → plat servi → adresse ou recette' },
  { id: 'tutoriel', nom: 'Tutoriel ou démonstration', indices: 'étapes, mains, écran, explication',
    styles: ['tuto', 'tech'], duree: [20, 60], structure: 'Résultat obtenu → « voici comment » → étapes numérotées → piège à éviter → récapitulatif' },
  { id: 'action', nom: 'Sport et action', indices: 'mouvement, vitesse, effort',
    styles: ['sport'], duree: [10, 30], structure: 'Impact immédiat → montée en intensité, plans de plus en plus courts → ralenti sur le moment clé → signature' },
  { id: 'evenement', nom: 'Événement ou souvenir', indices: 'groupe, fête, cérémonie, famille',
    styles: ['souvenir', 'cinema', 'fun'], duree: [20, 60], structure: 'Émotion forte → arrivée et préparatifs → moments clés dans l’ordre → point culminant → image de fin' },
  { id: 'temoignage', nom: 'Témoignage ou interview', indices: 'une personne raconte, question et réponse',
    styles: ['pro', 'reseaux'], duree: [20, 60], structure: 'Résultat ou phrase choc → qui parle (bandeau nom) → avant → ce qui a changé → recommandation' },
  { id: 'humour', nom: 'Humour, vlog ou réaction', indices: 'gag, animal, quotidien, réaction',
    styles: ['fun', 'retro', 'reseaux'], duree: [10, 40], structure: 'Situation intrigante → montée → chute, avec un temps d’arrêt → réaction' },
];

export const METHODE = [
  'Regarde TOUS les médias (voir_media), écoute ceux qui contiennent de la parole (ecouter_media), puis décide le type de vidéo et le style. N’invente jamais un prix, un nom, un chiffre ou une promesse absents des médias ou des consignes : demande-le, ou n’en parle pas.',
  'Dérush : écarte les plans flous, sombres, ratés ou redondants. Pour la parole, garde la meilleure prise (souvent la dernière), retire hésitations et répétitions, et mets « serrer » pour couper les silences.',
  'Les 2 premières secondes décident de tout : commence par l’image ou la phrase la plus forte, jamais par « bonjour ».',
  'Une idée par plan. Varie les valeurs de plan. Musique calée (caleRythme) quand il n’y a pas de parole.',
  'Motion design : au moins un tous les 6 à 8 s, lié à ce qui est dit ou montré à cet instant (utilise « mot » pour le déclencher sur le mot prononcé). Sers-toi du catalogue pour les besoins courants et de « scenes » pour dessiner du sur mesure au sujet : logo stylisé, schéma, trajet, comparaison, chiffre illustré.',
  'Même palette et mêmes polices du début à la fin. Un seul texte important à la fois, 6 mots au plus. Ne couvre ni les visages ni les sous-titres. Sur une image claire ou chargée, prends un modèle avec un fond (role « info », bulle, pastille).',
  'Après « monter », appelle toujours regarder_montage, corrige ce qui gêne avec retoucher (texte coupé, visage caché, vide, répétition), puis regarde à nouveau. Deux ou trois passes suffisent.',
  'Termine en résumant tes choix en quelques phrases. L’utilisateur vérifie, ajuste sur la timeline et exporte lui-même depuis MotionLab.',
];
