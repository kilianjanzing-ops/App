#!/usr/bin/env node
// App-Rauchtest: startet Kveldo in einem echten Browser (Chromium über Playwright) und klickt die
// wichtigsten Wege durch – einmal als neuer Nutzer, einmal mit 4 Monaten Einträgen.
//   einmalig:  npm install --no-save playwright  &&  npx playwright install chromium
//   dann:      node tests/smoke.js
'use strict';
process.env.TZ = process.env.TZ || 'Europe/Berlin';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { simulate, intensity } = require('./lib/sim');
const { loadApp } = require('./lib/load-app');

const ROOT = path.join(__dirname, '..');
const A = loadApp(path.join(ROOT, 'index.html'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.css': 'text/css' };

function serve() {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// Simulierte Werte in App-Einheiten umrechnen (Simulation: Mittel 50, 1 SD = 2).
function toApp(e, today) {
  const z = (k) => (e[k] - 50) / 2;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  return {
    date: e.date, alcohol: e.alcohol, alcoholUnits: e.alcoholUnits, caffeine: e.caffeine, caffeineLate: e.caffeineLate,
    exercise: e.exercise, exerciseIntensity: e.exerciseIntensity, exerciseTime: e.exerciseTime, screenBeforeBed: e.screenBeforeBed,
    c_meditation: e.c_meditation,
    sleepHours: String(+(7.2 + 0.6 * z('sleepHours')).toFixed(2)), sleepScore: String(Math.round(clamp(80 + 6 * z('sleepScore'), 30, 100))),
    wakeTime: String(+(7 + 0.4 * z('wakeTime')).toFixed(2)), restingHR: String(+(55 + 2 * z('restingHR')).toFixed(1)),
    hrv: String(Math.round(60 + 7 * z('hrv'))), steps: String(Math.round(clamp(8000 + 2500 * z('steps'), 500, 30000))),
    mood: Math.round(clamp(3.4 + 0.8 * z('mood'), 1, 5)), stress: Math.round(clamp(2.6 + 0.8 * z('stress'), 1, 5)), notes: '', excluded: false, excludeReason: ''
  };
}
function seedData() {
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 1);
  const end = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const effect = (m, L) => {
    if (m === 'restingHR') return [1.2, 0.6, 0.3].reduce((s, b, k) => s + (L[k] && L[k].alcohol ? b : 0), 0);
    if (m === 'hrv') return -0.25 * intensity(L[0]);
    if (m === 'mood' && L[0] && L[0].exercise) return 0.6;
    return 0;
  };
  const sim = simulate({ seed: 4711, days: 120, effect, endDate: end });
  const entries = {};
  sim.sorted.forEach((e) => (entries[e.date] = toApp(e)));
  const custom = [{ key: 'c_meditation', label: 'Meditiert', iconName: 'custom' }];
  return { entries, custom };
}

(async () => {
  const results = [];
  const ok = (name, pass, detail) => { results.push(!!pass); console.log(`  ${pass ? '✓' : '✗'} ${name}${!pass && detail ? `  (${detail})` : ''}`); };
  const server = await serve();
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const newPage = async (init) => {
    const ctx = await browser.newContext({ locale: 'de-DE', viewport: { width: 412, height: 915 }, serviceWorkers: 'block' });
    if (init) await ctx.addInitScript(init.fn, init.arg);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(url)) errors.push(`Datei fehlt: ${r.url().slice(url.length)} (${r.status()})`); });
    page.on('dialog', (dlg) => dlg.accept());
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(800);
    return { page, errors, ctx };
  };
  const mainText = (page) => page.evaluate(() => (document.querySelector('main') || document.body).innerText);
  console.log(`Kveldo Version ${A.APP_VERSION} im Browser`);

  console.log('\n▸ Neuer Nutzer');
  {
    const { page, errors, ctx } = await newPage();
    const text = await page.evaluate(() => document.body.innerText);
    ok('Willkommens-Bildschirm erscheint', /Willkommen bei Kveldo/.test(text), text.slice(0, 120));
    ok('keine Fehler im Browser', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('\n▸ Nutzer mit 4 Monaten Einträgen');
  {
    const data = seedData();
    const { page, errors, ctx } = await newPage({
      fn: (d) => {
        if (localStorage.getItem('health-entries')) return;
        localStorage.setItem('health-entries', JSON.stringify(d.entries));
        localStorage.setItem('health-custom-habits', JSON.stringify(d.custom));
        localStorage.setItem('health-onboarding', JSON.stringify({ done: true }));
      },
      arg: data
    });
    const today = await mainText(page);
    ok('„Heute“ zeigt den Check-in', /Letzte Nacht|Check-in/.test(today), today.slice(0, 200));
    await page.getByRole('button', { name: 'Trends' }).click();
    await page.waitForTimeout(500);
    const tab = page.getByText('Statistisch geprüft').first();
    if (await tab.count() && !/im Durchschnitt/.test(await mainText(page))) { await tab.click(); await page.waitForTimeout(600); }
    const trends = await mainText(page);
    ok('„Statistisch geprüft“ zeigt Erkenntnisse', /Erkenntnisse/.test(trends) && /im Durchschnitt/.test(trends), trends.slice(0, 200));
    const details = page.getByRole('button', { name: 'Details anzeigen' });
    ok('Erkenntnis-Karten haben „Details“', (await details.count()) > 0);
    if (await details.count()) {
      await details.first().click();
      await page.waitForTimeout(200);
      ok('Details zeigen den Wirkungsverlauf', /Wirkungsverlauf/.test(await mainText(page)));
    }
    await page.getByRole('button', { name: 'Kennzahlen' }).click();
    await page.waitForTimeout(400);
    ok('„Kennzahlen“ zeigt Ruhepuls', /Ruhepuls/.test(await mainText(page)));
    await page.getByRole('button', { name: 'Mehr' }).click();
    await page.getByText('So rechnet die App', { exact: true }).click();
    await page.waitForTimeout(300);
    const info = await mainText(page);
    ok(`Info-Seite zeigt Version ${A.APP_VERSION}`, info.includes(`Version ${A.APP_VERSION}`), (info.match(/Version \d+/) || [''])[0]);
    await page.getByRole('button', { name: 'Mehr' }).click();
    await page.getByText('Datenschutz', { exact: true }).click();
    await page.waitForTimeout(500);
    const privacy = await mainText(page);
    ok('Datenschutz unter „Mehr“ zeigt den vollständigen Text', /Verantwortlicher/.test(privacy) && /13\. Änderungen/.test(privacy) && !/Controller/.test(privacy), privacy.slice(0, 200));
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('kveldo-back', { cancelable: true })));
    await page.waitForTimeout(200);
    ok('Zurück-Taste führt vom Datenschutz zu „Mehr“', /So rechnet die App/.test(await mainText(page)));
    await page.locator('nav').getByRole('button', { name: 'Testen' }).click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: 'Challenges' }).first().click();
    await page.waitForTimeout(300);
    ok('Challenges lassen sich öffnen', /Neue Challenge starten/.test(await mainText(page)));
    ok('keine Fehler im Browser', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('\n▸ Englisch');
  {
    const { page, errors, ctx } = await newPage({ fn: () => { localStorage.setItem('health-language', '"en"'); localStorage.setItem('health-theme', '"dark"'); localStorage.setItem('health-onboarding', '{"done":true}'); }, arg: null });
    await page.getByRole('button', { name: 'More' }).click();
    await page.getByText('Privacy', { exact: true }).click();
    await page.waitForTimeout(500);
    const t = await mainText(page);
    ok('Datenschutz auf Englisch', /1\. Controller/.test(t) && !/Verantwortlicher/.test(t), t.slice(0, 200));
    ok('keine Fehler im Browser', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  await browser.close();
  server.close();
  const failed = results.filter((r) => !r).length;
  console.log(`\n${failed ? '✗' : '✓'} ${results.length - failed} von ${results.length} Prüfungen bestanden.`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('✗ Rauchtest abgebrochen:', e); process.exit(1); });
