# Plays one round of the built app on the Android emulator or the iPhone simulator and keeps a picture of every step:
# start, say how he feels, one statement, close the app hard, and everything is still there.
# It taps by position. The usual test tools wait for a screen that stands still, and his world never does.
set -eu
mkdir -p shots
app=net.yeoux.gratitudestreak
if [ "$1" = android ]; then
  # A machine without a graphics card freezes on a big screen, so it gets the same one with a quarter of the dots
  adb() { timeout -k 5 90 "$ANDROID_HOME/platform-tools/adb" "$@"; }
  adb shell wm size 540x1200; adb shell wm density 210; sleep 5
  # Android counts in pixels, this script in points
  size=$(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1)
  dense=$(adb shell wm density | grep -oE '[0-9]+' | tail -1)
  wide=$((${size%x*} * 160 / dense)) high=$((${size#*x} * 160 / dense)) foot=24
  adb install -r android/app/build/outputs/apk/release/app-release.apk
  begin() { adb shell am start -W -n $app/.MainActivity; }
  stop() { adb shell am force-stop $app; }
  tap() { adb shell input tap $(($1 * dense / 160)) $(($2 * dense / 160)); }
  say() { adb shell input text "$(echo "$1" | sed 's/ /%s/g')"; }
  enter() { adb shell input keyevent 66; }
  look() { adb exec-out screencap -p > "shots/$1.png"; }
  alive() { adb shell pidof $app > /dev/null; }
  trap 'adb logcat -d | grep -iE "capacitor|chromium|AndroidRuntime" | tail -300 > shots/log.txt || true' EXIT
else
  id=$(xcrun simctl list devices available | grep -E 'iPhone [0-9]+ \(' | tail -1 | grep -oE '[0-9A-F-]{36}')
  defaults write com.apple.iphonesimulator ConnectHardwareKeyboard -bool false
  xcrun simctl boot "$id"
  xcrun simctl bootstatus "$id" -b | tail -1
  xcrun simctl install "$id" build/Build/Products/Release-iphonesimulator/App.app
  wide=402 high=874 foot=34
  begin() { xcrun simctl launch "$id" $app; }
  stop() { xcrun simctl terminate "$id" $app; }
  tap() { idb ui tap "$1" "$2" --udid "$id"; }
  say() { idb ui text "$1" --udid "$id"; }
  enter() { idb ui key 40 --udid "$id"; }
  look() { xcrun simctl io "$id" screenshot "shots/$1.png" > /dev/null 2>&1; }
  alive() { xcrun simctl spawn "$id" launchctl list | grep -q $app; }
fi
# The simulator has no graphics card here, so some taps take minutes
step() { sleep "$2"; look "$1"; alive || { echo "the app is gone at $1"; exit 1; }; echo "$1"; }

begin; step 1-home 25
tap 100 280; step 2-feeling 6
# The first arrow only shows where he is, the next ones move
keys=$((high - foot - 33))
tap 51 $keys; sleep 1; tap 51 $keys; sleep 1; tap 51 $keys; step 3-picked 3
tap $((wide * 7 / 10)) $keys; step 4-climb 5
tap 120 $((high - foot - 22)); step 5-keyboard 4
say "warm tea in the morning"; step 6-typed 2
enter; step 7-leapt 8
stop; sleep 2
begin; step 8-again 20
