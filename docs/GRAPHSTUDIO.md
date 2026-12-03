# GraphStudio: deklarative Skriptgraphen und gemeinsamer Neuaufbau

## Ziel

Ein Editor, eine Bibliothek, ein gemeinsames Typ- und Anschlusssystem für Copycat-, Segment-, Gebäude-, universelle und CC:Tweaked-Skriptgraphen. Der Nutzer verbindet Werte, keine klassischen Kontrollflussleitungen. Aktionen sind komponierbare Skriptwerte. Sortierte Sequenzeingänge, Bedingungen, Schleifenkörper und Datenabhängigkeiten liefern die notwendige Ausführungssemantik. Unabhängige Seiteneffekte ohne Reihenfolge dürfen nicht willkürlich sortiert werden.

## Entwicklungszweig

Die erste Alpha nutzt den gepinnten Copycat-Architecture-Master a84da362ce1779732b4de1639c2e02965136719b als Buildbasis; der Organisationsstand ist gesichert. Die Skriptansicht wird im gleichen React-Flow-Arbeitsplatz geöffnet. Die gemeinsame Bibliothek führt Skriptversionen neben den Geometriegraphen. Der Lua-Compiler erzeugt lokale Zwischenergebnisse für mehrfach genutzte stabile Ausdrücke im sicheren Gültigkeitsbereich. Sensorabfragen sind standardmäßig live; keine spekulative Auswertung von nicht gewählten Zweigen. Lua wird im Browser nur erzeugt, nicht ausgeführt.

## Abnahmekriterien vor Veröffentlichung

1. Upstream-Funktionen des neueren Organisationsadapters inventarisieren und ohne Datenverlust übernehmen; Migration alter IndexedDB-Entwürfe, Versionen und Sicherungen prüfen.
2. Gemeinsamen Typvertrag (COUNT/INT, Positionskoordinaten in hB vs. Weltkoordinaten, numerische Semantik) mit beiden nativen Fachkernen verifizieren. Universalgraphen als versionierte, rein wertbasierte Referenzen in beiden Zielumgebungen verwenden.
3. Deklarative Skriptkomposition in den nativen CCVisual-Graph/Compiler übersetzen; interne Kontrollflussrepräsentation beibehalten, aber nicht editieren lassen. Zustandslesungen, Mutation, Yield, Rückgaben, Schleifenindizes, Funktionen, Events, Parallelität und Fehler semantisch testen.
4. CC:Tweaked-Katalog versionsgebunden und vollständig aus Dokumentation/Quellcode ableiten; Drittmod-APIs separat und nicht Teil des Basiskatalogs.
5. Lua → AST → deklarativer Graph → Lua mit Cobalt prüfen; Roh-Lua als expliziter und konservativer Fallback für nicht rekonstruierbare Abschnitte. Niemals unbekannten Code ausführen oder still verwerfen.
6. Graphen als Datenwerte (GRAPH, NODE, CONNECTION) und Generatorgraphen ermöglichen; Codegenerierung, Kompilierung und Ausführung trennen.
7. Browser-, JVM-, CCVisual-, Cobalt- und Minecraft-Tests ausführen; Bibliotheksmigration, Fehlerfälle, große Graphen und UI im gleichen Stil prüfen. Erst dann main aktualisieren und Pages freigeben.

## Aktueller Teilprototyp

Siehe [GraphStudio README](../graphstudio/README.md) für Umfang und Grenzen. Die produktive Seite bleibt bis zur erfolgreichen Migration und Abnahme auf dem bisherigen Stand.
