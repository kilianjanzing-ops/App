// Lädt den App-Code aus index.html in eine abgeschottete Node-Umgebung (ohne Browser)
// und gibt die Rechen-Funktionen zurück. React, DOM und Speicher werden durch Attrappen
// ersetzt, die jeden Aufruf schlucken – gerechnet wird mit dem echten App-Code.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const EXPORTS = [
  'APP_VERSION', 'HABITS', 'METRICS', 'CHALLENGE_DAYS', 'INSIGHT_Q',
  'discoverInsights', 'discoverCasualObservations', 'evaluateChallenge', 'autocorrAdjustedCompare',
  'regressIndicator', 'arCorrectedFit', 'olsFit', 'invertMatrix', 'weightedBenjaminiHochberg',
  'tDistTwoTailedP', 'tCriticalTwoTailed', 'betai', 'fDistP', 'waldTest', 'theilSenLine', 'trendAdjusted',
  'insightParts', 'insightDetail', 'insightTags', 'challengeTitle', 'addDays', 'dayNumber', 'niceAxis', 'dateAxisTicks', 'fmtAxisNum'
];

// Attrappe: jede Eigenschaft und jeder Aufruf liefert wieder eine Attrappe.
function dummy() {
  const fn = function () { return proxy; };
  const proxy = new Proxy(fn, {
    get(t, key) {
      if (key === Symbol.toPrimitive) return () => '';
      if (key === 'then') return undefined; // nicht wie ein Promise aussehen
      if (key === 'length') return 0;
      return proxy;
    },
    apply() { return proxy; },
    construct() { return proxy; },
    set() { return true; }
  });
  return proxy;
}

function appScriptFrom(html) {
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const app = scripts.find((s) => s.includes('function discoverInsights'));
  if (!app) throw new Error('Im index.html wurde der App-Code (function discoverInsights) nicht gefunden.');
  return app;
}

function loadApp(file = path.join(__dirname, '..', '..', 'index.html')) {
  const html = fs.readFileSync(file, 'utf8');
  const code = appScriptFrom(html);
  const store = new Map([['health-language', '"de"']]); // geprüft werden die deutschen Texte
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear()
  };
  const React = dummy();
  const ctx = {
    React, ReactDOM: dummy(), document: dummy(), navigator: dummy(), localStorage,
    console, Math, Date, JSON, Intl, Promise, setTimeout: () => 0, clearTimeout: () => {},
    setInterval: () => 0, clearInterval: () => {}, requestAnimationFrame: () => 0,
    Float64Array, Map, Set, WeakMap, Array, Object, Number, String, Symbol, Proxy, Error, isFinite, isNaN
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  ctx.self = ctx;
  vm.createContext(ctx);
  const exportLine = '\n;globalThis.__kveldo = {' + EXPORTS.map((n) => `${n}: typeof ${n} === "undefined" ? undefined : ${n}`).join(', ') + '};\n';
  vm.runInContext(code + exportLine, ctx, { filename: path.basename(file) });
  const api = ctx.__kveldo;
  const missing = ['discoverInsights', 'evaluateChallenge', 'HABITS', 'METRICS', 'APP_VERSION'].filter((n) => api[n] === undefined);
  if (missing.length) throw new Error('Im App-Code fehlen: ' + missing.join(', '));
  return api;
}

module.exports = { loadApp, appScriptFrom };
