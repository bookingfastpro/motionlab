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
