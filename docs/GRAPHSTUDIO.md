# GraphStudio

Copycat-Geometrie und deklarative Lua-Skripte für CC:Tweaked nutzen dieselbe Graphkarte, den Knotenkatalog und die Bibliothek. Der Ergebnisknoten bestimmt, ob GraphStudio eine Vorschau für Geometrie oder Lua-Quelltext ausgibt.

[GraphStudio öffnen](https://teutonstudio.github.io/.github/copycat/?editor=graph) · [Bedienung, Build und Dateiformate](../graphstudio/README.md)

Der Browser exportiert gemischte Karten als `graphstudio.graph`. Der ausdrücklich gewählte Minecraft-Export enthält die Geometrie. Lua-Erzeugung ist experimentell. Ein Laufzeittest des erzeugten Lua gehört zur jeweiligen Zielumgebung.

Die GitHub-Pages-Veröffentlichung verwendet das ausgewählte und per SHA-256 geprüfte Release-Artefakt. Der lokale Build überprüft den gepinnten Copycat-Fachkern und seinen JVM–Browser–JVM-Austauschkorpus. Für die Veröffentlichung eines neuen Builds die ZIP-Datei eines geprüften `dist`-Ordners als `graphstudio-pages.zip` an das GitHub-Release anhängen und Tag und Prüfsumme in [pages-release.json](../graphstudio/pages-release.json) aktualisieren.
