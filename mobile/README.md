# MotionLab pour iPhone et Android

Cette version de développement est installée séparément sous `com.motionlab.editor.nativepreview`. Le projet web et son application Capacitor restent indépendants. L’interface React Native utilise des vues système. Les images du montage restent dans AVFoundation et Core Image sur iOS, ou dans Media3 sur Android. La tête de lecture suit l’horloge du lecteur.

## Vérification

Depuis ce dossier, avec Node 24, exécuter `npm ci`, `npm run typecheck`, `npm test` puis `npx expo export --platform all`. La dernière commande produit le code Hermes. Elle ne vérifie ni Swift ni Kotlin.

- Sur Mac avec Xcode et CocoaPods, lancer `bash check-native.sh ios` pour compiler le simulateur sans publication.
- Avec le JDK et le SDK Android, lancer `bash check-native.sh android` pour compiler l’APK de débogage.
- Utiliser `npm run ios` ou `npm run android` pour développer avec le module local. Expo Go ne le contient pas.
- Les dossiers ios et android générés dans ce dossier ne sont pas versionnés. Le code à modifier se trouve dans modules/engine. Après modification du compositeur iOS historique, relancer `node sync.mjs`. Le script de post-installation extrait la composition et la génération du support vidéo de l’application historique. Il s’arrête si les délimiteurs ne sont plus présents.

## Reprendre un montage

Exporter un fichier .motionlab depuis l’éditeur actuel puis l’ouvrir depuis l’accueil natif. L’import crée une copie avec ses propres médias. Conserver l’original. Les applications n’ont pas accès au même stockage. Les fichiers d’archive doivent contenir tous les médias. L’export du projet reste proposé quand l’export MP4 est désactivé pour des effets incompatibles.

## Recette sur appareil

1. Ajouter trois vidéos en 60 i/s dont une verticale, une photo et un MP3 plus long. Vérifier la rotation, les limites des clips et la synchronisation du son, y compris sur la fin audio seule.
2. Couper les trois premières secondes, annuler, rétablir, déplacer un clip, séparer sa piste son et régler le volume. Parcourir plusieurs raccords rapidement puis relancer la lecture.
3. Vérifier le retour après verrouillage et après arrêt complet. Comparer les temps d’ouverture, la mémoire et les images perdues avec l’éditeur actuel.
4. Sur iPhone, remplacer un fondu par une poussée, ajouter un modèle muet puis le délier. Sur Android, ouvrir une copie de ce montage et vérifier l’avertissement de compatibilité.
5. Pour les compositions compatibles, comparer les MP4 720p et 1080p avec l’aperçu au début, aux coupes et à la fin. Réouvrir une copie du fichier .motionlab dans un environnement de test.

## Périmètre

Le portage est partiel. Les transitions et modèles multicouches ne sont actuellement proposés que sur iOS. Les rendus typographiques avancés, le dérush vocal, la transcription, les gestes complexes, le traitement audio avancé, le cache des copies de travail, la gestion de l’export long et le catalogue complet d’effets restent à porter et à valider. Les effets incompatibles connus déclenchent un avertissement. Cette détection ne garantit pas la fidélité de tous les anciens montages.
