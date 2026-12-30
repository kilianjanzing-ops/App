// Feste Beispiel-Tagebücher → gespeichertes Ergebnis (golden.json).
// Jede Abweichung heißt: die Auswertung hat sich verändert. Gewollt? Dann Info-Seite prüfen und
// `node tests/run.js --golden-neu` ausführen. Ungewollt? Dann ist das ein Fehler.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { simulate, appSelection, realisticEffect, intensity } = require('./lib/sim');

const GOLDEN = path.join(__dirname, 'golden.json');
const sig = (v) => (v == null || !isFinite(v) ? v : Number(Number(v).toPrecision(4)));
const text = (parts) => parts.map((p) => (typeof p === 'string' ? p : p.big)).join('');

function datasets() {
  const g2effect = (m, L) => {
    let y = 0;
    if (m === 'restingHR') y += [0.7, 0.4, 0.2].reduce((s, b, k) => s + (L[k] && L[k].alcohol ? b : 0), 0);
    if (m === 'hrv') y -= [0.2, 0.12, 0.06].reduce((s, b, k) => s + b * intensity(L[k]), 0);
    if (m === 'mood' && L[0] && L[0].exercise) y += L[0].exerciseTime[0] === 'evening' ? 1.0 : 0.25;
    return y;
  };
  return {
    'realistisch-114-tage': simulate({ seed: 101, days: 114, effect: realisticEffect(1) }),
    'verlauf-zeitpunkt-160-tage-mit-luecken': simulate({ seed: 202, days: 160, effect: g2effect, missing: 0.08 }),
    'wenig-daten-40-tage': simulate({ seed: 303, days: 40, effect: realisticEffect(1), custom: false })
  };
}

function summarize(A, d) {
  const { habits, metrics } = appSelection(A);
  const res = A.discoverInsights(d.sorted, d.entries, habits, metrics);
  const items = res.items.map((r) => ({
    paar: `${r.candidate.key} → ${r.metric.key}`,
    p: sig(r.p), wirkung: sig(r.beta), n: [r.n1, r.n2], kovariaten: r.covCount, wochentag: r.weekday, rho: sig(r.rho),
    menge: r.dose && r.dose.used ? { steigung: sig(r.dose.slope), p: sig(r.dose.slopeP), gesichert: r.dose.slopeSignificant } : null,
    verlauf: r.verlauf ? { tage: r.verlauf.lags, p: sig(r.verlauf.p), gesichert: r.verlauf.significant, training: r.verlauf.training, schritte: r.verlauf.steps.map((s) => sig(s.est)) } : null,
    zeitpunkt: r.timing ? { p: sig(r.timing.p), gesichert: r.timing.significant, wirkung: r.timing.cats.map((c) => `${c.key} ${sig(c.est)}`) } : null,
    satz: text(A.insightParts(r)),
    hinweise: A.insightTags ? A.insightTags(r) : [],
    details: A.insightDetail(r)
  }));
  const knapp = res.nearMisses.map((r) => `${r.candidate.key} → ${r.metric.key}: noch ~${r.moreEntries}`);
  const days = d.sorted.map((e) => e.date);
  const last = days[0];
  const ch = { id: 't', type: 'habit', targetKey: 'alcohol', rule: 'max', count: 0, startDate: A.addDays(last, -13), createdDate: A.addDays(last, -13), source: 'user' };
  const ev = A.evaluateChallenge(ch, d.entries, habits, metrics);
  const challenge = { titel: A.challengeTitle ? A.challengeTitle(ch, habits, metrics) : null, ergebnisse: ev.rows.map((r) => `${r.metric.key}: ${r.verdict} p=${sig(r.p)}`), einhaltung: ev.adherence && ev.adherence.during };
  return { geprueft: res.testedCount, erkenntnisse: items, knappDran: knapp, challenge };
}

function infoHash(fileArg) {
  const html = fs.readFileSync(fileArg, 'utf8');
  const a = html.indexOf('function InfoView');
  const b = html.indexOf('\nfunction ', a + 10);
  return a < 0 ? null : crypto.createHash('sha1').update(html.slice(a, b)).digest('hex').slice(0, 12);
}

module.exports = {
  title: 'Gespeicherte Ergebnisse (feste Beispiel-Tagebücher)',
  run({ A, ok, flag, fileArg, loadApp }) {
    const ds = datasets();
    const current = {};
    for (const [name, d] of Object.entries(ds)) current[name] = summarize(A, d);

    // Zeitzonen dürfen nichts ändern (Nutzer in Berlin, GitHub rechnet in UTC).
    const tzBefore = process.env.TZ;
    for (const tz of ['UTC', 'America/New_York']) {
      process.env.TZ = tz;
      const other = summarize(loadApp(fileArg), datasets()['realistisch-114-tage']);
      ok(`Ergebnis unabhängig von der Zeitzone (${tz})`, JSON.stringify(other) === JSON.stringify(current['realistisch-114-tage']));
    }
    process.env.TZ = tzBefore;

    const info = infoHash(fileArg);
    if (flag('--golden-neu')) {
      let old = null;
      try { old = JSON.parse(fs.readFileSync(GOLDEN, 'utf8')); } catch (e) { /* erste Erstellung */ }
      fs.writeFileSync(GOLDEN, JSON.stringify({ hinweis: 'Automatisch erzeugt mit node tests/run.js --golden-neu', version: A.APP_VERSION, infoSeite: info, daten: current }, null, 1) + '\n');
      ok('golden.json neu geschrieben', true);
      if (old && old.infoSeite === info && JSON.stringify(old.daten) !== JSON.stringify(current)) {
        console.log('  ⚠ Die Auswertung hat sich geändert, die Info-Seite („So rechnet die App“) aber nicht. Passt sie noch?');
      }
      return;
    }
    let golden;
    try { golden = JSON.parse(fs.readFileSync(GOLDEN, 'utf8')); } catch (e) {
      ok('golden.json vorhanden', false, 'fehlt – einmal mit --golden-neu erzeugen');
      return;
    }
    for (const name of Object.keys(current)) {
      const a = JSON.stringify(current[name], null, 1), b = JSON.stringify(golden.daten[name], null, 1);
      let detail;
      if (a !== b) {
        const la = a.split('\n'), lb = (b || '').split('\n');
        const i = la.findIndex((l, k) => l !== lb[k]);
        detail = `erste Abweichung: jetzt ${la[i] && la[i].trim()} | gespeichert ${lb[i] && lb[i].trim()}`;
      }
      ok(`Beispiel „${name}“ unverändert`, a === b, detail);
    }
  }
};
