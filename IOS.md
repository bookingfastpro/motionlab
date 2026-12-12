# MotionLab sur iPhone : mise en route

L'app iOS est faite avec **Capacitor** : c'est la même app que la version web, dans une vraie app iOS. **Codemagic** la compile sur un Mac dans le cloud et l'envoie sur **TestFlight** à chaque `push` sur la branche `main`.

Il reste quelques étapes à faire toi-même, une seule fois, parce qu'elles passent par tes comptes Apple et Codemagic.

---

## 1. Choisir l'identifiant de l'app

C'est un nom unique au format `com.tonnom.motionlab`, qui ne pourra plus changer une fois l'app publiée.
Il est fixé à **`com.motionlab.editor`** (`com.motionlab.app` était déjà pris chez Apple). L'App ID et le profil App Store `motionlab_app_store` sont créés. Il est écrit à 3 endroits, qui doivent rester identiques :

- `capacitor.config.json` → `appId`
- `codemagic.yaml` → `bundle_identifier`
- `ios/App/App.xcodeproj/project.pbxproj` → `PRODUCT_BUNDLE_IDENTIFIER` (2 lignes)

## 2. Côté Apple

1. **developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → +** : crée un *App ID* avec ton identifiant. Aucune option spéciale n'est nécessaire.
2. **App Store Connect → Apps → + → Nouvelle app** : plateforme iOS, nom (par ex. *MotionLab – Montage vidéo*, car le nom doit être unique sur l'App Store), langue français, ton identifiant.
3. Dans la fiche de l'app → **Informations sur l'app**, note l'**Identifiant Apple**, un nombre à 10 chiffres. Il est déjà renseigné dans `codemagic.yaml` (`APP_STORE_APPLE_ID: 6846307711` — fiche « MotionLab – Montage vidéo »).
4. **App Store Connect → Utilisateurs et accès → Intégrations → Clés API App Store Connect → +** : rôle **App Manager**. Télécharge le fichier `.p8`, qui n'est téléchargeable qu'une seule fois, et note l'**Issuer ID** et le **Key ID**.

## 3. Côté Codemagic

1. **Mets le projet sur un dépôt Git** (GitHub, GitLab ou Bitbucket), puis ajoute-le dans Codemagic (**Add application**, type *Capacitor*, configuration par `codemagic.yaml`).
2. **Team settings → Team integrations → Developer Portal → Connect** : ajoute la clé API (Issuer ID, Key ID, fichier `.p8`). Déjà fait : la clé existante **« Hevogame account »** est utilisée (`app_store_connect:` dans `codemagic.yaml`).
3. **Team settings → codemagic.yaml settings → Code signing identities** :
   - onglet *iOS certificates* → **Generate certificate** (type *Apple Distribution*), avec la clé ajoutée juste avant ;
   - onglet *iOS provisioning profiles* → **Fetch profiles**. Il faut un profil *App Store* pour ton identifiant. S'il n'existe pas encore, crée-le sur developer.apple.com (*Profiles → + → App Store Connect*, avec le certificat généré), puis refais *Fetch profiles*.
4. Fais un `push` sur `main`, ou lance le workflow **MotionLab iOS vers TestFlight** à la main. La compilation prend environ 10 à 15 minutes.

## 4. Tester sur ton iPhone

1. App Store Connect → ton app → **TestFlight** : la build apparaît après le traitement par Apple, souvent 5 à 30 minutes.
2. Crée un groupe de **test interne**, ajoute-toi, et installe l'app **TestFlight** sur ton iPhone.
3. Chaque nouveau `push` sur `main` envoie automatiquement une nouvelle version, avec un numéro de build qui augmente tout seul.

---

## Ce que l'app iOS fait en plus de la version web

- **Export enregistré directement dans Photos**, puis bouton **Partager** (TikTok, Instagram, Messages, AirDrop…).
- **Projet `.motionlab`** envoyé par la feuille Partager (Fichiers, iCloud, AirDrop).
- **Vibrations** : couper, supprimer, dupliquer, aimantation sur la timeline, fin d'export.
- **Écran maintenu allumé** pendant l'export.
- **Ressenti natif** : pas de zoom accidentel, pas de rebond de page, pas de menu « Copier » sur les boutons, encoche et barre d'accueil respectées.
- Icône, écran de démarrage, iPhone en portrait (iPad dans tous les sens), iOS 17 minimum.

## À savoir

- Tes projets de la version web ne sont **pas** dans l'app : chaque version a son propre stockage. Pour en transférer un, exporte-le en `.motionlab` sur l'ordinateur, envoie-le sur l'iPhone (AirDrop, iCloud), puis importe-le dans l'app.
- Les fonctions d'IA (sous-titres, voix, détourage) téléchargent leurs modèles au premier usage : il faut une connexion internet ce jour-là.
- Commandes utiles sur un Mac (facultatif) : `npm run ios:sync` puis `npm run ios:open` pour ouvrir le projet dans Xcode.
