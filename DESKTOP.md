# Export NVIDIA NVENC en local

Le serveur Vite de MotionLab lance FFmpeg sur la machine locale. Le navigateur
fournit les données du projet. Les originaux ne sont jamais modifiés.
Le moteur fonctionne avec les commandes de développement et de prévisualisation
Vite sur HTTP en boucle locale. Un déploiement statique seul utilise WebCodecs.

## Installation

Utiliser un pilote NVIDIA avec encodage HEVC et une distribution FFmpeg avec
`hevc_nvenc`. Sous Windows, placer `ffmpeg.exe` dans
`%LOCALAPPDATA%\MotionLab\nvenc` ou définir la variable `MOTIONLAB_FFMPEG`
avec le chemin absolu de l’exécutable avant de démarrer Vite. Aucun binaire
FFmpeg n’est inclus dans Git. Exemple avec un FFmpeg déjà installé dans le PATH :

```powershell
$env:MOTIONLAB_FFMPEG = (Get-Command ffmpeg.exe).Source
npm.cmd run dev -- --host 127.0.0.1
```

Dans Exporter, le sélecteur d’encodeur apparaît après un test local réel en
4K60. Automatique et H.265 utilisent NVENC dès que le test réussit. Choisir
Navigateur pour conserver le chemin WebCodecs. Un export engagé avec NVENC
signale ses erreurs sans changer de codec.

## Traitement

- Un plan MP4/MOV/M4V compatible plein cadre peut être rogné, recadré et
  étalonné avec une LUT 32³ par FFmpeg. Pour une source SDR, la sortie est
  un MP4 HEVC 8 bits 4:2:0 Rec.709 avec identifiant hvc1.
- Le compositeur web produit les images des autres montages (titres,
  transitions, superpositions, effets). Elles passent en PNG sans perte vers
  FFmpeg. Le temps de rendu de ces images reste distinct de l’encodage NVENC.
- Le mixage audio de MotionLab est fourni en WAV et encodé en AAC 192 kb/s.
- Prévoir de la place dans le dossier temporaire pour le rush en mode direct,
  le mixage et la sortie. Une seule tâche à la fois. Nettoyage à la fin,
  à l’annulation ou après deux minutes sans activité du client.

## Accélération des LUT

Pour les rushs directs, installer une version complète de FFmpeg avec Vulkan,
libplacebo et hevc_nvenc dans `%LOCALAPPDATA%\MotionLab\nvenc\full\ffmpeg.exe`
ou définir `MOTIONLAB_FFMPEG_VULKAN` sur cet exécutable. Conserver la version
standard pour le repli. La mention « LUT sur GPU » indique le traitement
Vulkan. Si cette voie échoue, MotionLab recommence avec le filtre CPU et
conserve NVENC pour l’encodage. Les plans centrés avec des marges noires
peuvent aussi utiliser cette voie. Pour les compositions, le navigateur
utilise WebGL 2 pour les LUT compatibles avant le transfert des images.

## Application Windows installable

MotionLab Windows utilise Electron en mode isolé. Le protocole local
`motionlab://studio/` sert les fichiers inclus et transmet les exports au
moteur natif sans démarrer de serveur HTTP. Les projets sont enregistrés
dans le profil de l’application, séparé du navigateur. Pour les transférer,
utiliser « Exporter ce projet (.motionlab) » dans le navigateur, puis
« Ouvrir un fichier » sur la page d’accueil Windows.

- Construire sous Windows avec Node et npm, depuis la racine du dépôt.
  Après `npm ci`, lancer `npm run windows:build`. Le script installe ses
  dépendances dans un dossier temporaire court pour NSIS et génère un
  installateur commun x64 et ARM64 dans `windows/release`.
- Pour le développement, lancer `npm run windows:setup` puis
  `npm run windows:dev` après chaque modification.
- Pour les PC x64 équipés d’une carte compatible, la commande « Outils →
  Accélération NVIDIA NVENC » vérifie le moteur déjà installé et propose
  le téléchargement de FFmpeg si nécessaire. L’archive est vérifiée par
  SHA-256 avant extraction. Les autres PC utilisent les encodeurs intégrés.
- Les fonctionnalités en ligne comme le catalogue de musique et le premier
  téléchargement de certains modèles IA nécessitent Internet.
- Pour la distribution publique, configurer un certificat de signature Windows.
  Le script ne publie rien et ne signe pas sans certificat configuré.
