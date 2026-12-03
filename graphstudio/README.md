# GraphStudio – deklarativer Neuaufbau (Alpha)

Dieser **Entwicklungszweig** übernimmt den öffentlichen Copycat-Architecture-Editor (Master, a84da362ce1779732b4de1639c2e02965136719b, 0.6.4) als unveränderliche Buildbasis. Der native Kotlin-Geometriekern bleibt erhalten. Der Build holt genau diesen Commit, integriert den Skriptmodus in dieselbe React-Oberfläche und veröffentlicht nur nach erfolgreicher Prüfung des Copycat-Austauschkorpus. Kein separater leerer Commit auf main.

## Bedienung

- `npm test`: Compiler-Regressionsfälle.
- `npm run build`: öffentlicher Quellcheckout, JVM-Tests, Browser-Tests, JVM-Rückimport, Vite.
- `npm run preview`: lokaler statischer Build, Port 4317.
- Öffentliche Route nach erfolgreicher Freigabe: `/copycat/?editor=script` (bisherige Copycat-Route bleibt).

Der Skriptmodus verwendet denselben GraphStudio-Rahmen, React Flow, Stil, IndexedDB-Arbeitsbereich und Sicherung. Skriptversionen sind in der Bibliothek sichtbar. Mit dem Ergebnisknoten „Programm“ wird ein Skript zusammengesetzt: Sequenz, Bedingung, While, Wiederholung, Aktionen und typisierte Werte. Reihenfolge folgt der sortierbaren Eingangsliste. Es gibt keine sichtbaren Ablaufleitungen. Mehrfach benutzte stabile Ausdrücke werden beim ersten Bedarf im passenden Gültigkeitsbereich als lokale Variable erzeugt; dynamische Sensorwerte bleiben bei jeder Nutzung aktuell. Die Lua-Vorschau führt nichts aus. JSON und Lua sind exportierbar.

## Prüfgrenze

Dies ist ein **Teilprototyp**, kein fertiger Ersatz für das bisherige Organisations-GraphStudio. Der öffentliche Master von Copycat-Architecture ist älter als der bisherige Organisationsadapter. Dessen neuere Form-/Gebäudefunktionen, Dokumentformate und gespeicherte Entwürfe müssen vor einem produktiven Austausch migriert und gegengetestet werden. Die bisherige Organisationsversion wurde auf dem Zweig `backup/graphstudio-before-rebuild-2026-12-03` bewahrt.

44 Knotendefinitionen einschließlich Programm, universell verwendbarer Grundwerte, Operatoren und ausgewählter CC:Tweaked-Methoden. Noch nicht vollständig: ein semantisch gemeinsamer universeller Knotenkatalog und Graphreferenzen zwischen beiden Fachkernen; getrennte Kategorien für Segment-/Universalgraphen; Lua-Import, Funktionen, Variablen, Ereignisse, Mehrfachrückgaben, Metagraphen; vollständiger API-Katalog; native CCVisual-Anbindung und Cobalt-/Minecraft-Abnahme. Der experimentelle Browsercompiler ist nur für diese eingeschränkte deklarative Teilmenge zuständig. Die bisherigen Alpha-Quellen bleiben im Sicherungszweig erhalten. **Kein Produktivwechsel vor diesen Prüfungen.**
