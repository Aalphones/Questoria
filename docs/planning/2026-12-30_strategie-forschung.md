# Strategie-Ausbaustufe: Forschung und Tech-Tree

Dies ist eine tatsächliche Erweiterung der bestehenden deterministischen
Echtzeitpartie, kein Konzept und keine zweite Engine. Stadtbestand, Karten,
Konten, Erfolge und Ressourcen außerhalb einer isolierten Partie werden
nicht geändert. Handel, Belagerung, diplomatische und echte
Mehrspielerpartien, Epochen als separates System und serverautoritative
Wettbewerbsbelohnungen sind weiterhin **nicht** umgesetzt.

## Regeln und Darstellung

- Datengesteuerte optionale Forschung je Szenario: bis zwölf Techs, Kosten
  aus den vorhandenen Partieressourcen, Laufzeit in 50-ms-Takten.
  Forschung benötigt ein eigenes, intaktes, fertig gebautes Gebäude vom
  angegebenen Typ. Der bestehende Ledger bucht die Kosten beim Einreihen
  atomar ab; keine teilweise Zahlung oder Bezahlung am Ende.
- Eine FIFO-Warteschlange bis vier Techs. Doppelte Forschung wird abgelehnt,
  Voraussetzungen müssen abgeschlossen oder davor eingereiht sein.
  Forschung ist erst beim Abschluss freigeschaltet, niemals schon beim
  Einreihen. Beim Verlust der einzigen fertigen Forschungsstätte dieses
  Typs wartet der laufende Auftrag ohne Fortschritt. Eine neu gebaute,
  fertige Forschungsstätte lässt denselben Auftrag weiterlaufen.
  Kein Abbruch/Refund in dieser ersten Research-Stufe.
- Konfigurierbare `requires_research` an Gebäudetypen und Einheitentypen
  sperren die tatsächlichen Bau-/Ausbildungsbefehle. Bereits explizit
  platzierte Ausgangsgebäude/-einheiten bleiben existierende Szenarioobjekte.
  Ein optionaler `unit_damage_bonus` wirkt nach Abschluss auf den
  Projektilschaden aller eigenen Einheiten des angegebenen Typs. Feindliche
  Einheiten desselben Typs bleiben unverändert. Alle Boni zusammen dürfen
  den vorhandenen Maximalschaden nicht überschreiten.
- Kompakte Forschungsleiste im HUD und grafische Tech-Kacheln nach
  Abhängigkeitstiefe (inkl. Freischaltung der Forschungsstätte), sichtbare
  Schlösser, Fortschrittsanzeige und FIFO-Reihenfolge. Vorhandene
  `sprite_asset_id` werden verwendet; ohne Asset erscheinen unterschiedliche
  prozedurale Symbole. Kosten und Dauer werden bei Auswahl angezeigt, Text
  und genaue Voraussetzungen nur auf Wunsch. Gesperrte Bau-/Trainingskarten
  führen direkt zur noch fehlenden Forschung. Der Spielbereich bleibt
  frei, die Forschung ersetzt das bisherige Werkzeug-Dock, nicht die
  eigentliche Karte. Der kompakte untere Bereich hochkant bzw. rechte
  Bereich quer ist scrollfähig, die Spielbühne selbst bleibt fest.
  Tastatur-/Controller-Button-Fokus und Touch verwenden dieselbe Logik.
- Kein neues Speicherformat für bisherige Szenarien: `research` ist in
  Definition und Zustand optional und wird bei alten Partien nicht
  hinzugefügt. Nur Forschungspartien persistieren die abgeschlossenen IDs
  und die FIFO-Aufträge mit verbleibenden Takten. Die Historie erhält einen
  wohldefinierten `research`-Befehl mit Sequenz und Tick. Der bestehende
  Replay rekonstruiert sämtliche Kosten, Abschlusszeitpunkte, Freischaltungen
  und Boni und lehnt manipulierte oder inkonsistente Zustände ab.
  PHP prüft optional die strukturelle Größe/Form des Research-Checkpoints.
  Die vollständige Spielregelprüfung bleibt wie zuvor im Engine-Replay,
  keine neue serverautoritative Wettbewerbsprüfung.

## Labor-Beispiel

Die **vollständige, schema-valide Konfiguration** steht in
`tools/strategy/research-fixture.json` und in `get_schema` unter
`strategy_simulation`, V2, Beispiel `research_lab`. Die vorhandene
Welt-/Mission-ID und der Hintergrund dürfen gemäß den Laborregeln gesetzt
werden; Ressourcendefinition und Spielkonfiguration bleiben erhalten.

1. Im Sternenlabor Werkzeugkunde bezahlen/einreihen (3 Sekunden).
2. Hütertraining direkt dahinter einreihen (5 Sekunden).
3. Nach Werkzeugkunde ist die Sternenwerkstatt verfügbar; bauen (2 Sekunden).
4. Nach Hütertraining ist der Sternenhüter freigeschaltet; ausbilden (2 Sekunden).
5. Den Sternenhüter wählen und das Schattenmal antippen. Der eigene Hüter
   bewegt sich legal in Reichweite; bestehender automatischer Angriff mit
   dem erforschten Schadensbonus führt zum tatsächlichen Sieg. Im
   deterministischen Probeablauf: Sieg in Tick 232, exakt 11,6 Sekunden
   Simulationszeit plus menschliche Bedienung. Kein erzwungener Wissensdialog.

## Technische Nachweise

- `node tools/strategy/research-probe.cjs` prüft alte unveränderte
  Checkpoints, fehlende Mittel, fehlendes Forschungsgebäude,
  Warteschlangenlimit, Vorbedingungen, Bau-/Trainingssperren, Abhängigkeiten,
  den **tatsächlichen** Verlust einer Forschungsstätte mit anschließendem
  Neubau und Weiterlaufen, den Schadensbonus, manipulierte Snapshots,
  erfolgreiche Wiederaufnahme und den deterministischen Sieg.
- `php tools/strategy/research-probe.php` danach: das echte MCP-Schema,
  zwei Beispiele, semantisch ungültige Tech-Bäume, falsche IDs/Kosten,
  Schadensgrenzen, Legacy- und neue Savegame-Struktur.
- Vorhandene `tools/strategy/probe.cjs`, `tools/strategy/probe.php` bleiben
  erfolgreich. TypeScript/Angular ngc, Lint, PHP-Lint. Kein manueller
  Produktiv-Spieltest und keine Veröffentlichung durch Dot. Labor-Content
  erst nach bestätigtem Schema-Rollout integriert.
