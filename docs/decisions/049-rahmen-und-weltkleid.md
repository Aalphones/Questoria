# ADR-049 · Ein Rahmen für alle Bildschirme, gefärbt von der Welt

**Angenommen am 24.12.2026.** Löst die Farb- und Aufbauvorgaben aus [docs/design/](../design/README.md) ab. Ergänzt [ADR-017](017-vollbild-doktrin.md) und [ADR-041](041-erreichbarkeit-und-community-vertrag.md).

## Entscheidung

Alle Bildschirme bekommen denselben ruhigen Rahmen: oben links Menü oder Zurück, oben rechts der Vorrat, unten rechts genau ein Hauptknopf mit dem nächsten Zug, unten links höchstens ein Nebenweg. Aufbau, Maße und Verhalten gibt der [Entwurf des Spielausbaus](../planning/2026-12-24_spielausbau/artifacts/README.md) vor.

Eine Welt darf den Rahmen einkleiden. Das Feld `look` am Weltobjekt (nur Schemaversion 2, freiwillig) nennt vier Farben, Titelschrift, Kantenform und Naht.

- **Die Welt wählt Farben, die Engine wählt die Schriftfarbe.** Je Fläche nimmt das Frontend die besser lesbare von zwei festen Schriftfarben und leitet Linien und gedämpften Text ab. So kann eine Welt nichts Unlesbares bauen.
- **Der Server lehnt mittlere Töne ab,** auf denen keine der beiden Schriftfarben den Kontrast 4,5 erreicht. Der Bericht nennt je Fläche Pfad und erreichten Wert (`low_contrast`).
- **Wenn `look` da ist, sind alle sieben Felder Pflicht.** Halbe Kleider mischten Weltfarben mit neutralen Werten, die niemand zusammen gesehen hat.
- **Schrift, Kante und Naht sind geschlossene Mengen.** Schriften liegen im Frontend, Welten bringen keine eigenen mit.
- **Auf Seiten ohne Welt gilt der neutrale Rahmen,** ebenso für Welten ohne `look`.
- **`upgrade_world` setzt `look` auch an bestehenden Welten.** Sonst könnten nur neue Welten ein Kleid bekommen, weil `create_world` einmalig ist.

## Alternativen

- **Freie Gestaltung je Welt (eigene Stylesheets):** Jede Welt müsste die Bedienung neu erfinden, Lesbarkeit ließe sich nicht prüfen, und fremdes CSS wäre ein Einfallstor.
- **Schriftfarben als weitere Felder:** Doppelt so viele Werte, die zueinander passen müssen, ohne dass die Welt eigenständiger aussähe.
- **Ein fester Rahmen ohne Farben der Welt:** Ruhig, aber der Wechsel vom Nähzimmer in den Hafen wäre in der Oberfläche nicht zu spüren.

## Konsequenzen

- Schriftfarben und Schwelle stehen zweimal, in `LookRules.php` und in `world-look.rules.ts`. Beide nur gemeinsam ändern.
- Die alte Kopfleiste `ui/hud/` bleibt, bis der letzte Bildschirm umgezogen ist. Bis dahin färbt das Weltkleid nur die neuen Bausteine.
- Ein Release mit `look` läuft mit einem älteren Frontend weiter, nur ohne Kleid.
