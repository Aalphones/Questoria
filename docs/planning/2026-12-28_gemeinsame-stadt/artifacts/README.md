# Entwurf: eine gemeinsame Stadt

Noch nicht abgenommen. Zeigt Stadtkarte, Baumenü, Gebäude-Info, Platzieren, neues Viertel, Lichterkrone, Umbau, Abreißen, Inventar, flachen Plan sowie Lager und Freude.

## Ansehen

`node bauen.cjs <Bildordner> <Zieldatei>` baut eine einzelne HTML-Datei mit allen Bildern. Bildordner ist `data/themes/nachtatelier/_entwuerfe/oberflaeche/_oberflaeche-bilder/` (Drive, nicht in Git). Die fertige Fassung liegt im Reiter „Artefakte“ als `stadt-gemeinsam.html`. Bildschirm und Gerät lassen sich oben wählen, der Bildschirm auch über die Adresse, etwa `#katalog`.

| Datei | Inhalt |
|---|---|
| `stadt.html` | Alle Bildschirme samt Zeichner, Bilder als Platzhalter `{{datei}}` |
| `bauen.cjs` | Bettet Bilder und Schriften ein |

## Was gilt und was Beispiel ist

Aufbaureferenz sind die von Sascha gezeigten Bildschirme aus Forge of Empires. Übernommen wird der Aufbau, nicht die Grafik.

**Verbindlich nach Abnahme:**

- **Symbol mit kurzem Wort.** Knöpfe tragen beides, nur Schließen und Vorlesen sind reine Symbole. Erklärungen sind ein Satz.
- **Kopfleiste:** Galaxie, freie Bewohner und Stimmung, Vorräte, Umbauen, Abreißen. Unten Ansicht (Plan, Einfluss), Inventar mit Anzahl und Bauen.
- **Baumenü:** im Hochformat unten, im Querformat links, die Stadt bleibt sichtbar. Reiter je Kategorie, Karten mit Name, Bild und Kosten. Tippen baut, „?“ zeigt Wirkung, Kosten und Größe.
- **Platzieren:** Gebäude mit dem Finger ziehen, Pfeile und Raster, Werkzeugleiste am Gebäude (Bauen, Abbrechen, beim Umbau Einlagern).
- **Umbau:** Inventar am Rand, darunter Rückgängig und Speichern.
- **Inventar:** dauerhaft. Eingelagerte und noch nicht aufgestellte Gebäude mit Anzahl, Kategorien, Suche, Hinstellen. Das weicht vom Konzept ab, das nur eine Zwischenablage während des Umbaus vorsieht.
- **Legendäres Gebäude:** eigenes Fenster mit Bild und Stufenanzeige, je Rohstoff „nötig“ und „vorhanden“, Kapitelbedingung, Abbrechen und Ausbauen.
- **Karte:** freie Felder tragen kleines Grün und Steine, die unter Bebauung verschwinden. Verschlossene Viertel sind eingezäunt, das Umland ist bewachsen. Die Deko wird aus der Lage berechnet und nicht gespeichert.

**Beispiel:** Preise, Boni, Mengen, Inhalt des Inventars, die zweite Welt „Möwenhafen“, alle Bilder (Stadtbilder aus dem Entwurf vom 24.12.2026; die Lichterkrone steht dort als Sternwarte). Die Deko ist mit Formen gezeichnet und braucht in der Umsetzung eigene kleine Bilder.

**Nicht nachbauen:** Zeichenketten als HTML, globale Zustände, der vereinfachte Zeichner. Die Umsetzung baut auf `features/base/` auf.
