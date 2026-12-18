#!/usr/bin/env bash
# Lancer sur macOS avec Xcode, CocoaPods, JDK et SDK Android. Aucun envoi.
set -euo pipefail
cd "$(dirname "$0")"
npm ci
# Le code partagé de ../src importe des paquets (qrcode-generator…) que Node
# cherche à partir de ../src : sans installation à la racine, on y pointe mobile/.
[[ -e ../node_modules ]] || ln -s mobile/node_modules ../node_modules
npm run typecheck
npm test
case "$1" in
  ios|testflight)
    if [[ "$1" == ios && "${MOTIONLAB_SMOKE:-}" == 1 ]]; then
      export EXPO_PUBLIC_IOS_SMOKE=1
    else
      unset EXPO_PUBLIC_IOS_SMOKE
    fi
    npx expo prebuild --platform ios --no-install
    (cd ios && pod install)
    if ! grep -q 'MotionEngineModule' ios/Pods/Target\ Support\ Files/Pods-*/ExpoModulesProvider.swift; then
      echo 'Le moteur MotionEngine est absent des modules Expo enregistrés.'
      exit 1
    fi
    if [[ "$1" == testflight ]]; then exit 0; fi
    workspace=$(find ios -maxdepth 1 -name '*.xcworkspace' -print -quit)
    scheme=$(basename "$workspace" .xcworkspace)
    xcodebuild -quiet -workspace "$workspace" -scheme "$scheme" -configuration Release \
      -destination 'generic/platform=iOS Simulator' -derivedDataPath dist/xcode \
      CODE_SIGNING_ALLOWED=NO build
    if [[ "${MOTIONLAB_SMOKE:-}" == 1 ]]; then
      bash smoke-ios.sh
    fi
    ;;
  android)
    npx expo prebuild --platform android --no-install
    (cd android && ./gradlew :app:assembleDebug -PreactNativeArchitectures=arm64-v8a)
    ;;
  *) exit 2 ;;
esac
