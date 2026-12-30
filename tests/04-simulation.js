// Simulationen mit bekannter Wahrheit: Findet die App echte Wirkungen, und bleiben Fehlalarme selten?
// Feste Seeds → jedes Mal dieselben Zahlen. Die Grenzen haben Abstand zu den gemessenen Werten
// (Stand v44, siehe Kommentare), damit kleine, gewollte Änderungen nicht sofort rot werden –
// ein Rückfall auf alte Fehler (z. B. fehlende Autokorrelations-Korrektur) aber schon.
'use strict';
const { simulate, appSelection, realisticEffect, intensity, REALISTIC } = require('./lib/sim');

const pct = (v) => `${(100 * v).toFixed(1)} %`;
const num = (v) => v.toFixed(2);

function runMany(A, n, seedBase, opts, inspect) {
  const { habits, metrics } = appSelection(A);
  for (let s = 0; s < n; s++) {
    const d = simulate({ seed: seedBase + s * 7919, ...opts });
    inspect(A.discoverInsights(d.sorted, d.entries, habits, metrics), d);
  }
}
const isTrue = (it, scale = 1) => {
  const eff = (REALISTIC[`${it.candidate.key}|${it.metric.key}`] || 0) * scale;
  return eff !== 0 && Math.sign(it.mean1 - it.mean2) === Math.sign(eff);
};
const find = (res, h, m) => res.items.find((x) => x.candidate.key === h && x.metric.key === m);

