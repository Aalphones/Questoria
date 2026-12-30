# Strategie: Taktische Aufträge

Optional `tactics`; bestehende kleine Karten bleiben ohne Konfiguration unverändert. `defend_radius` (1–8), `escort_radius` (1–4), `replan_ticks` (5–120), `safe_points` (eigene Seite, Zelle, optionale Ebene), `bot_retreat_hp_percent` (0–90), `cover_weight` (0–10), `allow_disband`. Große Karten lehnen das Modul bis zu einer dafür geeigneten Wegplanung ausdrücklich ab.

- Halten beendet Bewegung, Schüsse in Reichweite bleiben möglich.
- Verteidigen hält den Ausgangspunkt und verfolgt sichtbare Gegner nur innerhalb des Radius; ohne Ziel folgt der Rückweg.
- Begleiten folgt einem sichtbaren Verbündeten mit tatsächlicher Wegplanung; Zyklen, feindliche Ziele und fremde Einheiten als Befehlsgruppe sind verboten. Ein entfallenes Ziel stoppt den Begleiter.
- Rückzug führt zur nächsten erreichbaren eigenen Sammelstelle oder zum Rand eines eigenen fertigen Gebäudes. Auf dem Rückweg wird nicht geschossen. Keine Teleportation.
- Freiwillig auflösen (optional, zweistufige Bestätigung) erzeugt weder Erstattung noch Beute; beladene Transporter sind ausgeschlossen.
- Manuelle Bewegungsbefehle setzen den betreffenden Auftrag außer Kraft. Alle Spielerbefehle werden reproduzierbar aufgezeichnet; KI-Befehle laufen privat über den gemeinsamen Befehlsweg.
- Die KI bewertet tatsächlich erreichbare Schusspositionen mit Entfernung und konfigurierter Deckungsgewichtung. Verletzte Einheiten können sich zum eigenen Sammelpunkt zurückziehen; keine automatische Heilung oder erfundene Guthaben.

Menü „Verhalten“ an der gewählten Gruppe, keine permanenten Zusatzleisten. `tools/strategy/tactics-fixture.json`: kurze 20-Sekunden-Schutzaufgabe mit vorhandenen Rastergrafiken. `tactics-probe.cjs` prüft tatsächliche Bewegung, Gegnerreaktion, Rückzug, Auflösung und Replay; PHP prüft MCP-Schema, Semantik und Checkpoint. Kein manueller Spieltest und keine Veröffentlichung. Keine optimale taktische KI, kein Mehrspieler.
