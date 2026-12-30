#!/usr/bin/env node
// Kveldo – automatische Prüfung der Statistik.
//
//   node tests/run.js                 alles (Rechenbausteine, Dateien, gespeicherte Ergebnisse, Simulationen; ~3–5 Min.)
//   node tests/run.js --schnell       ohne Simulationen (~10 Sek.)
//   node tests/run.js --golden-neu    gespeicherte Ergebnisse (golden.json) neu schreiben – nur nach gewollter Änderung!
//   node tests/run.js --datei pfad/index.html   andere App-Datei prüfen
//
// Läuft ohne Zusatzpakete mit Node 18+. Exit-Code 0 = alles grün.
'use strict';
process.env.TZ = process.env.TZ || 'Europe/Berlin';
const path = require('path');
const { loadApp } = require('./lib/load-app');

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const fileArg = args.includes('--datei') ? path.resolve(args[args.indexOf('--datei') + 1]) : path.join(__dirname, '..', 'index.html');
const root = path.dirname(fileArg);

let A;
try {
  A = loadApp(fileArg);
} catch (e) {
  console.error('✗ App-Code konnte nicht geladen werden:', e.message);
  process.exit(1);
}

const results = [];
let section = '';
const ok = (name, pass, detail) => {
  results.push({ section, name, pass: !!pass, detail });
  console.log(`  ${pass ? '✓' : '✗'} ${name}${detail != null && (!pass || process.env.TEST_VERBOSE) ? `  (${detail})` : ''}`);
};
const approx = (name, actual, expected, tol) => ok(name, Math.abs(actual - expected) <= tol * Math.max(1, Math.abs(expected)), `ist ${actual}, soll ${expected}`);
const atMost = (name, actual, limit, fmt = (v) => v) => ok(`${name}: ${fmt(actual)} (höchstens ${fmt(limit)})`, actual <= limit);
const atLeast = (name, actual, limit, fmt = (v) => v) => ok(`${name}: ${fmt(actual)} (mindestens ${fmt(limit)})`, actual >= limit);

const suites = ['./01-rechenbausteine', './02-konsistenz', './03-golden'];
if (!flag('--schnell')) suites.push('./04-simulation');

(async () => {
  const t0 = Date.now();
  console.log(`Kveldo Version ${A.APP_VERSION} – ${path.relative(process.cwd(), fileArg) || fileArg}`);
  for (const s of suites) {
    const suite = require(s);
    section = suite.title;
    console.log(`\n▸ ${suite.title}`);
    try {
      await suite.run({ A, ok, approx, atMost, atLeast, args, flag, root, fileArg, loadApp });
    } catch (e) {
      ok('Abschnitt ohne Absturz durchgelaufen', false, e.stack);
    }
  }
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${failed.length ? '✗' : '✓'} ${results.length - failed.length} von ${results.length} Prüfungen bestanden (${((Date.now() - t0) / 1000).toFixed(0)} s).`);
  if (failed.length) {
    console.log('\nNicht bestanden:');
    failed.forEach((f) => console.log(`  • [${f.section}] ${f.name}${f.detail != null ? ` (${f.detail})` : ''}`));
  }
  process.exit(failed.length ? 1 : 0);
})();
