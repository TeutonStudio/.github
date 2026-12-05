# Migration PR #11 → aktuelles GraphStudio · 5. Dezember 2026

Basis: Organisations-Main `d666624ef7a4bdc5ff81d43087cf021e822ebd6c`; ursprüngliche PR-Basis `8ce6f2f9883f11db3f17ccbd53416357477cc3c4`; PR #11 Head `9b8594b06d0c9da5618a2119e35f0189c9ae0bb5` (geschlossen, nicht gemergt).
Main enthält inzwischen die gemeinsame Graphkarte, die deklarative Lua-Erzeugung und native Projektionen. Der Patch baut darauf auf und überschreibt weder Pin (0.6.5 / 67c1852) noch Kernvertrag (Form 9, Gebäude 18), Knoten-Canvas, Worker, Geometrie, vorhandene Tests, Pages-Workflow oder Release-Pin.

## Änderungen
- Reine additive Altworkspace-Migration: Identität und Version statt nur synthetischer ID, kanonischer Vergleich, atomarer Konflikt, maximal 500 Versionen ohne Abschneiden, getrennte Entwürfe bei Identitätskollision. Die alte Datenbank und Revisionskontrolle bleiben erhalten.
- Export des ursprünglichen gespeicherten Zustands bei fehlgeschlagener Startup-Migration; keine Speicherung bei diesem Fehler.
- Beim Wechsel PROGRAM → ursprünglicher Geometrie-Ergebnistyp wird die gespeicherte Geometrie wiederverwendet, nicht neu konstruiert.
- Regressionen gegen beide veröffentlichten Dachkantenbeispiele einschließlich nativer Vorschau, Lua-Programm, JSON-Rückimport und Rückkehr zur Geometrie; echte Adaptertests benötigen den generierten Kotlin/JS-Kern.

## Abnahme / Ausführungsstatus
Historische Referenz, nicht neuer Testlauf: [Dach-/Fassadenkanten 23.11.](roof-edges-2026-11-23.md) (712 native Tests, 4 Skips; separater verpflichtender JVM-Rückimport ohne Skip; 389 Browsertests; 39 Austauschfälle; 2 B 180/10016, 6 B 184/11920). [Drag-Performance 22.11.](node-drag-performance-2026-11-22.md): P95 35,05 → 17,16 ms für 96 Knoten, JS 1184,66 → 54,62 ms (historische 0.6.4 Messung); 0.6.5 Integration separat dokumentiert.
- Ausgeführt in isolierter JS-Laufzeit: 9 Compiler-Testfunktionen des aktuellen Main mit kleinem Assertion-Harness (kein Node-Test-Runner, kein Lua-Runtime-Test).
- 6 reine Migrationstestfunktionen ebenfalls in isolierter JS-Laufzeit mit Assertion-Harness bestanden (mit injiziertem Converter-Testdouble, ohne Kotlin). Neue Adaptertests sind im Patch enthalten und noch nicht ausgeführt.
- Native/JVM-, Vite-, Browser-, Performance-, Minecraft-/CCVisual-Laufzeitnachweise sind nicht ausgeführt; Netzwerk im Arbeitscontainer nicht verfügbar.
- Statische Prüfung: Pin und Schema, Build-Runner, Geometrie- und Canvas-Dateien nicht geändert; Veröffentlichungsworkflow nicht geändert.

## Lokale Abnahme (isolierter Checkout; keine Pages-Freigabe)
```sh
cd graphstudio
npm ci
npm test
npm run build
```
Der vorhandene Runner führt JVM-Tests, Browser-Tests und zwingenden JVM-Rückimport aus. Neu: `test/legacy-workspace.test.mjs`, `adapters/copycat/web/test/migration-roof-acceptance.test.js`.
Danach im vorbereiteten Web-Overlay die vorhandenen Browser- und Profilerskripte gemäß Drag-Bericht ausführen. Für beide Fassadenbeispiele visuell die Icons, WALL-Quellen, Walm/Giebel, Umschalten, Undo/Redo, gespeicherte Referenzen und Vorschauvergleich prüfen. Kreuzdach (27 Zellen, Neigung 2:3) separat messen; Kantenworker muss ohne Mesh antworten. Keine neue Geschwindigkeitsbehauptung aus unverändertem Code ableiten. Keine Freigabe ohne realen Testlauf.
