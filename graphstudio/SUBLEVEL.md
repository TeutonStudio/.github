# Sublevel-Designer

## Einstieg

[Sublevel online öffnen](https://teutonstudio.github.io/.github/copycat/?editor=graph&result=sublevel) · [Lokalen Entwicklungsserver öffnen](http://127.0.0.1:4317/copycat/?editor=graph&result=sublevel)

Wähle am Ergebnisknoten **Ausgabetyp → Sublevel** oder klicke in der Werkzeugleiste auf **Sublevel**. Lua-, Copycat- und Blockknoten liegen gemeinsam auf der Graphkarte. Der Inspektor und die 3D-Vorschau bleiben am gewohnten Platz.

Über **+ Knoten → Sublevel · Blöcke** findest du die Knoten für Fahrzeuge und ihre Prüfungen. Die Suche erfasst alle Katalogseiten. Wähle einen Knoten aus und ziehe ihn auf die Karte oder füge ihn mit dem Knopf unten rechts ein. Bei **Block** wählst du anschließend ein Bauteil. Für die Beispiele klicke auf eine freie Stelle der Karte oder auf das Sublevel-Ergebnis.

- **Wellenstrecke** zeigt, wie ein Motor, eine veränderbare Reihe aus vier Wellen und ein Getriebe verbunden sind. Die Einpassen-Schaltfläche unten links auf der Graphkarte zeigt alle Anschlüsse. Im Vorschaufenster zeigt **Graph** das Ergebnis und **Selektiert** die gewählte Baugruppe.
- **Kettenbohrer laden** öffnet die Konstruktion aus TerrA mit 43 Fahrzeugblöcken und sieben Teilen des Bohrkopfs. Die beiden Ketten rufen dieselbe Funktion auf. Der Kreativmotor bleibt erhalten. Der Bohrer enthält die Pultbelegung der Vorlage und keinen erfundenen Fahrcode.
- **Pultdemo · 42** verbindet den eingebauten Advanced Computer mit dem vorhandenen Lua-Beispiel „42 aufs Pult“. Nach dem Einrichten erscheint die Zahl auf der Anzeige.
- **Graph-JSON exportieren** speichert die komplette Karte mit Baugruppen, Berechnungen, ursprünglicher Geometrie und Skript. **Projekt-JSON** überträgt den Fahrzeugteil zwischen Karten. Zahlen und Bedingungen aus der Graphkarte werden dabei als aktuelle Werte gespeichert. Lokale Parameterausdrücke bleiben erhalten. Die Option „Aktueller Lua-Graph“ bezieht sich jeweils auf das Skript der Zielkarte. Ein zugewiesener Bibliotheksgraph wird als Kopie mitgespeichert.
- Das Laden einer Vorlage ersetzt den Fahrzeugteil der Karte. Rückgängig und Wiederholen arbeiten auf der gemeinsamen Kartenhistorie.

## Mit Blöcken und Seiten bauen

| Knoten | Eingänge | Ausgang | Bedienung |
| --- | --- | --- | --- |
| **Block** | – | Block und 0 bis 6 Seiten | Über **+ Block** ein Bauteil auswählen. Im Inspektor unter **Anbauen** die benötigten Seitenausgänge aktivieren. |
| **Blockseite** | Block | Seite | Eine weitere Fläche oder ein bestimmtes Exemplar auswählen. Bei einer Baugruppe zuerst den Ursprungsblock wählen. |
| **Block aneinander** | 2 Blöcke und 2 Seiten oder 3 Blöcke und 4 Seiten | Block | Die Anzahl im Inspektor wählen. Bei drei Blöcken hat der mittlere zwei unabhängige Anbauseiten. |
| **Blockreihe** | Block, Seite, Anzahl | Block | Die Anzahl schließt das Original ein. Optional im Inspektor **Bei 0 die Reihe auslassen** aktivieren. |
| **Wenn … dann … sonst** | Wenn wahr, Bedingung, Wenn falsch | Block | Im Modus **Sublevel** zwischen zwei Blöcken oder Baugruppen wählen. |
| **Anzahl** | – | Anzahl | Eine Zahl für mehrere Reihen, Gruppeneingänge, Vergleiche und Rechnungen verwenden. |
| **Fehler** | Baugruppe (optional), Fehler wenn | Baugruppe bei **Akzeptabler Fehler** | Im Inspektor den Schweregrad wählen. Ein Wahrheitswert oder lokaler Ausdruck steuert die Meldung. |

Der türkisfarbene Blockausgang bleibt immer sichtbar. Unter **Inspektor → Anbauen** kannst du jede Seite einzeln ankreuzen. **Alle** schaltet die sechs gelben Ausgänge frei. **Keine** blendet sie aus. Bei Funktionsaufrufen kannst du aus den freigegebenen Anschlüssen wählen.

- Bei einer einzelnen Seite lässt sich die Fläche weiterhin im Knoten wechseln. Die Leitungen wechseln mit.
- Bei mehreren Seiten erhält jede Fläche einen eigenen gelben Ausgang. Klicke den Namen einer Seite an, um sie für **+ Blockreihe** oder **+ Anbauen** zu wählen. Im Inspektor der Reihe oder Verbindung erscheint jede aktivierte Seite separat.
- Das Abwählen einer Seite trennt nur ihre direkten Leitungen. Mit **Rückgängig** stellst du die Auswahl und diese Leitungen wieder her. Verbindungen über **Blockseite** bleiben davon unabhängig.

**Schnelltest** mit zwei Knoten. Setze eine Welle mit **+ Block** auf eine leere Karte. Wähle im Wellenknoten **Ost** und klicke mit ausgewählter Welle auf **+ Blockreihe**. Graphstudio verbindet Block und Seite direkt. Gib im Reihenknoten `4` ein und wechsle an der Welle auf **Oben**. Die vier Exemplare liegen jetzt übereinander. Die Richtung der Reihe und die Achse des Bauteils sind getrennt einstellbar. Für vier ineinandergreifende senkrechte Wellen wähle zusätzlich die Achse **Y**.

Der Eingang **Blöcke** am Ergebnisknoten übernimmt automatisch alle freien Blockausgänge. Ziehst du selbst eine Leitung zu diesem Eingang, wählst du den auszugebenden Zweig. Weitere Leitungen nehmen zusätzliche Zweige auf. Über **Alle freien Blockausgänge übernehmen** im Ergebnisinspektor stellst du die automatische Auswahl wieder her. **Pultprogramm** bleibt der Anschluss für Lua.

### Zwei oder drei Blöcke aneinanderfügen

Wähle **Block aneinander → Inspektor → Anzahl der Blöcke**. Bei `2` bleibt Block 1 stehen. Graphstudio setzt die gewählte Seite von Block 2 an die gewählte Seite von Block 1. Bei `3` erscheinen alle sieben Eingänge in dieser Reihenfolge.

**Block 1 · Seite 1 · Seite 2 · Block 2 · Seite 3 · Seite 4 · Block 3**

Aktiviere am mittleren Block unter **Anbauen** zwei Flächen. Verbinde **Seite 2** mit der Fläche für Block 1 und **Seite 3** mit der Fläche für Block 3. **Seite 4** kommt von Block 3. Für eine Ecke wählst du zum Beispiel am mittleren Block West und Süd. Beide Flächen drehen sich mit dem Block.

Du kannst auch zwei oder drei Blöcke mit **Umschalt + Klick** markieren und **+ Block aneinander** wählen. Beim Wechsel von `3` auf `2` trennt Graphstudio nur **Seite 3**, **Seite 4** und **Block 3**. Die Quellknoten bleiben erhalten. **Rückgängig** stellt die drei Eingänge samt Leitungen wieder her.

### Eine Wellenstrecke konstruieren

1. Setze mit **+ Block** einen Kreativmotor, eine Welle und ein Getriebe. Jeder Block hat einen eigenen Knoten.
2. Stelle den Seitenausgang der Welle auf **Ost**. Klicke mit ausgewählter Welle auf **+ Blockreihe**. Gib als Anzahl `4` ein.
3. Wähle am Motor **Ost**. Markiere den Motor und mit **Umschalt + Klick** die Reihe. **+ Block aneinander** verbindet die Eingaben. Die Reihe erhält einen eigenen Seitenknoten. Wähle dort für die Welle **West**. Die erste Welle liegt nun am Motor.
4. Stelle das Getriebe auf **West**. Wähle den Verbinder und erhöhe **Anzahl der Blöcke** auf `3`. Wähle für **Seite 3** die Ostseite der Welle, für **Seite 4** die Westseite des Getriebes und für **Block 3** das Getriebe. Es sitzt jetzt am anderen Ende der Wellenreihe.
5. Ändere die Anzahl von `4` auf `1`. Es bleiben Motor, eine Welle und Getriebe. Mit `6` siehst du insgesamt acht Blöcke. Der violette Eingang akzeptiert eine separate **Anzahl** oder einen vorhandenen Zahlenoperator mit einem statischen Ergebnis vom Typ **Anzahl** oder **Ganzzahl**. Ohne Leitung gilt der Wert im Reihenknoten.

Bei einer Baugruppe entspricht der Abstand zweier Kopien ihrer gesamten Ausdehnung in Reihenrichtung. Jeder Blockeingang eines Verbinders nimmt auch bereits verbundene Gruppen an. Die ausgewählte Fläche dreht sich mit ihrer Gruppe. Bei wiederholten Blöcken wird standardmäßig das äußerste Exemplar in Seitenrichtung verwendet. Über **Exemplar** am Seitenknoten kannst du ein bestimmtes wählen.

Klicke in der 3D-Vorschau auf eine Fläche am Modell. **+ Anbauen** verbindet die passenden Seiten automatisch. Eine bisher ausgeblendete Seite wird beim Anbauen zusätzlich aktiviert. Bereits verbundene Flächen bleiben erhalten. Für ein bestimmtes Exemplar einer Reihe erzeugt Graphstudio bei Bedarf einen eigenen Seitenknoten. Die gelbe Markierung zeigt die gewählte Fläche.

Die automatische Drehung gilt für Block 2 und gegebenenfalls Block 3. Falls keine zulässige Drehung möglich ist, weist Graphstudio darauf hin. Bei ausgeschalteter Automatik behalten die Blöcke ihre Orientierung. **Lage von Block 2 fixieren** hält die aktuelle Drehung und Verschiebung von Block 2 fest. Eine Kollision sperrt den Export.

### Zwischen zwei Baugruppen umschalten

1. Wähle **+ Knoten → Wenn … dann … sonst → Modus → Sublevel**. Auf einer Sublevel-Karte ist dieser Modus vorausgewählt.
2. Verbinde die Kette mit fünf Laufrollen und zwei Antriebsrädern mit **Wenn wahr**. Verbinde die beiden direkt aneinandergebauten Antriebsräder mit **Wenn falsch**. Beide Varianten dürfen dieselbe Radvorlage verwenden.
3. Schalte **Bedingung** im Knoten zwischen **Wahr** und **Falsch** um. Du kannst auch einen Wahrheitswert oder Zahlenvergleich aus der Graphkarte verbinden. Für einen lokalen Parameter wie `Länge` trägst du im Inspektor unter **Wert oder Ausdruck** zum Beispiel `=Länge > 2` ein.
4. Verwende den Ausgang **Block** am Ergebnis oder baue damit weiter. Nur der gewählte Zweig erscheint in der Vorschau, im Materialbedarf und im Bauplan.

Mit **Umschalt + Klick** kannst du beide Baugruppen vor dem Einfügen auswählen. **+ Wenn … dann … sonst** verbindet die erste mit **Wenn wahr** und die zweite mit **Wenn falsch**.

### Kettenradreihe mit veränderlicher Länge

Öffne **Bibliothek → Beispiel öffnen → Kettenradreihe · Sublevel**. Ändere links den Wert **Standardlänge**. Bei `7` liegen fünf Laufrollen zwischen zwei Antriebsrädern. Bei `2` liegen beide Antriebsräder direkt nebeneinander. Kleinere Werte lösen vor dem Aufbau eine Fehlermeldung aus und sperren den Bauplanexport.

1. Verbinde **+ Anzahl** mit Wert `7` mit **Standardwert** am **Gruppeneingang** namens **Länge**. Wähle den Datentyp **Anzahl**. Beim ersten Verbinden mit einem Knoten der Graphkarte wird die Zahl zum **Zahlenoperator**. Alle bisherigen Leitungen zu Blockreihen bleiben erhalten. Auch der Inspektor bietet die Zahl als Quelle an.
2. Wähle unter **+ Knoten → Zahlenoperator** die **Subtraktion**. Verbinde **Länge** mit dem ersten Eingang und eine weitere Anzahl `2` mit dem zweiten. Ziehe das Ergebnis auf **Anzahl** der Blockreihe. Aktiviere dort **Bei 0 die Reihe auslassen**. Sonst erwartet die Reihe mindestens ein Exemplar.
3. Verbinde dieselben beiden Zahlen in derselben Reihenfolge mit **Zahlenvergleich**, wähle `<` und ziehe das Ergebnis auf **Fehler wenn** von **+ Fehler**. So steuert der Vergleich die Meldung unabhängig vom Blockausgang.
4. Das erste Antriebsrad liegt bei Z = 0. Die Vorlage der Laufrolle beginnt bei Z = 1 und ihre Seite **Süd** steuert die Reihe. Der Aufruf **Ende · Antriebsrad** bekommt die gesamte **Länge**. Ein Doppelklick zeigt das Endrad mit Z = `=Länge - 1`. Es bleibt auch bei leerer Reihe richtig positioniert.

Für einen Eingang, der ausschließlich **Anzahl** annimmt, lässt sich eine **Ganzzahl** über **Zahlenoperator → Als Anzahl** prüfen. Die Blockreihe selbst akzeptiert beide Typen. Lokale Ausdrücke wie `=Länge - 2` bleiben im Sublevel und beziehen sich auf **Parameter und Anschlüsse**. Nutze **Graph-JSON exportieren**, um auch den gemeinsamen Gruppeneingang, die Subtraktion und den Vergleich als Leitungen zu sichern.

### Eine Reihe zur Funktion machen

Markiere den Reihenknoten und wähle **Aus Auswahl Funktion erstellen**. Graphstudio übernimmt die benötigten Quellknoten und veröffentlicht die außen benutzten Seiten als Anschlüsse. Öffne die Funktion per Doppelklick. Lege unter **Parameter und Anschlüsse** den Parameter `Länge` mit dem Wert `4` an. Trage am Reihenknoten `=Länge` ein. Mit **Zum Fahrzeug** kehrst du zurück. Am Aufruf kannst du die Länge der einzelnen Baugruppe ändern. Weitere Kopien findest du unter **+ Block** im Katalog.

**Umschalt + Klick** wählt mehrere Graphknoten aus. Über **Als Anschluss freigeben** veröffentlichst du zusätzliche benannte Seiten innerhalb der Funktionsdefinition. Weitere Wellen- oder Flüssigkeitsverbindungen ziehst du im entsprechenden Verbindungsmodus. Sie prüfen die Lage und verschieben keine Teile.

Ausdrücke beginnen mit `=`. Ganzzahlen, Wahrheitswerte, Parameter, Klammern, Grundrechenarten, Rest, Vergleiche und logische Operatoren sind möglich. Bei einer Wiederholung im Funktionsaufruf beginnt `i` bei 1. Mit `=i == 3` als Argument für `mitKupplung` wählt nur der dritte Aufruf diese Variante. In der Funktion steht am Kupplungsblock die Bedingung `=mitKupplung`. Fehlt ein Hauptanschluss, bleiben abhängige Knoten im Graphen erhalten und werden bei seiner Rückkehr wieder aktiv. Wiederholungen sind auf 512 und die Schachtelung auf 24 Ebenen begrenzt.

## Texturen in der 3D-Vorschau

Beim Start mit `Starten.py` oder `npm run preview` liest Graphstudio die Modelle und Texturen von Create und seinen Add-ons direkt aus den Mod-JARs der PrismLauncher-Instanz **TerrA**. Auch eingebettete Mods wie Offroad werden erkannt. Unter **Meine Bibliotheken → Materialien** zeigt die aufklappbare Liste, welche Archive gefunden wurden. Der lokale Server liest nur die angeforderten Ressourcen. Mod-Code wird dabei nicht ausgeführt. Graphstudio enthält kein eigenes Texturpaket.

Für einen anderen Installationsort setze `GRAPHSTUDIO_MODS_DIR` auf den gewünschten Ordner mit den JARs. Alternativ kannst du JARs in `mods` neben `Starten.py` ablegen. Mit `GRAPHSTUDIO_CREATE_JAR` lässt sich die Create-Datei gezielt angeben. Starte Graphstudio nach einem Mod-Update neu und lade die Seite neu.

Bei gleicher Ressourcen-ID gilt folgende Reihenfolge.

1. Unter **Meine Bibliotheken → Materialien → Ressourcenpakete laden** ausgewählte ZIP-Pakete und Mod-JARs bis 128 MiB haben Vorrang. Lade zuerst die Modelle und danach das gewünschte Texturpaket. Das zuletzt gewählte Paket gewinnt. Mit **Entfernen** gibst du die darunterliegende Quelle wieder frei.
2. Unter **Meine Bibliotheken → Verlinkte Mods** kannst du öffentliche GitHub-Repositories und einen Zweig, Tag oder Commit angeben. Fehlende Dateien ergänzt die lokale Installation. Bei einem Ladefehler versucht Graphstudio dieselbe Ressourcen-ID aus der JAR.
3. Ohne eigene Auswahl nutzt Graphstudio die installierten Mod-Dateien. Verweise auf Minecraft-Texturen verwenden das verlinkte Faithful-64×-Repository. Ist es nicht erreichbar, kann die lokale Client-JAR von Minecraft 1.21.1 die entsprechenden Bilder liefern.
4. Fehlen die Blockzustände bekannter Mods, lädt die Vorschau passende Ressourcen direkt von Modrinth oder GitHub. So funktionieren etwa **Wellenstrecke**, **Kettenradreihe** und **Kettenbohrer** auch auf der statischen Website ohne lokalen Starter. Der Browser fordert für Create und die Add-ons nur die benötigten Abschnitte festgelegter Mod-Versionen an. Bei eingebetteten Mods kann das die gesamte innere JAR sein.

Beim ersten Abruf brauchst du dafür eine Internetverbindung. Graphstudio prüft die heruntergeladenen Archivabschnitte und speichert die gefilterten Ressourcen im Browser, getrennt von deinen Graphkarten und manuellen Importen. Der Graph wird dabei nicht übertragen. Ist eine Quelle gesperrt, kannst du die entsprechende Mod-JAR über **Ressourcenpakete laden** auswählen.

Die Vorschau verwendet die Blockzustände, Drehungen und Texturausschnitte der JSON-Modelle, zusammengesetzte NeoForge-Modelle und texturierte OBJ-Modelle mit MTL-Materialien. Riemen, Schneidräder und die kleinen Ketten des Referenzbohrers erscheinen in Ruheposition. Die Vorschau simuliert keine Federung oder Spielanimation. Für unbestückte Copycats verwendet sie die Grundmodelle der jeweiligen Mod. Bei Spezialrenderern kann die Darstellung vom Spiel abweichen.

Der Hinweis **Fehlende Ressourcen · Materialien öffnen** nennt beim Überfahren die betroffenen Blöcke. Fehlende Teilflächen bleiben frei. Ohne darstellbares Modell bleibt eine vereinfachte, auswählbare Form sichtbar. Bauplan und Materialbedarf hängen nur von den gesetzten Blöcken ab.

## Eigene Fehlermeldungen für Argumente

Ein Funktionsautor kann über **+ Knoten** nach **Fehler** suchen. Bestehende Funktionen laufen ohne zusätzliche Prüfung weiter. Die drei Varianten unterscheiden sich darin, wann die Prüfung läuft.

### Fehler · Baugruppe

Öffne die Baugruppe per Doppelklick und lege unter **Parameter und Anschlüsse** den Parameter `Eingang` mit dem Standardwert `2` an. Füge **+ Fehler** ein. Trage bei **Fehler wenn** den Ausdruck `=Eingang < 2` ein und bei **Fehlermeldung** den Text `Eingang sollte 2 oder größer sein`.

Verbinde den türkisfarbenen Ausgang eines Blocks, einer Reihe oder einer Funktion mit **Baugruppe**. Wenn du zuerst den Quellknoten markierst und dann **+ Fehler** wählst, legt Graphstudio diese Leitung für dich an. Ohne diese Leitung prüft der Knoten weiterhin jeden aktiven Aufruf. Eine leere Bedingung lässt die Prüfung aus.

Unter **Inspektor → Schweregrad** wählst du, was bei einer wahren Bedingung passiert.

- **Gravierender Fehler** ist die Voreinstellung. Bei `1` bricht Graphstudio den Aufruf ab und sperrt die Baupläne und die Steuerungsdatei. Der Fehlerknoten hat keinen Ausgang. Bei `2` bleibt die ursprüngliche Baugruppe verfügbar.
- **Akzeptabler Fehler** zeigt bei `1` einen gelben Hinweis. Der Ausgang **Baugruppe** gibt die Eingabe bei beiden Werten unverändert weiter. Du kannst ihn zum Beispiel mit einer **Blockreihe** oder dem Ergebnis verbinden. Der Hinweis lässt den Export zu.

Der Wechsel zu **Gravierender Fehler** trennt die Leitungen am Ausgang des Fehlerknotens. **Rückgängig** stellt sie wieder her. Die Eingänge bleiben verbunden. Bei einer Wiederholung zeigt die Meldung auch die Nummer des betroffenen Durchlaufs.

### Fehler auf der Graphkarte

Verbinde einen **Eingang** vom Typ **Anzahl** mit der linken Seite eines **Zahlenvergleichs**. Wähle **<** und verbinde die rechte Seite mit der Anzahl `2`. Ziehe den Wahrheitswert auf **Fehler wenn** des Knotens **Fehler** und trage die Meldung ein. Der Rückgabewert der Funktion bleibt am Ergebnisknoten. Bei einem offenen Prüfeingang ist die Prüfung aus.

Beim Einfügen einer gespeicherten Graphkarte als Referenz gilt die Prüfung für die verbundenen Argumente des Aufrufs. Die Meldung erscheint an der Referenz. Die Graph-JSON bewahrt die Prüfung. Beim Export für Minecraft prüft Graphstudio die aktuellen Werte. Der native Geometrieexport enthält die Geometrie ohne den Editor-Prüfknoten.

### Fehler · Lua

Verbinde **Fehler · Lua** mit **Wenn wahr** eines Knotens **Wenn … dann … sonst** im Modus **Skript**. Verbinde den Vergleich mit **Bedingung**. **Wenn falsch** darf offen bleiben. Der erzeugte Lua-Code bricht erst beim Ausführen des Wahr-Zweigs mit `error("Eingang sollte 2 oder größer sein")` ab. Beim Eintragen genügt der Meldungstext ohne Anführungszeichen.

Auf einer importierten Lua-Karte ist **Fehler · Lua** eine Anweisung. Aktiviere **Bedingung verbinden** und verbinde einen **Lua-Ausdruck** wie `Eingang < 2`. Füge die Anweisung an der gewünschten Stelle in den Anweisungsblock der Funktion ein.

## Pulte und Geräte

Ein Aeroworks-Steuerungspult kann einen Computer und Module aufnehmen. Lege pro Pultreihe einen Computer fest. Die Positionen 0 und 1 teilen sich die Fläche mit 2. Die Positionen 3 bis 5 sind für Pedale vorgesehen. Die Schaltfläche **ƒ Pult bearbeiten** öffnet beim Bohrer die Pultdefinition.

Weise am Computer einen Lua-Graphen zu oder verbinde im Hauptgraphen ein Skript mit **Pultprogramm** und wähle im Designer **Aktueller Lua-Graph**. Für ein externes Gerät setzt du einen TeutonLib Peripheral Link auf das Gerät. Seine Vorderseite zeigt vom Gerät weg. Wähle **Gerät · Link**, gib einen eindeutigen Namen mit bis zu 32 ASCII-Buchstaben, Ziffern oder Unterstrichen ein und ziehe die Verbindung vom Computer zum Link. Die erste Stelle darf keine Ziffer sein. Benötigte Namen kannst du am Computer als Pflichtgeräte eintragen. Das Pult prüft zur Laufzeit, ob tatsächlich ein Peripheral erreichbar ist.

## Dateien für Minecraft

Wähle **Export & Material** und lade den gewünschten Bauplan sowie die Steuerungsdatei herunter. Für beide Wege ist nur eine Steuerungsdatei nötig.

| Datei | Ordner der Minecraft-Instanz | Verwendung |
| --- | --- | --- |
| `*-create.nbt` | `schematics/` | Create-Schematic als festes Bauwerk |
| `*-sable.nbt` | `Sable-Schematics/` | Sable Photomancy als bewegliches Sublevel |
| `*.vehicle.json` | `graphstudio/` | Zuordnung von Pulten, Einbauten, Bohrkopf, Geräten und Lua |

Der Haken **Survival** erzeugt Baupläne ohne entnehmbare Pultmodule und Kettenräder. Computer werden immer separat eingesetzt. Führe diese Einbauten beim Einrichten im Spielerinventar mit. Bereits eingesetzte passende Teile bleiben erhalten. Die gemeinsame Materialliste zählt Konstruktion und Einbauten. Den Kreativmotor des Originalbohrers erhältst du im regulären Survivalspiel nicht. Für die Materialprüfung eignet sich die Pultdemo ohne Kreativteile.

Die Mod-Erweiterung wird auf Client und Server benötigt. Verwende jeweils eine Version von CC-Aeroworks und TeutonLib zusammen mit den vorhandenen Abhängigkeiten für Minecraft 1.21.1 und NeoForge. Ersetze in einer Testkopie der Instanz die bisherigen JARs dieser beiden Mods. Für benannte Links ist die neue TeutonLib-Schnittstelle `PeripheralPairing` erforderlich. Die Baupläne setzen die im jeweiligen Entwurf benutzten Mods voraus.

1. Platziere einen der Baupläne direkt oder baue ihn mit der zugehörigen Baukanone.
2. Öffne am Steuerungspult die Modulübersicht und dann **GS**. Wähle die Datei über die Pfeile.
3. **Prüfen** sendet die Datei an den Server. Verwende nur vertrauenswürdige Lua-Programme. Fehlende Teile ergänzen und erneut prüfen.
4. **Montieren + starten** prüft das Fahrzeug erneut, montiert das Offroad-Bohrkopflager, koppelt Geräte und schreibt die Programme als `startup.lua`. Eine fremde Startdatei bleibt geschützt. Graphstudio-eigene Startdateien können beim erneuten Einrichten ersetzt werden. Die Montage kann nach einer Unterbrechung wiederholt werden.

## Grenzen dieser Version

- Die Blockzustände stammen aus den lokalen Mod-Registrierungen. Spezielle Anschlussregeln sind für ausgewählte Blockfamilien hinterlegt. Drehmoment, Belastung, Flugverhalten und Abbau simuliert Graphstudio nicht.
- Automatisch montiert wird das Offroad-Bohrkopflager mit zentralem Fass und Schneidrädern. Andere bewegliche Konstruktionen können als Blöcke geplant werden. Für ihre Montage gelten die Verfahren des jeweiligen Mods.
- Der Entwurf enthält lokale Positionen. Weltkennungen, Containervorräte und Dateien der Originalcomputer werden nicht übernommen. Es gibt keinen allgemeinen Weltimport.
- Fehlerhafte Zustände und überlappende Blöcke sperren beide Ausgaben. Fehlende Pflichtgeräte und fehlerhafte Lua-Programme sperren die Steuerungsdatei. Hinweise zu Energie oder Ausrichtung lassen den Export zu.
- Die Steuerungsdatei ist auf 24 KiB und 512 aktive Blockpositionen begrenzt. Der Server prüft geladene Positionen bis zu 128 Blockschritten vom Pult. In der normalen Welt müssen die festen Blöcke über Flächen zusammenhängen. Ein Sable-Fahrzeug muss im selben Sublevel liegen.
- Eine fehlgeschlagene Einrichtung lässt sich nach einer Korrektur wiederholen. Bereits erfolgte Montagen oder Einbauten werden bei einem späteren Fehler nicht automatisch zurückgenommen.
