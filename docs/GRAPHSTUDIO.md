# GraphStudio: deklarative Skriptgraphen und gemeinsamer Neuaufbau

## Ziel

Ein Editor, eine Bibliothek, ein gemeinsames Typ- und Anschlusssystem für Copycat-, Segment-, Gebäude-, universelle und CC:Tweaked-Skriptgraphen. Der Nutzer verbindet Werte, keine klassischen Kontrollflussleitungen. Aktionen sind komponierbare Skriptwerte. Sortierte Sequenzeingänge, Bedingungen, Schleifenkörper und Datenabhängigkeiten liefern die notwendige Ausführungssemantik. Unabhängige Seiteneffekte ohne Reihenfolge dürfen nicht willkürlich sortiert werden.

## Entwicklungszweig

Die gemeinsame Graphkarte basiert auf dem gesicherten Organisationsadapter `8ce6f2f9883f11db3f17ccbd53416357477cc3c4` und dem öffentlichen Copycat-Kern 0.6.5 (`67c1852a969595221340ace78bbb37f8ed23c1fe`). Geometrie und deklarative Skripte verwenden denselben Canvas, Katalog, Inspektor und Dateidialog. Ein Ergebnisknoten wählt die Ausgabe; es gibt keine getrennten Form-, Gebäude- oder Skriptansichten.

Das versionierte Browserformat bewahrt native Geometrie und Skriptknoten zusammen. Native Berechnungen erhalten eine Geometrieprojektion; gemeinsame statische Ganzzahlen, Anzahlen, Boolean- und hB-Positionswerte werden vom Kotlin-Kern für die Lua-Projektion ausgewertet. Laufzeitabhängige Skriptwerte können keine statische Geometrie speisen. Der Lua-Compiler erhält die bisherige verzögerte Auswertung und die Live-Semantik von Sensorabfragen. Er führt keine Programme aus.

Alte Geometriedokumente sowie Alpha-Skriptdateien und gespeicherte Skriptversionen werden in derselben Bibliothek geöffnet. Graph-JSON erhält die gesamte Karte; ein expliziter Minecraft-Export enthält nur die native Projektion. Prüfungen und Bedienung stehen im [Graphstudio README](../graphstudio/README.md).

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
