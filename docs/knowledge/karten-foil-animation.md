# Karten: Öffnungsanimation und holografische Reflexion

Referenz: offizieller [Disney-Lorcana-Kartenkatalog](https://cards.disneylorcana.com/de-DE/?cardId=3267).
Bei der geöffneten Abuelita-Ansicht verändert sich der perspektivische Winkel
und ein Glanz wandert über die Karte, auch ohne Zeigereingabe. Die Questoria-
Umsetzung ist eigenständig: keine fremden Bilder, Schriften oder Quelltexte
wurden übernommen.

Die geteilte Komponente `qst-card-foil` zeigt vorhandene Questoria-Bilder;
sie bewegt nur die Bildfläche, nicht den Rahmen, Text oder Interaktionsbereich.
Beim erfolgreichen Bildladen startet die einmalige, gut sichtbare 1,8-Sekunden-
Neigung mit Reflexion, anschließend ein sanftes 7,6-Sekunden-Schweben.
Mausbewegung bzw. Fingerbewegung auf der Karte übernimmt Neigung und Lichtpunkt;
beim Loslassen, Verlassen oder Pointer-Cancel kehrt die Leerlaufbewegung zurück.
Vertikales Scrollen bleibt auf Mobilgeräten möglich. Bei reduziertem Bewegungs-
Wunsch bleiben Karte und alle Daten ohne Effekt lesbar. Keine Animation für
fehlende, ungeladene oder im Album noch nicht gesammelte Karten.

Verwendung: Trophäenzimmer im geöffneten Karten-Detail und Karteninformation in
den Kartenduellen; nicht auf allen Hand- und Spielfeldkarten gleichzeitig.
Weitere Mechaniken können die Komponente importieren und mit `[src]` und
optional `[active]` verwenden. Die Höhe wird über `--card-foil-max-height`
an den jeweiligen Bildschirm angepasst.

Beide numerischen Rezepte sind unter `search_animation_recipes` und
`get_animation_recipe` als stabile Built-ins verfügbar:

* `builtin_card_foil`: einmaliger Auftakt.
* `builtin_card_foil_idle`: ruhiger Wiederholungszyklus.

Neue begrenzte Eigenschaften: `rotate_x` und `rotate_y` (je -30 bis 30 Grad
perspektivische Neigung), `foil_x` und `foil_y` (0 bis 100 Prozent des
lokalen Reflexionsschwerpunkts).
Der allgemeine MotionPresenter verarbeitet die 3D-Neigung; die CardFoil-
Oberfläche interpretiert die Reflexionskoordinaten als spektralen Verlauf,
strukturierte Glanzpunkte und gerichteten Lichtreflex. Übrige bestehende
Rezepte bleiben unverändert. Kein Asset, Profil-, Spiel- oder Belohnungsstand
wird für diese Darstellung verändert.
