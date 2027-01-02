# Installs the built app on the emulator or the simulator, plays flow.yaml and keeps the pictures
set -eu
mkdir -p shots
out=$PWD/shots
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=180000
if [ "$1" = android ]; then
  adb install -r android/app/build/outputs/apk/release/app-release.apk
  look() { adb exec-out screencap -p > "$1"; }
  end() { adb logcat -d | grep -iE 'capacitor|chromium|AndroidRuntime' | tail -200 > "$out/log.txt" || true; }
else
  id=$(xcrun simctl list devices available | grep -E 'iPhone [0-9]+ \(' | tail -1 | grep -oE '[0-9A-F-]{36}')
  xcrun simctl boot "$id"
  xcrun simctl bootstatus "$id" -b
  xcrun simctl install "$id" build/Build/Products/Release-iphonesimulator/App.app
  look() { xcrun simctl io "$id" screenshot "$1" > /dev/null 2>&1; }
  end() { :; }
  # How it starts by itself, before the test tool touches it
  xcrun simctl launch "$id" net.yeoux.gratitudestreak
  for n in 1 2 3; do sleep 12; look "$out/start-$n.png"; done
fi
trap end EXIT
cd shots
maestro test --debug-output debug ../flow.yaml &
round=$!
# The test tool can hang on a world that never stands still, so it gets ten minutes, and a picture every 20 seconds shows how far it came
for n in $(seq -w 1 30); do
  sleep 20
  kill -0 $round 2> /dev/null || break
  look "$out/time-$n.png" || true
done
if kill -0 $round 2> /dev/null; then echo "the round got stuck"; pkill -9 -f maestro || true; exit 1; fi
wait $round
