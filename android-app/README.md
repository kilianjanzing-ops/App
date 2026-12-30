# Kveldo als Android-App

Dieser Ordner verpackt die Web-App aus dem Hauptordner (index.html, datenschutz.html, Icons …) mit
[Capacitor](https://capacitorjs.com) in eine echte Android-App. Es gibt nur **eine** App-Quelle:
Änderungen an `index.html` landen automatisch in der Web-Version und im nächsten App-Build.

## Wie die App entsteht

Bei jedem Hochladen ins Repo baut der Ablauf `.github/workflows/android.yml` die App auf GitHub:

1. `npm ci` – Capacitor und Plugins installieren (Versionen fest in `package-lock.json`)
2. `npm run android` → `scripts/setup-android.js`
   - kopiert die Web-App nach `www/` (`scripts/prepare-www.js`, ohne Service Worker)
   - erzeugt das Android-Projekt `android/` frisch aus der Capacitor-Vorlage
   - rechnet Icon und Startbild aus `assets/` in alle Größen
   - setzt Farben, Hochformat, Versionsnummer und Signatur
3. Gradle baut `kveldo.apk` (zum Installieren) und `kveldo.aab` (für die Play Console)
4. Beides erscheint unter **Releases → Testversion**

Der Ordner `android/` wird nicht ins Repo gelegt, er entsteht bei jedem Build neu.

## Signatur

Die Secrets `ANDROID_KEYSTORE_BASE64` und `ANDROID_KEYSTORE_PASSWORD` (Repo → Settings → Secrets and
variables → Actions) enthalten den Upload-Schlüssel (Alias `upload`). Fehlen sie, entsteht nur eine
Debug-Version. **Die Schlüsseldatei selbst gehört nie ins Repo.**

## Was wo steckt

| Datei | Zweck |
|---|---|
| `capacitor.config.json` | App-ID `com.kilianjanzing.kveldo`, Name, Farben, Benachrichtigungs-Symbol |
| `package.json` | Version (`version` = Anzeigeversion im Store) |
| `assets/` | Quellbilder für Icon und Startbild (erzeugt mit `scripts/make-icon-sources.py`, schreibt auch die Web-Icons) |
| `scripts/` | Aufbau des Android-Projekts |

In der Web-App kümmert sich der Block `KveldoNative` in `index.html` um die App-Besonderheiten:
Datensicherung zusätzlich in den Android-Einstellungen, Export über den Teilen-Dialog,
Zurück-Taste, Abstand zu Status- und Navigationsleiste und die Abend-Erinnerung
(lokale Benachrichtigungen, nur an Tagen ohne Eintrag).
