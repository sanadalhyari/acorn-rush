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
# Taps the middle of the first thing on screen whose text matches; says so when there is none.
tap() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  local at
  at=$(adb exec-out cat /sdcard/ui.xml | python3 -c '
import re, sys
for node in re.findall(r"<node [^>]*>", sys.stdin.read()):
    text = re.search(r" text=\"([^\"]*)\"", node)
    box = re.search(r"bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", node)
    if text and box and re.search(sys.argv[1], text[1]):
        a, b, c, d = map(int, box.groups())
        print((a + c) // 2, (b + d) // 2)
        break' "$1")
  if [ -n "$at" ]; then echo "tap $1 at $at"; adb shell input tap $at; else echo "NOT FOUND: $1"; fi
}
sleep 30; shot start
tap 'Choose a year'; sleep 3
for _ in 1 2 3 4; do adb shell input swipe 540 1700 540 700 200; sleep 1; done
sleep 1; shot years
tap '^(19[5-9][0-9]|200[0-5])$'; sleep 2
tap '^Continue$'; sleep 12; shot menu
tap '^(Play|Start|Slide|Let)'; sleep 6; shot level
adb shell input swipe 540 1500 540 2100 900; sleep 4; shot sliding
echo "===== APP LOG"
adb logcat -d | grep -E "Capacitor/Console|CapacitorCookies|AndroidRuntime|FATAL|Ads  |UserMessagingPlatform|CdvPurchase" | cut -c1-260 | tail -90
# The check fails if the game is no longer running.
adb shell pidof "$APP"
