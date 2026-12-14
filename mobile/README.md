# MotionLab pour iPhone et Android

Cette version de développement est installée séparément sous `com.motionlab.editor.nativepreview`. Le projet web et son application Capacitor restent indépendants. L’interface React Native utilise des vues système. Les images du montage restent dans AVFoundation et Core Image sur iOS, ou dans Media3 sur Android. La tête de lecture suit l’horloge du lecteur.

## Vérification

Depuis ce dossier, avec Node 24, exécuter `npm ci`, `npm run typecheck`, `npm test` puis `npx expo export --platform all`. La dernière commande produit le code Hermes. Elle ne vérifie ni Swift ni Kotlin.

- Sur Mac avec Xcode et CocoaPods, lancer `bash check-native.sh ios` pour compiler la version Release du simulateur sans publication.
- Avec le JDK et le SDK Android, lancer `bash check-native.sh android` pour compiler l’APK de débogage.
- Utiliser `npm run ios` ou `npm run android` pour développer avec le module local. Expo Go ne le contient pas.
- Les dossiers ios et android générés dans ce dossier ne sont pas versionnés. Le code à modifier se trouve dans modules/engine. Après modification du compositeur iOS historique, relancer `node sync.mjs`. Le script de post-installation extrait la composition et la génération du support vidéo de l’application historique. Il s’arrête si les délimiteurs ne sont plus présents.

## Reprendre un montage

Exporter un fichier .motionlab depuis l’éditeur actuel puis l’ouvrir depuis l’accueil natif. L’import crée une copie avec ses propres médias. Conserver l’original. Les applications n’ont pas accès au même stockage. Les fichiers d’archive doivent contenir tous les médias. L’export du projet reste proposé quand l’export MP4 est désactivé pour des effets incompatibles.

## Recette sur appareil

1. Ajouter trois vidéos en 60 i/s dont une verticale, une photo et un MP3 plus long. Vérifier la rotation, les limites des clips et la synchronisation du son, y compris sur la fin audio seule.
2. Couper les trois premières secondes, annuler, rétablir, déplacer un clip, séparer sa piste son et régler le volume. Parcourir plusieurs raccords rapidement puis relancer la lecture.
3. Vérifier le retour après verrouillage et après arrêt complet. Comparer les temps d’ouverture, la mémoire et les images perdues avec l’éditeur actuel.
4. Sur iPhone, remplacer un fondu par une poussée, ajouter un modèle muet puis le délier. Sur Android, comparer les superpositions, vérifier les six raccords pris en charge puis ouvrir un projet avec une transition incompatible.
5. Pour les compositions compatibles, comparer les MP4 720p et 1080p avec l’aperçu au début, aux coupes et à la fin. Réouvrir une copie du fichier .motionlab dans un environnement de test.

## Périmètre

Le portage reste en validation. Les 60 modèles utilisent les calques du projet web. Les titres, sous-titres et éléments passent par un adaptateur Skia sans DOM. La préparation des animations écrit des PNG en cache à 24 images par seconde, avec une limite de 60 secondes par texte dynamique. Les intitulés simples sont mis en cache en une seule image. Le modèle typographique emploie une graisse par famille. Les couleurs, les styles typographiques et les animations peuvent encore différer du navigateur.

Sur iPhone, le lecteur prépare des copies vidéo au-delà de 1 280 pixels et conserve les originaux pour l’export. Le mode de travail utilise AVFoundation et le compositeur Core Image extrait au moment de l’installation. La transcription télécharge Whisper Tiny multilingue et le dérush utilise Silero via whisper.rn. L’analyse se fait localement. Le traitement vocal utilise du PCM mono. Mesurer la mémoire sur les longs fichiers avant la diffusion.

L’export iOS utilise AVAssetReader et AVAssetWriter pour les sorties 720p, 1080p, 1440p et 4K (grand côté plafonné à 3840 px). Les cadences proposées sont 24, 25, 30, 50, 60 et 120 i/s. Le débit cible est automatique ou réglable entre 1 et 120 Mb/s. La compatibilité et le temps de rendu dépendent de l’appareil, en particulier en 4K et à 120 i/s. Le simulateur contrôle une sortie 720p à 24 i/s à partir de deux images dans un modèle avec un MP3, si un appareil virtuel est disponible.

Pour valider les panneaux sur iPhone, ouvrir Médias, sélectionner deux vignettes dans l’ordre inverse, puis annuler et recommencer. Vérifier également l’annulation de Photos et Fichiers. Dans Modèles, mélanger un média du projet et une photo importée. Dans Son, démarrer une écoute, changer de titre et ajouter un bruitage. Contrôler que la préécoute s’arrête. Appliquer un filtre puis une animation, rouvrir le projet et comparer le résultat exporté.

Les transitions hors de la liste de compatibilité, le détourage IA, la création de stabilisations, certains effets audio, les portraits des éléments et le rendu complet des styles restent à valider ou à porter. Les avertissements ne garantissent pas la fidélité de tous les anciens montages. Android reste une seconde étape, notamment pour l’audio et la composition multicouche.

Les trois workflows natifs sont manuels. Les tests simulateur et Android ne publient aucun binaire. Le simulateur tente aussi de lancer l’app et de capturer son accueil si un iPhone virtuel est disponible. La cible native propose 24 transitions sur iOS.

Le workflow TestFlight interne de la branche codex/native-mobile utilise la fiche com.motionlab.editor pour la version 1.1.0. Son installation remplace l’application historique sur l’iPhone. Avant la mise à jour, sauvegarder les projets dans Fichiers au format .motionlab. La nouvelle bibliothèque ne lit pas directement les données IndexedDB. Ne pas désinstaller l’app. Le workflow de l’éditeur historique conserve sa branche main.
