// Rechenbausteine gegen Referenzwerte (berechnet mit SciPy/NumPy) – schnell und exakt.
'use strict';
module.exports = {
  title: 'Rechenbausteine (Referenzwerte)',
  run({ A, approx, ok }) {
    // Verteilungen
    approx('t-Verteilung p(t=2, df=10)', A.tDistTwoTailedP(2, 10), 0.07338803477074037, 1e-9);
    approx('t-Verteilung p(t=3,5, df=100)', A.tDistTwoTailedP(3.5, 100), 0.0006964277173562688, 1e-9);
    approx('t-Verteilung p(t=0,5, df=3)', A.tDistTwoTailedP(0.5, 3), 0.651447964848151, 1e-9);
    approx('kritischer t-Wert (5 %, df=20)', A.tCriticalTwoTailed(0.05, 20), 2.085963447265864, 1e-6);
    approx('kritischer t-Wert (0,1 %, df=60)', A.tCriticalTwoTailed(0.001, 60), 3.460200469196392, 1e-6);
    approx('unvollständige Beta I(0,4; 2, 3)', A.betai(2, 3, 0.4), 0.5248, 1e-9);
    approx('unvollständige Beta I(0,2; 0,5, 7)', A.betai(0.5, 7, 0.2), 0.9175821221205218, 1e-9);
    if (A.fDistP) {
      approx('F-Verteilung p(F=3, 2, 50)', A.fDistP(3, 2, 50), 0.05882330655225374, 1e-9);
      approx('F-Verteilung p(F=2,5, 3, 40)', A.fDistP(2.5, 3, 40), 0.07325435201794983, 1e-9);
      approx('F(1, df) = t² (F=4, df=30)', A.fDistP(4, 1, 30), A.tDistTwoTailedP(2, 30), 1e-12);
    }

    // Lineare Regression
    const X = [[1, 0, 1.5], [1, 1, 0.2], [1, 0, -0.7], [1, 1, 2.1], [1, 0, 0.4], [1, 1, -1.3], [1, 0, 0.9], [1, 1, 0.0], [1, 0, 1.1], [1, 1, -0.4], [1, 0, 0.3], [1, 1, 1.7]].map((r) => Float64Array.from(r));
    const y = [3.1, 4.0, 2.2, 5.3, 2.9, 3.4, 3.6, 4.1, 3.3, 3.8, 2.7, 4.9];
    const f = A.olsFit(X, y);
    approx('Regression: Achsenabschnitt', f.beta[0], 2.650514829047198, 1e-9);
    approx('Regression: Gewohnheit', f.beta[1], 1.39172824908858, 1e-9);
    approx('Regression: Kovariate', f.beta[2], 0.541974578776235, 1e-9);
    approx('Regression: Standardfehler', Math.sqrt(f.s2 * f.inv[1][1]), 0.1247800787717173, 1e-9);
    ok('Regression: Freiheitsgrade', f.df === 9, `df=${f.df}`);
    if (A.waldTest) {
      const w = A.waldTest(f, [1]);
      approx('Wald-Test mit 1 Parameter = t-Test', w.p, A.tDistTwoTailedP(Math.abs(f.beta[1] / Math.sqrt(f.s2 * f.inv[1][1])), f.df), 1e-10);
    }

    // AR(1)-Korrektur (Prais-Winsten mit bias-korrigiertem ρ) gegen NumPy-Nachbau
    const days = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41];
    const xs = [1, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 0, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1];
    const ys = [0.131, 1.205, 1.309, 0.769, 0.753, 0.499, 0.704, 2.869, 2.182, 2.559, 3.142, 1.493, 0.445, 1.228, 1.619, 1.123, 1.184, 0.89, -1.215, 1.29, 1.971, -0.334, 1.186, 0.658, 1.085, -0.719, -0.652, 0.789, 2.696, -0.421, 0.658, 1.513, 0.329, 2.042, 1.289, 1.052, 0.918, 1.777, 1.37, 1.662];
    const ar = A.arCorrectedFit(xs.map((v) => Float64Array.from([1, v])), ys, days);
    approx('AR-Korrektur: ρ', ar.rho, 0.29730771307760595, 1e-9);
    approx('AR-Korrektur: Wirkung', ar.beta[1], 0.7642355542505737, 1e-9);
    approx('AR-Korrektur: Standardfehler', Math.sqrt(ar.s2 * ar.inv[1][1]), 0.25337582258264246, 1e-9);
    ok('AR-Korrektur: Freiheitsgrade (n − 2 − 1)', ar.df === 37, `df=${ar.df}`);

    // Gewichtetes Benjamini-Hochberg (q = 0,10): Schwelle p_i / w_i ≤ k/m · q
    const items = [{ p: 0.001, weight: 1 }, { p: 0.03, weight: 3 }, { p: 0.04, weight: 1 }, { p: 0.2, weight: 1 }, { p: 0.012, weight: 0.25 }];
    const bh = A.weightedBenjaminiHochberg(items, 0.1).map((r) => r.bhSignificant);
    ok('Benjamini-Hochberg mit Gewichten', JSON.stringify(bh) === JSON.stringify([true, true, true, false, true]), JSON.stringify(bh));
    const flat = A.weightedBenjaminiHochberg([0.01, 0.02, 0.03, 0.04, 0.5].map((p) => ({ p, weight: 1 })), 0.1).map((r) => r.bhSignificant);
    ok('Benjamini-Hochberg ohne Gewichte', JSON.stringify(flat) === JSON.stringify([true, true, true, true, false]), JSON.stringify(flat));

    // Theil-Sen ist robust gegen Ausreißer
    const ts = A.theilSenLine([0, 1, 2, 3, 4, 5, 6], [1, 3, 5, 7, 9, 40, 13]);
    approx('Theil-Sen: Steigung trotz Ausreißer', ts.slope, 2, 1e-12);
    approx('Theil-Sen: Achsenabschnitt', ts.intercept, 1, 1e-12);

    // Diagramm-Achsen (seit v49): runde Werte, Datumsmarken am 1. und 15.
    const ax = (lo, hi, t) => A.niceAxis(lo, hi, t).ticks.join(' ');
    ok('Achse Schritte 2498–14000 → 0/5000/10000/15000', ax(2498, 14000) === '0 5000 10000 15000', ax(2498, 14000));
    ok('Achse Ruhepuls 48–58 → 45/50/55/60', ax(48, 58) === '45 50 55 60', ax(48, 58));
    ok('Tausenderpunkt', A.fmtAxisNum(15000, 0) === '15.000', A.fmtAxisNum(15000, 0));
    const lab = (a, b) => A.dateAxisTicks(a, b).labeled.map((t) => t.label).join(' ');
    ok('Datumsachse 1 Monat → 1. und 15.', lab('2026-11-20', '2026-12-20') === '1.12. 15.12.', lab('2026-11-20', '2026-12-20'));

    // Kalender: Zeitumstellung darf keine Tage verschlucken
    ok('Datum: Sommerzeit-Umstellung', A.addDays('2026-03-28', 1) === '2026-03-29' && A.addDays('2026-03-29', 1) === '2026-03-30', A.addDays('2026-03-29', 1));
    ok('Datum: Winterzeit-Umstellung', A.addDays('2026-10-25', 1) === '2026-10-26' && A.addDays('2026-10-26', -2) === '2026-10-24', A.addDays('2026-10-26', -2));
    ok('Datum: Tageszählung über Monatsgrenzen', A.dayNumber('2026-03-01') - A.dayNumber('2026-02-28') === 1 && A.dayNumber('2026-11-01') - A.dayNumber('2026-10-25') === 7);
  }
};
