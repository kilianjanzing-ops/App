// Erzeugt das Android-Projekt (Ordner android/) frisch und passt es an Kveldo an.
// Läuft im GitHub-Ablauf vor dem Gradle-Build, lässt sich aber auch lokal starten:
//   npm ci && npm run android
// Umgebungsvariablen (optional): VERSION_CODE – fortlaufende Build-Nummer für den Play Store.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const APP = path.resolve(__dirname, '..');
const ANDROID = path.join(APP, 'android');
const RES = path.join(ANDROID, 'app', 'src', 'main', 'res');
const BRAND = '#5145E5';  // Indigo aus dem Kveldo-Logo

function fail(msg) {
  console.error('FEHLER: ' + msg);
  process.exit(1);
}
function run(cmd) {
  console.log('> ' + cmd);
  execSync(cmd, { cwd: APP, stdio: 'inherit' });
}
// Ersetzt genau eine Fundstelle – bricht ab, falls die Capacitor-Vorlage sich geändert hat.
function patch(file, from, to) {
  const p = path.join(ANDROID, file);
  const s = fs.readFileSync(p, 'utf8');
  const n = s.split(from).length - 1;
  if (n !== 1) fail(`${file}: erwartete Stelle ${n}× statt 1× gefunden: ${JSON.stringify(from)}`);
  fs.writeFileSync(p, s.replace(from, to));
}

// 1) Web-App einsammeln und Android-Projekt aus der Capacitor-Vorlage erzeugen
run('node scripts/prepare-www.js');
fs.rmSync(ANDROID, { recursive: true, force: true });
run('npx cap add android');

// 2) Icons und Startbild aus assets/ in alle Bildschirmdichten rechnen
run('npx capacitor-assets generate --android');

// 3) Adaptives Icon: einfarbiger Hintergrund statt eingerücktem Bild (sonst durchsichtige Ränder bei
//    Launcher-Animationen), dazu eine Monochrom-Ebene für die „Designfarben“-Icons ab Android 13.
const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground>
        <inset android:drawable="@mipmap/ic_launcher_foreground" android:inset="16.7%" />
    </foreground>
    <monochrome>
        <inset android:drawable="@mipmap/ic_launcher_foreground" android:inset="16.7%" />
    </monochrome>
</adaptive-icon>
`;
for (const f of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
  const p = path.join(RES, 'mipmap-anydpi-v26', f);
  if (!fs.existsSync(p)) fail(`${f} fehlt – hat capacitor-assets nichts erzeugt?`);
  fs.writeFileSync(p, adaptive);
}
patch('app/src/main/res/values/ic_launcher_background.xml', '#FFFFFF', BRAND);
// Nicht mehr benutzte Vorlagen-Dateien entfernen (Capacitor-Logo, Hintergrundbilder)
for (const d of fs.readdirSync(RES)) {
  if (d.startsWith('mipmap-')) fs.rmSync(path.join(RES, d, 'ic_launcher_background.png'), { force: true });
}
fs.rmSync(path.join(RES, 'drawable-v24'), { recursive: true, force: true });
fs.rmSync(path.join(RES, 'drawable', 'ic_launcher_background.xml'), { force: true });

// 4) Startbildschirm ab Android 12: Indigo wie das Logo
patch('app/src/main/res/values/styles.xml',
  '<item name="android:background">@drawable/splash</item>',
  `<item name="android:background">@drawable/splash</item>
        <item name="windowSplashScreenBackground">${BRAND}</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>`);

// 4b) Symbol für Benachrichtigungen (Abend-Erinnerung): weißes „K mit Punkt“, Android färbt es selbst ein
fs.mkdirSync(path.join(RES, 'drawable'), { recursive: true });
fs.writeFileSync(path.join(RES, 'drawable', 'ic_stat_kveldo.xml'), `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="72"
    android:viewportHeight="72">
    <group android:translateX="-18" android:translateY="-18">
        <path android:fillColor="#FFFFFFFF"
            android:pathData="M39,30 A5,5 0 0 1 44,35 L44,73 A5,5 0 0 1 34,73 L34,35 A5,5 0 0 1 39,30 Z" />
        <path android:strokeColor="#FFFFFFFF" android:strokeWidth="10" android:strokeLineCap="round"
            android:pathData="M46,57 L69,76" />
        <path android:fillColor="#FFFFFFFF"
            android:pathData="M55,36 A9,9 0 1 0 73,36 A9,9 0 1 0 55,36 Z" />
    </group>
</vector>
`);

// 5) Hochformat wie in der Web-App
patch('app/src/main/AndroidManifest.xml',
  'android:name=".MainActivity"',
  'android:name=".MainActivity"\n            android:screenOrientation="portrait"');

// 6) Versionsnummern: Name aus package.json, Code aus der Build-Nummer (muss bei jedem Store-Upload steigen)
const versionName = require(path.join(APP, 'package.json')).version;
const versionCode = parseInt(process.env.VERSION_CODE || '1', 10);
if (!(versionCode >= 1 && versionCode <= 2100000000)) fail('VERSION_CODE ist keine gültige Zahl: ' + process.env.VERSION_CODE);
patch('app/build.gradle', 'versionCode 1\n', `versionCode ${versionCode}\n`);
patch('app/build.gradle', 'versionName "1.0"', `versionName "${versionName}"`);

// 7) Signieren mit dem Upload-Schlüssel – nur wenn er im Build bereitliegt (GitHub-Secrets)
patch('app/build.gradle', '    buildTypes {\n', `    signingConfigs {
        release {
            def keystorePath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (keystorePath) {
                storeFile = file(keystorePath)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
            }
        }
    }
    buildTypes {
`);
patch('app/build.gradle', '        release {\n            minifyEnabled false\n', `        release {
            if (System.getenv("ANDROID_KEYSTORE_PATH")) {
                signingConfig = signingConfigs.release
            }
            minifyEnabled false
`);

console.log(`\nAndroid-Projekt fertig: Version ${versionName} (Build ${versionCode})`);
