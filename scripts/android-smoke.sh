#!/usr/bin/env bash
# Installs the test copy on the running emulator, answers the birth-year question, starts level 1,
# and prints small screenshots (base64 JPEG) and the app's log.
set -u
APP=com.acornrush.game
adb install -r android/app/build/outputs/apk/release/app-release.apk
adb logcat -c
adb shell am start -W -n "$APP/.MainActivity"
shot() {
  adb exec-out screencap -p > "$1.png"
  convert "$1.png" -resize 400x -quality 60 "$1.jpg"
  echo "=====$1 BEGIN"; base64 -w 0 "$1.jpg"; echo; echo "=====$1 END"
}
# Positions are for the 1080x2400 screen of the pixel_7 profile. The game never stops moving, so
# Android's own tool for finding buttons (uiautomator) gives up on it.
tap() { echo "tap $1"; adb shell input tap "$2" "$3"; }
sleep 30; shot start
# One tap opens the list and one tap picks a year and closes it. (A swipe would pick a year too.)
tap 'Choose a year' 540 1177; sleep 6
tap 'a year' 540 1512; sleep 5; shot years
tap Continue 540 1512; sleep 15; shot menu
tap Play 540 1354; sleep 10; shot level
adb shell input swipe 540 1500 540 2100 900; sleep 4; shot sliding
echo "===== APP LOG"
adb logcat -d | grep -E "Capacitor/Console|CapacitorCookies|AndroidRuntime|FATAL|Ads  |UserMessagingPlatform" | grep -v uiautomator | cut -c1-260 | tail -90
# The check fails if the game is no longer running.
adb shell pidof "$APP"
