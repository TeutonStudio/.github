# GraphStudio

Gemeinsamer Browsereditor für Copycat-Formen, Gebäude, Sublevel-Fahrzeuge und Lua-Programme für CC:Tweaked. Der Copycat-Fachkern **0.6.5** ist auf Commit `67c1852a969595221340ace78bbb37f8ed23c1fe` festgelegt. Lua-Erzeugung ist experimentell.

[GraphStudio öffnen](https://teutonstudio.github.io/.github/copycat/?editor=graph) · [Sublevel-Designer](https://teutonstudio.github.io/.github/copycat/?editor=graph&result=sublevel) · [Veröffentlichter Build](https://github.com/TeutonStudio/.github/releases/tag/graphstudio-2027-01-01.3)

## Starten und prüfen

```sh
npm ci
npm test
npm run build
npm run preview
```

Lokal: `http://127.0.0.1:4317/copycat/?editor=graph`. Alte URLs mit `editor=form`, `editor=building` oder `editor=script` öffnen denselben Arbeitsplatz. Node.js ab 22.12 und Java 21 sind erforderlich. Der Build prüft den öffentlichen Quellpin, JVM-Regressionen, Browsermodell-Tests und den JVM–Browser–JVM-Austauschkorpus. Er veröffentlicht nichts.

Unter **Bibliothek → Beispiel öffnen → Gemeinsame Anzahl · Segment und Lua** liegt ein bearbeitbares Beispiel: Derselbe Anzahlknoten steuert ein Segment und eine Lua-Wiederholung. Den Ergebnistyp zwischen **Lua-Programm** und **Segment** umstellen, um beide Ausgaben zu prüfen.

## Sublevel-Designer

Unter **Bibliothek → Beispiel öffnen → Kettenradreihe · Sublevel** steuert der Gruppeneingang **Länge** die Position des Endrads und die Anzahl der Laufrollen. Der Standardwert 7 ergibt zwei Antriebsräder und fünf Laufrollen. Der [Aufbau der Zahlenleitungen](SUBLEVEL.md#kettenradreihe-mit-veränderlicher-länge) zeigt auch die Prüfung für Längen unter 2.

Über **Sublevel** oder **Ausgabetyp → Sublevel** wählst du den Fahrzeugbau als Ergebnis der gemeinsamen Graphkarte. Über **+ Knoten → Sublevel · Blöcke** ergänzt du Bauteile direkt neben Lua und Copycat. Unter **Inspektor → Anbauen** wählst du bis zu sechs unabhängige Seitenausgänge je Block. Die **Wellenstrecke** zeigt Blockseiten, verbundene Baugruppen und veränderbare Blockreihen. Weitere Beispiele sind **Kettenbohrer laden** und **Pultdemo · 42**. Die [Anleitung zu Baugruppen, Bauplänen und Inbetriebnahme](SUBLEVEL.md) erklärt, wie Graphstudio, CC-Aeroworks und TeutonLib zusammenspielen.

Die lokale Vorschau liest mit Python 3 Modelle und Texturen direkt aus den Create- und Add-on-JARs der PrismLauncher-Instanz TerrA. Für einen anderen Mod-Ordner setze `GRAPHSTUDIO_MODS_DIR`. Fehlen die Mod-Dateien, bezieht die [3D-Vorschau](SUBLEVEL.md#texturen-in-der-3d-vorschau) die Blockgrafiken bekannter Mods bei Bedarf von Modrinth und GitHub. Verlinkte Repositories und unter **Meine Bibliotheken → Materialien** geladene ZIP-Pakete und Mod-JARs haben Vorrang. Graphstudio liefert kein eigenes Texturpaket mit.

## Eigene Argumentprüfungen

Über **+ Knoten → Fehler** kann eine Funktion bei einem wahren Vergleich mit einer eigenen Meldung abbrechen. **Fehler · Baugruppe** prüft Ausdrücke wie `=Eingang < 2` für jeden aktiven Aufruf. **Fehler · Lua** löst im ausgeführten Skript einen Lua-Fehler aus. Die [Anleitung zu Argumentprüfungen](SUBLEVEL.md#eigene-fehlermeldungen-für-argumente) zeigt die drei Varianten.

## Eine Karte, ein Ergebnis

Form-, Segment-, Gebäude-, Wert- und Skriptknoten können gleichzeitig auf derselben Karte liegen. **+ Knoten** öffnet die gemeinsame Suche; die Kategorie **Skripte und CC:Tweaked** enthält deklarative Aktionen, Bedingungen, Sequenzen und Schleifen. Es gibt keine getrennten Graph-Tabs und keine sichtbaren Kontrollflussleitungen.

Der einzige Ergebnisknoten entscheidet über die Ausgabe. **Ausgabetyp → Lua-Programm** übernimmt einen angeschlossenen Skriptwert und zeigt Lua. Ein Geometrie-Ausgabetyp verwendet die native Vorschau. Beim Typwechsel bleiben die übrigen Knoten und die zuletzt verbundenen Programm-/Geometrieergebnisse erhalten; Undo/Redo umfasst den vollständigen Kartenzustand.

Ganzzahl-, Anzahl-, Boolean- und Positionswerte stehen beiden Bereichen zur Verfügung. Statische Werte für Lua werden vom Kotlin-Kern ausgewertet: Ganzzahldivision, Überlaufprüfung und hB-Koordinaten werden nicht in JavaScript nachgebaut. 16 hB entsprechen einem Block; eine automatische Umrechnung in CC-Weltkoordinaten findet nicht statt. Sensor- und andere Laufzeitwerte dürfen keine statische Geometrie speisen.

## Dateien und Bibliothek

Gemischte Karten verwenden das Browserformat `graphstudio.graph`, `studio.schema: 1`. Es bewahrt die nativen Geometrie-DTOs, zusätzliche `LUA_`-Knoten, deren benannte Verbindungen und den inaktiven Ergebniszustand. Die Geometrieprojektion entfernt Skriptknoten ausschließlich für native Berechnungen und den ausdrücklich benannten Minecraft-Export. **Graph-JSON exportieren** erhält immer die ganze Karte; **Lua exportieren** erzeugt `main.lua` für ein Programm-Ergebnis.

Für Skriptkarten erzeugt der Dateidialog **Graphpaket für CCVisual**. Die `.graphpack`-Datei hat ein versioniertes Manifest mit Lua-Einstieg, exakten Graphreferenzen und verwendeten CC-Knoten. Importierte Lua-Projekte behalten ihren Projektdateisatz auch für dynamisch bestimmte Modulpfade. CCVisual öffnet die Datei am Programmiercomputer über **Datei → Graphpaket importieren**.

Unter **Bibliothek → Verlinkte Mods** kann ein öffentliches GitHub-Repository mit Zweig, Tag oder Commit verknüpft werden. GraphStudio fixiert den Commit und liest optional `ccvisual.api.json` mit `schema: 1` und einer Liste `calls`. Jeder Eintrag beschreibt `receiver` (`peripheral`, `nickname`, `global` oder `module`), gegebenenfalls `api`, `method`, `arguments` mit Name und Typ sowie `output` (`SCRIPT` oder ein Werttyp). Fehlt das Manifest, versucht GraphStudio, Deklarationen mit erkennbarem CC-Empfänger und `@LuaFunction` in Java und Kotlin zu finden. **CC-Aufruf** zeigt die gefundenen Knoten und bietet einen frei konfigurierbaren Aufruf für dynamische Methoden.

Bestehende Form-/Gebäudekarten öffnen weiterhin über die 0.6.5-Konverter. Alpha-Dateien im Format `graphstudio.declarative-lua` und gespeicherte `scriptDraft`/`scriptVersions` werden mit ihren IDs, Positionen und Versionsnummern in dieselbe Bibliothek übernommen. Wiederholte Migration erzeugt keine weiteren Einträge. Browserrevisionen und Konfliktschutz bleiben erhalten. Backups vor einem Wechsel des Website-Ursprungs exportieren.

Projekte der früheren lokalen CCVisual-Alpha (`graphstudio.ccvisual.alpha`) benötigen zum Öffnen und Exportieren den [damaligen Stand des Organisationsrepos](https://github.com/TeutonStudio/.github/blob/8ce6f2f9883f11db3f17ccbd53416357477cc3c4/graphstudio/README.md).

### CC-Aeroworks und Pult-Demos

Unter **CC-Aeroworks → Deskcomputer und Pult-Demos** die Nummer der freien Anzeige und eine Zahl eingeben. **Zahl als Graph öffnen** erzeugt ein bearbeitbares Programm. **Touch-Graph öffnen** wartet in einer Schleife auf Berührungen und zeigt die angetippte Spalte an. Dafür einen Advanced-Computer und ein Advanced-Display verwenden.

Der Knoten `peripherals.getDisplayTarget` setzt den erweiterten CC-Aeroworks-Build voraus. Er liefert Pult und Socket zusammen, zählt ab 1 in der Reihenfolge der stationären Pultreihe und überspringt gebundene Anzeigen. Den Aufruf in der Sequenz vor dem Schreibschritt einfügen. **Graph-JSON exportieren** speichert die Karte zur weiteren Bearbeitung. Das Programm über **Lua exportieren** oder **Graphpaket für CCVisual** auf den Pultcomputer übertragen. Die Touch-Schleife lässt sich mit Strg+T beenden.

Die gemeinsame Knotenpalette enthält **CC-Aeroworks** mit dem öffentlichen Lua-Vertrag von Version 1.6.0. Aktionen mit Rückgabe in die Sequenz aufnehmen und danach den zugehörigen Rückgabeknoten verbinden. Diese Verbindung übernimmt den bereits erzeugten Wert. Optionen für optionale Argumente und direkte Handles stehen am jeweiligen Knoten.

**CC-Aeroworks → Pult-Demos** öffnet die 13 bearbeitbaren Originalprogramme und die typisierten Beispiele. Die Bibliothek zeigt, ob ein Programm auf einem verkabelten oder eingebetteten Computer läuft oder als Display-Handler gebunden werden soll. **Lua exportieren** erzeugt die Datei für CraftOS. **Export …** erzeugt den Graphpack für CCVisual. Ein Display-Handler wird im Pult einem Display zugewiesen.

Der Build vergleicht die Prüfsummen von Katalog und Demos mit `aeroworks/source.json`. Änderungen aus dem CC-Aeroworks-Checkout lassen sich mit `node scripts/aeroworks-demos.mjs --sync /pfad/zu/CC-Aeroworks` übernehmen.

## Referenzen betrachten und weiterbearbeiten

Ein Doppelklick auf eine Graphreferenz oder **Referenzierten Graph öffnen** im Inspektor öffnet deren genaue Version auf demselben Canvas. Der Breadcrumb darüber zeigt die Graphnamen und ergänzend die Version. Seine Einträge und **Zurück** führen zu den übergeordneten Graphen; Auswahl, Canvas-Ausschnitt, Vorschauziel und Undo/Redo bleiben erhalten. Feste Versionen sind schreibgeschützt. Die Ansicht zeigt die ursprüngliche Definition mit ihren Standardwerten, unabhängig von den Argumenten der Referenzinstanz.

**Unversioniert** bezeichnet den automatisch im Browser gesicherten, bearbeitbaren Arbeitsstand eines Graphen. Ein vorhandener Arbeitsstand wird wiederhergestellt. Fehlt er, beginnt er bei der neuesten bekannten festen Version, auch wenn gerade eine ältere Referenz betrachtet wird. **Als vN speichern** erzeugt ausdrücklich eine feste Version; ohne weitere Änderungen entspricht sie dem Arbeitsstand. Referenzen in anderen Graphen behalten ihre bisherige Versionsbindung.

Der **Copycat-Grundform**-Knoten bietet ausschließlich Grundformen an. Gespeicherte Copycats und Formdateien werden über allgemeine Graphreferenzen eingesetzt. Vorhandene Copycat-Referenzen bleiben lesbar und können ebenfalls über den Breadcrumb geöffnet werden; unveränderliche Versionen werden dafür nicht umgeschrieben.

Native Referenzen liefern ihre eingebetteten `graphDefinitions`. Neue gemischte Referenzen und ältere Gruppenformate erhalten zusätzlich ihre ursprüngliche Definition samt Ressourcen unter `studio.referenceSources`. Dieser optionale Bestandteil des Browserformats bleibt beim JSON-Export erhalten. Fehlt bei einer alten Referenz die Quelle, kann nur dieselbe Version aus der Bibliothek verwendet werden; andernfalls erscheint eine Diagnose. Eine neuere Version wird niemals stillschweigend geöffnet.

## Prüfgrenze

Der Browser erzeugt Lua. CC:Tweaked führt es im Spiel aus. Die aktuelle CCVisual-Implementierung übernimmt die Graphpakete und veröffentlicht den gespeicherten Stand zur Ausführung. Bestehende native Graphreferenzen behalten ihre geprüften Schnittstellen; gemischte Referenzen werden als versionierte, eingefrorene Gruppen eingebettet.

GitHub Pages veröffentlicht das in [pages-release.json](pages-release.json) ausgewählte ZIP-Artefakt nach Prüfung seiner SHA-256-Summe.

## cc-mek-scada als Graphprojekt betrachten

Der lokale Import nimmt die Lua-Dateien aus dem Upstream-Commit `46b42c04c5d894384aa07c209b53c0932e0a8dcd` und erzeugt Graphen für Ordner, Dateien und einzelne Funktionen. Versionierte Graphreferenzen verbinden Definitionen, Modulimporte, Programmeinstiege und statisch aufgelöste Funktionsaufrufe. Der Inspektor zeigt die Lua-Quelle und kennzeichnet Aufrufe ohne statisch aufgelöstes Ziel. Die Projektübersicht führt über **Im Graph-Editor bearbeiten** auf die gemeinsame Graphkarte.

```sh
npm ci
npm run lua:scada -- /pfad/zu/cc-mek-scada
npm run preview
```

Der Checkout muss den festgelegten Commit enthalten. Die Projektdatei landet unter `.cache/lua-projects/cc-mek-scada.json`. Die lokale Ansicht öffnet sich unter `http://127.0.0.1:4317/copycat/?editor=graph&luaProject=cc-mek-scada`.

Im normalen Editor sind Zuweisungen, Aufrufe, Schleifen, Bedingungen und ihre Ausdrücke als Lua-Syntaxknoten verbunden. Große Ausdrücke und Funktionsdefinitionen öffnen sich als Teilgraphen. **Lua-Knoten suchen** wählt einen Knoten aus und zentriert die Karte. Im Inspektor lassen sich etwa Literale und Operatoren bearbeiten, Anweisungen umordnen und Eingänge neu verbinden. Die Lua-Felder übernehmen Änderungen beim Verlassen des Felds oder mit Strg+Enter.

**Lua exportieren** schreibt den ausgewählten Modul- oder Funktionsgraphen. Moduldateien übernehmen geänderte eingebettete Funktionsdefinitionen aus ihren Arbeitsständen. Aufrufe und Modulimporte behalten die Lua-Syntax für den ursprünglichen Pfad. Beim Versionsspeichern und Graph-JSON-Export wird der eingebundene Quelltext festgehalten. Der Lua-Export wird geparst. Ausführung im Minecraft- oder ComputerCraft-Emulator ist ein separater Schritt.

## Tankliste auf dem Touchdisplay

[CC-Aeroworks → Tankliste mit Live-Füllstand](https://teutonstudio.github.io/.github/copycat/?editor=graph&luaProject=cc-aeroworks&example=tankliste) öffnet den editierbaren Display-Handler. Die vier Knoten **Touchliste steuern**, **Speicher auslesen**, **Tankfüllstand berechnen** und **Speicherliste anzeigen** bilden eine gemeinsame Kette für Tipp, Wischen und `onRefresh`. Am ersten Knoten lässt sich das Intervall von 1 bis 60 Sekunden einstellen. Den Füllstandsknoten kann man für eine reine Mengenliste überbrücken.

Der Export benötigt den erweiterten CC-Aeroworks-Build mit diesen vier `touchdisplay`-Funktionen. In CCVisual das Graphpaket veröffentlichen, das erzeugte Lua auf den Advanced-Pultcomputer kopieren und am Display unter **Display-Steuerung** auswählen.

## Schrift, SVG und Tankmonitor

[Schrift mit automatischer Größe](https://teutonstudio.github.io/.github/copycat/?editor=graph&luaProject=cc-aeroworks&example=schrift) passt die Schrift an die aktuelle Pixelzahl an. Im Knoten **Schrift anzeigen** den Text ändern und den Bereich in Prozent angeben. **SVG anzeigen** skaliert einfarbige Symbole proportional. **SVG in Pixel umwandeln** liefert das Raster für eigene Zeichenabläufe. Das unterstützte SVG-Profil und ein Testsymbol stehen bei den [Display-Beispielen](https://github.com/TeutonStudio/CC-Aeroworks/tree/master/examples/graphstudio/panel).

Der [Tankmonitor](https://teutonstudio.github.io/.github/copycat/?editor=graph&luaProject=cc-aeroworks&example=tankmonitor) zeigt Füllstand, Alarm, Durchfluss und Restlaufzeit. **WEITER** wechselt zwischen Übersicht und Verlauf. Für die neuen Knoten ist der [aktualisierte CC-Aeroworks-Quellstand](https://github.com/TeutonStudio/CC-Aeroworks/commit/dae88933ab0df14ef9f49ea79a29e447692c53d3) erforderlich. Die ursprüngliche Mod-JAR v1.6.0 enthält diese Funktionen noch nicht.
