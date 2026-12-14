#!/usr/bin/env bash
# Sur une machine de test éphémère, lancer le binaire Release sans serveur Metro.
set -euo pipefail
cd "$(dirname "$0")"
app=$(find dist/xcode/Build/Products/Release-iphonesimulator -maxdepth 1 -name '*.app' -print -quit)
test -s "$app/main.jsbundle"
bundle=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")
test "$bundle" = com.motionlab.editor.nativepreview
device=$(xcrun simctl list devices available -j | node -e '
  const {devices}=JSON.parse(require("fs").readFileSync(0,"utf8"))
  const phones=Object.entries(devices).filter(([os])=>os.includes(".iOS-"))
    .sort(([a],[b])=>b.localeCompare(a,"en",{numeric:true}))
    .flatMap(([,items])=>items).filter(d=>d.name.startsWith("iPhone")&&d.state==="Shutdown")
  process.stdout.write(phones[0]?.udid||"")
')
if [[ -z "$device" ]]; then
  echo "Aucun iPhone simulé disponible, démarrage non vérifié."
  exit 0
fi
echo "Démarrage du simulateur iPhone"
xcrun simctl boot "$device"
trap 'xcrun simctl shutdown "$device" || true' EXIT
xcrun simctl bootstatus "$device"
xcrun simctl install "$device" "$app"
data=$(xcrun simctl get_app_container "$device" "$bundle" data)
launch=$(xcrun simctl launch "$device" "$bundle")
pid=${launch##*: }
[[ "$pid" =~ ^[0-9]+$ ]]
for i in {1..12}; do
  sleep 1
  if ! kill -0 "$pid" 2>/dev/null; then
    echo "MotionLab a quitté au démarrage."
    xcrun simctl spawn "$device" log show --last 25s --style compact --predicate "processIdentifier == $pid" | tail -80
    exit 1
  fi
done
xcrun simctl io "$device" screenshot dist/accueil-ios.png
echo "MotionLab Native est resté ouvert pendant 12 secondes."
result="$data/Documents/motion-verify.txt"
for i in {1..120}; do
  if [[ -s "$result" ]]; then
    cat "$result"
    echo
    grep -q '^OK ' "$result"
    exit
  fi
  kill -0 "$pid"
  sleep 1
done
echo 'Délai dépassé lors du contrôle modèle + MP3 + export.'
exit 1
