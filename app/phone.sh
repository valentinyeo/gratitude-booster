# Installs the built app on the emulator or the simulator, plays flow.yaml and keeps the pictures
set -eu
mkdir -p shots
out=$PWD/shots
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=180000
if [ "$1" = android ]; then
  adb install -r android/app/build/outputs/apk/release/app-release.apk
  end() { adb logcat -d | grep -iE 'capacitor|chromium|AndroidRuntime' | tail -200 > "$out/log.txt" || true; }
else
  id=$(xcrun simctl list devices available | grep -E 'iPhone [0-9]+ \(' | tail -1 | grep -oE '[0-9A-F-]{36}')
  xcrun simctl boot "$id"
  xcrun simctl bootstatus "$id" -b
  xcrun simctl install "$id" build/Build/Products/Release-iphonesimulator/App.app
  end() { xcrun simctl spawn "$id" log show --last 5m --predicate 'process == "App"' --style compact | tail -200 > "$out/log.txt" || true; }
fi
trap end EXIT
cd shots
maestro test --debug-output debug ../flow.yaml
