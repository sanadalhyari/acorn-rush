#!/usr/bin/env bash
# Installs the test copy on the running emulator, opens it, and prints its log and a small screenshot.
set -u
APP=com.acornrush.game
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb logcat -c
adb shell am start -W -n "$APP/.MainActivity"
shot() {
  adb exec-out screencap -p > "$1.png"
  convert "$1.png" -resize 400x -quality 60 "$1.jpg"
  echo "=====$1 BEGIN"; base64 -w 0 "$1.jpg"; echo; echo "=====$1 END"
}
sleep 25; shot start
sleep 35; shot later
echo "===== APP LOG"
adb logcat -d | grep -E "Capacitor|chromium|AndroidRuntime|FATAL|Ads|Billing" | cut -c1-300 | tail -120
# The check fails if the game is no longer running.
adb shell pidof "$APP"
