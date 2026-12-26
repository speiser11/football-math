#!/usr/bin/env bash
# Builds the Football Math Android / Fire tablet app: android/build.sh  ->  app/football-math.apk
# Needs: a JDK (javac, keytool), and the Android SDK with "build-tools;35.0.0" and "platforms;android-34"
#   (ANDROID_HOME, default /root/android/sdk). Install with:
#   sdkmanager --sdk_root=$ANDROID_HOME "build-tools;35.0.0" "platforms;android-34"
# Signing key: FM_KEYSTORE (default ~/football-math-release.jks), password in FM_KEYPASS.
#   Every update of the app MUST be signed with the same key, or Android refuses to install it over the old one.
#   The key is NOT in the repo (Scott keeps it). Without it, a new APK means uninstall + reinstall (progress
#   is lost unless restored with the backup code).
set -euo pipefail
cd "$(dirname "$0")"
ROOT=..
SDK=${ANDROID_HOME:-/root/android/sdk}
BT=$SDK/build-tools/35.0.0
JAR=$SDK/platforms/android-34/android.jar
KS=${FM_KEYSTORE:-$HOME/football-math-release.jks}
: "${FM_KEYPASS:?set FM_KEYPASS to the keystore password}"
OUT=build
rm -rf $OUT && mkdir -p $OUT/assets/www $OUT/classes $OUT/res/mipmap-xxxhdpi $OUT/res/mipmap-xhdpi

# 1. game files (same files the website serves)
cp $ROOT/index.html $ROOT/manifest.json $ROOT/icon-*.png $OUT/assets/www/
cp -r $ROOT/css $ROOT/js $ROOT/snd $OUT/assets/www/

# 2. fonts, built in so they work offline (Google Fonts, SIL Open Font License)
mkdir -p $OUT/assets/www/fonts
FONT_CSS_URL=$(grep -o 'https://fonts.googleapis.com/css2[^"]*' $ROOT/index.html | sed 's/&amp;/\&/g')
UA='Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
curl -sSf -A "$UA" "$FONT_CSS_URL" -o $OUT/fonts.css
i=0
for u in $(grep -o 'https://fonts.gstatic.com/[^)]*' $OUT/fonts.css | sort -u); do
  i=$((i+1)); curl -sSf "$u" -o $OUT/assets/www/fonts/f$i.woff2
  sed -i "s#$u#https://appassets.androidplatform.net/fonts/f$i.woff2#g" $OUT/fonts.css
done
mv $OUT/fonts.css $OUT/assets/www/fonts/fonts.css

# 3. icon
cp $ROOT/icon-192.png $OUT/res/mipmap-xxxhdpi/ic_launcher.png
cp $ROOT/icon-192.png $OUT/res/mipmap-xhdpi/ic_launcher.png

# 4. resources + manifest -> base apk
$BT/aapt2 compile --dir $OUT/res -o $OUT/res.zip
$BT/aapt2 link -o $OUT/base.apk -I $JAR --manifest AndroidManifest.xml -A $OUT/assets $OUT/res.zip --auto-add-overlay

# 5. code
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath $JAR -classpath $JAR -d $OUT/classes $(find src -name '*.java')
$BT/d8 --min-api 22 --lib $JAR --output $OUT $(find $OUT/classes -name '*.class')
(cd $OUT && zip -q base.apk classes.dex)

# 6. align + sign
$BT/zipalign -f -p 4 $OUT/base.apk $OUT/aligned.apk
mkdir -p $ROOT/app
$BT/apksigner sign --ks "$KS" --ks-pass env:FM_KEYPASS --out $ROOT/app/football-math.apk $OUT/aligned.apk && rm -f $ROOT/app/football-math.apk.idsig
$BT/apksigner verify $ROOT/app/football-math.apk
ls -l $ROOT/app/football-math.apk
