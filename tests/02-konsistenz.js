// Passen die hochgeladenen Dateien zusammen? (Version, Service Worker, Manifest, Icons)
'use strict';
const fs = require('fs');
const path = require('path');
module.exports = {
  title: 'Dateien passen zusammen',
  run({ A, ok, root }) {
    const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
    ok('index.html enthält eine Versionsnummer', /^\d+$/.test(String(A.APP_VERSION)), String(A.APP_VERSION));
    const sw = fs.existsSync(path.join(root, 'sw.js')) ? read('sw.js') : null;
    ok('sw.js vorhanden', !!sw);
    if (sw) {
      const m = sw.match(/CACHE_NAME\s*=\s*['"]kveldo-v(\d+)/);
      ok('sw.js hat dieselbe Version wie index.html (sonst bleibt bei Nutzern die alte App im Zwischenspeicher)',
        !!m && m[1] === String(A.APP_VERSION), m ? `sw.js: ${m[1]}, index.html: ${A.APP_VERSION}` : 'kein CACHE_NAME gefunden');
    }
    let manifest = null;
    try { manifest = JSON.parse(read('manifest.json')); } catch (e) { /* unten gemeldet */ }
    ok('manifest.json ist gültiges JSON', !!manifest);
    if (manifest) {
      ok('manifest.json: Name enthält Kveldo', /Kveldo/.test(manifest.name || ''), manifest.name);
      (manifest.icons || []).forEach((ic) => ok(`Icon vorhanden: ${ic.src}`, fs.existsSync(path.join(root, ic.src))));
    }
    const html = read('index.html');
    const privacy = fs.existsSync(path.join(root, 'datenschutz.html')) ? read('datenschutz.html') : '';
    ok('datenschutz.html vorhanden (Webseite und Ansicht unter „Mehr“)', !!privacy);
    if (privacy) {
      ok('datenschutz.html: deutscher und englischer Abschnitt', /<section id="de"/.test(privacy) && /<section id="en"/.test(privacy));
      ok('datenschutz.html: keine offenen Platzhalter', !/<mark>|\[[^\]]*(Datum|date|E-Mail|email|Adress)[^\]]*\]/i.test(privacy));
      ok('datenschutz.html: Stand eingetragen', /Stand: \d{1,2}\. \S+ \d{4}/.test(privacy) && /Last updated: \d{1,2} \S+ \d{4}/.test(privacy));
      ok('sw.js kennt datenschutz.html (sonst fehlt der Text offline)', !!sw && sw.includes('datenschutz.html'));
      const calls = [...html.matchAll(/\bfetch\(([^)]*)\)|XMLHttpRequest|sendBeacon|new WebSocket/g)].map((m) => m[1] || m[0]);
      ok('App ruft außer datenschutz.html nichts ab (Zusage „keine Übertragung“)', calls.length === 1 && calls[0] === 'PRIVACY_FILE', calls.join(', '));
    }
    const usesVendor = /<script[^>]+src=["']vendor\//.test(html);
    if (usesVendor) {
      ['vendor/react.production.min.js', 'vendor/react-dom.production.min.js'].forEach((f) => ok(`${f} vorhanden (index.html lädt es)`, fs.existsSync(path.join(root, f))));
    }
    const fonts = [...new Set([...html.matchAll(/url\((['"]?)(fonts\/[^'")]+)\1\)/g)].map((m) => m[2]))];
    fonts.forEach((f) => ok(`${f} vorhanden (index.html lädt es)`, fs.existsSync(path.join(root, f))));
    ok('index.html ist vollständig (endet mit </html>)', /<\/html>\s*$/i.test(html));
  }
};
