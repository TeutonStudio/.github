# GraphStudio

Copycat-Geometrie, Sublevel-Fahrzeuge und deklarative Lua-Skripte für CC:Tweaked nutzen dieselbe Graphkarte, den Knotenkatalog und die Bibliothek. Am Ergebnisknoten wählst du die gewünschte Ausgabe.

[GraphStudio öffnen](https://teutonstudio.github.io/.github/copycat/?editor=graph) · [Bedienung, Build und Dateiformate](../graphstudio/README.md)

Im [Sublevel-Designer](https://teutonstudio.github.io/.github/copycat/?editor=graph&result=sublevel) findest du unter **Bibliothek → Beispiel öffnen → Kettenradreihe · Sublevel** eine veränderbare Kettenradreihe. Die Länge 7 ergibt zwei Antriebsräder und fünf Laufrollen. Bei Länge 2 bleiben nur die Antriebsräder. Kleinere Werte sperren den Export mit einer Fehlermeldung. Die [Anleitung](../graphstudio/SUBLEVEL.md) erklärt die Verbindungen und den Export für Create und Sable.

Für CC-Aeroworks stehen Deskcomputer-Programme und Display-Handler mit Export als Lua oder CCVisual-Graphpaket bereit. Die neuen Display-Knoten erfordern den [erweiterten Mod-Build](https://github.com/TeutonStudio/CC-Aeroworks/tree/dae88933ab0df14ef9f49ea79a29e447692c53d3/examples/graphstudio). Beispiele direkt öffnen · [Tankliste](https://teutonstudio.github.io/.github/copycat/?editor=graph&luaProject=cc-aeroworks&example=tankliste) · [Tankmonitor](https://teutonstudio.github.io/.github/copycat/?editor=graph&luaProject=cc-aeroworks&example=tankmonitor) · [Schrift](https://teutonstudio.github.io/.github/copycat/?editor=graph&luaProject=cc-aeroworks&example=schrift)

Der Browser exportiert gemischte Karten als `graphstudio.graph`. Der ausdrücklich gewählte Minecraft-Export enthält die Geometrie. Lua-Erzeugung ist experimentell. Ein Laufzeittest des erzeugten Lua gehört zur jeweiligen Zielumgebung.

Die GitHub-Pages-Veröffentlichung verwendet das ausgewählte und per SHA-256 geprüfte Release-Artefakt. Der lokale Build überprüft den gepinnten Copycat-Fachkern und seinen JVM–Browser–JVM-Austauschkorpus. Für die Veröffentlichung eines neuen Builds die ZIP-Datei eines geprüften `dist`-Ordners als `graphstudio-pages.zip` an das GitHub-Release anhängen und Tag und Prüfsumme in [pages-release.json](../graphstudio/pages-release.json) aktualisieren.
