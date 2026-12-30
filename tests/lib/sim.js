// Simulierte Tagebücher mit bekannten Wirkungen (feste Zufallszahlen → jedes Mal dasselbe Ergebnis).
'use strict';

// Kleiner, schneller Zufallsgenerator (mulberry32) – gleicher Seed, gleiche Folge.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function normal(r) {
  let u = 0;
  while (!u) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

// Eigene Gewohnheiten wie in der App (nur Ja/Nein).
const CUSTOM_HABITS = [
  { key: 'c_meditation', label: 'Meditiert', iconName: 'custom' },
  { key: 'c_lateMeal', label: 'Spät gegessen', iconName: 'custom' },
  { key: 'c_reading', label: 'Gelesen', iconName: 'custom' },
  { key: 'c_outdoors', label: 'Draußen gewesen', iconName: 'custom' }
];
const BASE_P = { caffeine: 0.7, exercise: 0.4, screenBeforeBed: 0.85, c_meditation: 0.3, c_lateMeal: 0.3, c_reading: 0.5, c_outdoors: 0.5 };
// Wie stark ein Messwert von Tag zu Tag nachhängt (AR(1)).
const RHO = { restingHR: 0.3, hrv: 0.3, sleepHours: 0.15, sleepScore: 0.25, wakeTime: 0.1, steps: 0.1, mood: 0.3, stress: 0.3 };
// Wochentags-Muster (0 = Sonntag) in Standardabweichungen.
const WEEKDAY = { wakeTime: { 6: 1, 0: 1 }, steps: { 0: -0.6, 6: 0.3 }, mood: { 6: 0.3, 0: 0.3 }, stress: { 6: -0.4, 0: -0.4 }, sleepHours: { 6: 0.4, 0: 0.4 } };
// Realistische Einzeltag-Wirkungen (in Standardabweichungen) – Grundlage für die Simulationen seit v38.
const REALISTIC = {
  'alcohol|restingHR': 0.9, 'alcohol|hrv': -0.8, 'alcohol|sleepScore': -0.6, 'alcohol|sleepHours': -0.3,
  'exercise|steps': 0.8, 'exercise|mood': 0.3, 'exercise|stress': -0.25, 'caffeine|sleepHours': -0.25,
  'screenBeforeBed|sleepScore': -0.3, 'c_meditation|stress': -0.35, 'c_outdoors|mood': 0.3,
  'c_outdoors|steps': 0.5, 'c_lateMeal|sleepScore': -0.3
};
const realisticEffect = (scale) => (m, L) => {
  let y = 0;
  for (const [pair, eff] of Object.entries(REALISTIC)) {
    const [h, mk] = pair.split('|');
    if (mk === m && L[0] && L[0][h] === true) y += scale * eff;
  }
  return y;
};
const intensity = (e) => (e && e.exercise === true ? Number(e.exerciseIntensity) || 0 : 0);

// Habits/Metriken wie in der App: Unterarten und Mengenfelder sind keine eigenen Einträge.
function appSelection(A, withCustom = true) {
  const doseKeys = ['alcoholUnits', 'exerciseIntensity'];
  const habits = A.HABITS.filter((h) => h.autoDiscoverable !== false).concat(withCustom ? CUSTOM_HABITS : []);
  const metrics = A.METRICS.filter((m) => !doseKeys.includes(m.key));
  return { habits, metrics };
}

/**
 * Erzeugt ein Tagebuch.
 * effect(metricKey, L): Zusatz in Standardabweichungen; L[k] = Eintrag am Bezugstag − k.
 * sticky: Gewohnheiten häufen sich (gestern ja → heute eher ja), wie im echten Leben.
 * rho: überschreibt die Autokorrelation aller Messwerte. missing: Anteil fehlender Tage.
 */
function simulate({ seed, days = 114, effect = () => 0, sticky = true, rho = null, missing = 0, custom = true, endDate = '2026-11-01' } = {}) {
  const r = rng(seed);
  const total = days + 3;
  const end = Date.parse(endDate + 'T00:00:00Z');
  const rows = [];
  for (let i = 0; i < total; i++) {
    const d = new Date(end - (total - 1 - i) * 864e5);
    const wd = d.getUTCDay();
    const e = { date: d.toISOString().slice(0, 10) };
    const prev = rows[rows.length - 1];
    const keys = ['alcohol', 'caffeine', 'exercise', 'screenBeforeBed'].concat(custom ? CUSTOM_HABITS.map((h) => h.key) : []);
    keys.forEach((k) => {
      const p = k === 'alcohol' ? (wd === 5 || wd === 6 ? 0.4 : 0.06) : BASE_P[k];
      const stick = sticky && prev && k !== 'alcohol' ? (prev[k] ? 0.25 : -0.12) : 0;
      e[k] = r() < Math.min(0.97, Math.max(0.03, p + stick));
    });
    if (e.alcohol) { const u = r(); e.alcoholUnits = String(u < 0.35 ? 1 : u < 0.65 ? 2 : u < 0.85 ? 3 : u < 0.95 ? 4 : 5); } else e.alcoholUnits = '';
    if (e.exercise) {
      e.exerciseIntensity = String(1 + Math.floor(r() * 5));
      const t = r();
      e.exerciseTime = [t < 0.4 ? 'morning' : t < 0.6 ? 'midday' : 'evening'];
    } else { e.exerciseIntensity = ''; e.exerciseTime = []; }
    e.caffeineLate = e.caffeine ? r() < 0.35 : null;
    e._wd = wd;
    rows.push(e);
  }
  const metricKeys = Object.keys(RHO);
  metricKeys.forEach((m) => {
    const rh = rho != null ? rho : RHO[m];
    const offsetPrev = ['restingHR', 'hrv', 'sleepHours', 'sleepScore', 'wakeTime'].includes(m);
    let prevEps = normal(r);
    rows.forEach((e, i) => {
      const eps = i === 0 ? prevEps : rh * prevEps + Math.sqrt(1 - rh * rh) * normal(r);
      prevEps = eps;
      const refI = offsetPrev ? i - 1 : i;
      const L = [0, 1, 2, 3].map((k) => rows[refI - k]);
      const y = eps + ((WEEKDAY[m] || {})[e._wd] || 0) + (effect(m, L) || 0);
      e[m] = +(y * 2 + 50).toFixed(3);
    });
  });
  // Mood/Stress sind in der App 1–5 – für die Statistik reicht die stetige Skala.
  let used = rows.slice(3);
  if (missing > 0) used = used.filter(() => r() >= missing);
  used.forEach((e) => delete e._wd);
  const entries = {};
  used.forEach((e) => (entries[e.date] = e));
  return { entries, sorted: used.slice().sort((a, b) => (a.date < b.date ? 1 : -1)) };
}

module.exports = { rng, normal, simulate, appSelection, realisticEffect, intensity, REALISTIC, CUSTOM_HABITS };