module.exports = {
  title: 'Simulationen (Fehlalarme und Trefferquote)',
  run({ A, atMost, atLeast }) {
    // 1) Keine Wirkung → „Statistisch geprüft“ soll selten etwas melden (Ziel ≈ 10 %; v44: 11,0 %).
    let any = 0;
    runMany(A, 300, 1000, { effect: () => 0, sticky: false }, (res) => { if (res.items.length) any++; });
    atMost('Ohne Wirkungen: Läufe mit Fehlalarm', any / 300, 0.16, pct);

    // 2) Wie 1), aber Gewohnheiten gehäuft und Werte stark nachhängend – hier war v41 bei 27 %.
    any = 0;
    runMany(A, 300, 2000, { effect: () => 0, sticky: true, rho: 0.6 }, (res) => { if (res.items.length) any++; });
    atMost('Ohne Wirkungen, gehäuft + stark nachhängend: Läufe mit Fehlalarm', any / 300, 0.18, pct);

    // 3) Realistische Wirkungen (13 echte Zusammenhänge) → echte und falsche Funde je Lauf (v44: 3,1 / 0,3).
    let tp = 0, fp = 0;
    runMany(A, 150, 3000, { effect: realisticEffect(1) }, (res) => res.items.forEach((it) => (isTrue(it) ? tp++ : fp++)));
    atLeast('Realistische Wirkungen: echte Funde je Lauf', tp / 150, 2.6, num);
    atMost('Realistische Wirkungen: falsche Funde je Lauf', fp / 150, 0.5, num);

    // 4) Schwache Wirkungen (×0,6) → mindestens ein echter Fund (v44: 59 %).
    let hit = 0;
    runMany(A, 200, 4000, { effect: realisticEffect(0.6), sticky: false }, (res) => { if (res.items.some((it) => isTrue(it, 0.6))) hit++; });
    atLeast('Schwache Wirkungen: Läufe mit echtem Fund', hit / 200, 0.42, pct);

    // 5) Menge: Alkohol wirkt erst ab 3 Gläsern (v42 ohne Mengen-Test: 8 %, v43/v44: ~28 %).
    hit = 0; let slope = 0;
    runMany(A, 200, 5000, { effect: (m, L) => (m === 'restingHR' && L[0] && Number(L[0].alcoholUnits) >= 3 ? 1.0 : 0) }, (res) => {
      const it = find(res, 'alcohol', 'restingHR');
      if (it && it.mean1 > it.mean2) { hit++; if (it.dose && it.dose.slopeSignificant) slope++; }
    });
    atLeast('Alkohol erst ab 3 Gläsern: gefunden', hit / 200, 0.1, pct);
    atLeast('… davon „je mehr, desto stärker“ gesichert', slope / Math.max(1, hit), 0.7, pct);

    // 6) Details ohne echtes Detail: Sport senkt HRV nur am Bezugstag (stärker bei hoher Intensität).
    //    „Hält an“ und „Zeitpunkt“ dürfen nur selten erscheinen (v44: je ~8 %).
    let found = 0, falseLag = 0, falseTime = 0, dose = 0;
    runMany(A, 200, 6000, { effect: (m, L) => (m === 'hrv' ? -0.22 * intensity(L[0]) : 0) }, (res) => {
      const it = find(res, 'exercise', 'hrv');
      if (!it) return;
      found++;
      if (it.verlauf && it.verlauf.significant) falseLag++;
      if (it.timing && it.timing.significant) falseTime++;
      if (it.dose && it.dose.slopeSignificant) dose++;
    });
    atLeast('Sport → HRV nur am Bezugstag: gefunden', found / 200, 0.6, pct);
    atMost('… fälschlich „wirkt länger nach“', falseLag / Math.max(1, found), 0.13, pct);
    atMost('… fälschlich „Zeitpunkt zählt“', falseTime / Math.max(1, found), 0.13, pct);
    atLeast('… „je mehr, desto stärker“ (echt)', dose / Math.max(1, found), 0.42, pct);

    // 7) Echte Nachwirkung einer eigenen Gewohnheit (v44: 38 % der Funde).
    found = 0; let lag = 0;
    runMany(A, 200, 7000, { effect: (m, L) => (m === 'sleepScore' ? -[0.6, 0.35, 0.15].reduce((s, b, k) => s + (L[k] && L[k].c_lateMeal ? b : 0), 0) : 0) }, (res) => {
      const it = find(res, 'c_lateMeal', 'sleepScore');
      if (!it) return;
      found++;
      if (it.verlauf && it.verlauf.significant && it.verlauf.steps[1].est < 0) lag++;
    });
    atLeast('Spät gegessen wirkt 3 Tage nach: „wirkt länger nach“ erkannt', lag / Math.max(1, found), 0.25, pct);

    // 8) Trainingslast: harte Einheiten senken die HRV auch an den Folgetagen (v44: 49 %).
    found = 0; lag = 0;
    runMany(A, 200, 8000, { effect: (m, L) => (m === 'hrv' ? -[0.2, 0.12, 0.06].reduce((s, b, k) => s + b * intensity(L[k]), 0) : 0) }, (res) => {
      const it = find(res, 'exercise', 'hrv');
      if (!it) return;
      found++;
      if (it.verlauf && it.verlauf.training && it.verlauf.significant && it.verlauf.steps[1].est < 0) lag++;
    });
    atLeast('Trainingslast: „Trainingslast wirkt nach“ erkannt', lag / Math.max(1, found), 0.27, pct);

    // 9) Zeitpunkt: Sport hebt die Stimmung abends deutlich stärker als sonst.
    found = 0; let time = 0;
    runMany(A, 200, 9000, { effect: (m, L) => (m === 'mood' && L[0] && L[0].exercise ? (L[0].exerciseTime[0] === 'evening' ? 1.0 : 0.25) : 0) }, (res) => {
      const it = find(res, 'exercise', 'mood');
      if (!it) return;
      found++;
      if (it.timing && it.timing.significant) {
        const best = it.timing.cats.slice().sort((a, b) => b.est - a.est)[0];
        if (best.key === 'evening') time++;
      }
    });
    atLeast('Sport abends stärker: „Abends am stärksten“ erkannt', time / Math.max(1, found), 0.5, pct);

    // 10) Challenges: 14 Tage während vs. 14 Tage davor, Werte nachhängend (ρ = 0,4).
    //     Ohne Veränderung darf selten etwas „deutlich“ sein (v44: 14–18 %, v45: 8–10 %).
    const { habits, metrics } = appSelection(A);
    const challengeRun = (days, shift, s) => {
      const d = simulate({ seed: 10000 + s * 104729 + days, days, effect: () => 0, rho: 0.4 });
      const start = A.addDays(d.sorted[0].date, -13);
      if (shift) Object.values(d.entries).forEach((e) => { if (e.date >= A.addDays(start, 1)) e.restingHR = +(e.restingHR + 2 * shift).toFixed(3); });
      return A.evaluateChallenge({ id: 't', type: 'habit', targetKey: 'alcohol', rule: 'max', count: 0, startDate: start, createdDate: start, source: 'user' }, d.entries, habits, metrics);
    };
    for (const [days, label] of [[70, 'mit 6 Wochen Vorlauf'], [30, 'ohne Vorlauf']]) {
      let clearNull = 0, clearReal = 0;
      for (let s = 0; s < 400; s++) {
        if (challengeRun(days, 0, s).rows.some((r) => r.verdict === 'clear')) clearNull++;
        if (challengeRun(days, -2, s).rows.some((r) => r.metric.key === 'restingHR' && r.verdict === 'clear')) clearReal++;
      }
      atMost(`Challenge ${label}, keine Veränderung: irgendein „deutlich“`, clearNull / 400, 0.12, pct);
      atLeast(`Challenge ${label}, Ruhepuls sinkt um 2 SD: „deutlich“`, clearReal / 400, ({ 70: 0.45, 30: 0.35 })[days], pct);
    }
  }
};
