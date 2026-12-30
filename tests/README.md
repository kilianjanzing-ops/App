# Tests für Kveldo

Automatische Prüfung, dass die Auswertung rechnet, was sie soll. Läuft auf GitHub bei jeder Änderung
(„Actions“ → „Tests“) und vor jedem App-Bau („Android-App bauen“ baut nur nach grünen Schnelltests).

| Datei | Was wird geprüft | Dauer |
|---|---|---|
| `01-rechenbausteine.js` | t-/F-Verteilung, Regression, AR-Korrektur, Benjamini-Hochberg, Theil-Sen, Datum über Zeitumstellung – gegen Referenzwerte aus SciPy/NumPy | < 1 s |
| `02-konsistenz.js` | Version in `index.html` = Version in `sw.js`, Manifest, Icons, Schriften, vendor-Dateien vorhanden | < 1 s |
| `03-golden.js` | Drei feste Beispiel-Tagebücher → Ergebnis muss genau `golden.json` entsprechen; unabhängig von der Zeitzone | ~1 s |
| `04-simulation.js` | Tausende simulierte Tagebücher mit bekannter Wahrheit: Fehlalarme selten, echte Wirkungen werden gefunden (Haupttest, Menge, Wirkungsverlauf, Trainingslast, Zeitpunkt, Challenges) | 3–5 Min. |
| `smoke.js` | App im echten Browser: neuer Nutzer, Nutzer mit 4 Monaten Daten, Erkenntnisse, Details, Info-Seite, Challenges – ohne Fehlermeldungen | ~30 s |

## Selbst ausführen (Node 18+, keine Zusatzpakete)

```
node tests/run.js             # alles außer Browser
node tests/run.js --schnell   # ohne Simulationen
node tests/smoke.js           # Browser (vorher einmal: npm install --no-save playwright && npx playwright install chromium)
```

## Wenn „gespeicherte Ergebnisse“ rot sind

Die Auswertung liefert für die Beispiel-Tagebücher etwas anderes als vorher.
- **Ungewollt** (z. B. nach einer Änderung an der Oberfläche): Fehler suchen.
- **Gewollt** (Algorithmus geändert): Info-Seite „So rechnet die App“ prüfen und anpassen, dann
  `node tests/run.js --golden-neu` ausführen und `tests/golden.json` mit hochladen.

Die Simulationen haben bewusst Abstand zu den gemessenen Werten – sie schlagen an, wenn sich Fehlalarme
oder Trefferquote spürbar verschlechtern (z. B. wenn die Korrektur für aufeinanderfolgende Tage fehlt).
