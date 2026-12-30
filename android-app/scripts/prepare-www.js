// Kopiert die Web-App aus dem Hauptordner des Repos nach www/ – das ist der Inhalt,
// den Capacitor in die Android-App packt. Die Web-App selbst bleibt die einzige Quelle.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');      // Repo-Hauptordner (dort liegt index.html)
const WWW = path.resolve(__dirname, '..', 'www');
const FILES = ['index.html', 'datenschutz.html', 'manifest.json', 'icon-192.png', 'icon-512.png'];
const DIRS = ['fonts', 'vendor'];
// sw.js bleibt bewusst draußen: In der App liegt alles schon im Paket, ein Service Worker wird nicht gebraucht.

function fail(msg) {
  console.error('FEHLER: ' + msg);
  process.exit(1);
}

fs.rmSync(WWW, { recursive: true, force: true });
fs.mkdirSync(WWW, { recursive: true });

for (const f of FILES) {
  const src = path.join(ROOT, f);
  if (!fs.existsSync(src)) fail(`${f} fehlt im Repo-Hauptordner.`);
  fs.copyFileSync(src, path.join(WWW, f));
}
for (const d of DIRS) {
  const src = path.join(ROOT, d);
  if (!fs.existsSync(src)) fail(`Ordner ${d}/ fehlt im Repo-Hauptordner (Lizenztexte).`);
  fs.cpSync(src, path.join(WWW, d), { recursive: true });
}

// Die App darf nichts aus dem Internet nachladen – sonst ginge sie offline nicht.
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const external = html.match(/(?:src|href)\s*=\s*["']https?:\/\/[^"']+/gi);
if (external) fail('index.html lädt noch externe Dateien: ' + external.join(', '));
if (!html.includes('KveldoNative')) fail('index.html enthält die App-Anbindung (KveldoNative) noch nicht – bitte die neue index.html (ab Version 40) hochladen.');

const count = (dir) => fs.readdirSync(dir, { withFileTypes: true })
  .reduce((n, e) => n + (e.isDirectory() ? count(path.join(dir, e.name)) : 1), 0);
console.log(`www/ vorbereitet: ${count(WWW)} Dateien`);
