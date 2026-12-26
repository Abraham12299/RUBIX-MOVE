#!/bin/sh
# Builds RUBIX-MOVE.apk from ../site. Needs: aapt apksigner dalvik-exchange zipalign libandroid-23-java and a JDK.
set -e; cd "$(dirname "$0")"; J=/usr/lib/android-sdk/platforms/android-23/android.jar; rm -rf out; mkdir -p out/cls out/assets/www
cp -r ../site/. out/assets/www/; rm -f out/assets/www/README.md out/assets/www/*.apk
javac -nowarn --release 8 -cp $J -d out/cls src/studio/rubix/move/*.java 2>&1 | grep -v -i 'warning\|note\|picked' || true
aapt package -f -M AndroidManifest.xml -S res -A out/assets -I $J -F out/a.apk -0 arsc
dalvik-exchange --dex --output=out/classes.dex out/cls; (cd out && aapt add a.apk classes.dex >/dev/null)
zipalign -f 4 out/a.apk out/b.apk; apksigner sign --ks "$KEY" --ks-pass "pass:$KEYPASS" --out ../RUBIX-MOVE.apk out/b.apk
