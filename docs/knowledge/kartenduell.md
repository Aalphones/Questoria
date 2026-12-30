# Generischer Karten-Duell-Kern (Schema 2)

`card_duel` ist ein nicht bewertetes Inline-Event. Es ist kein bestimmtes
Markenspiel und benötigt eigene Kartenbilder, Namen und Beschreibungen.
Mit `get_schema(card_duel, 2)` stehen zwei vollständige Beispiele bereit:
Waldwacht (Reihenmehrheit) und Wächter der Quelle (Ausdauer-Duell).
Die Beispiele sind Autorenkonfigurationen, keine veröffentlichten Missionen.

Für vier zusätzliche, unabhängige Profile (Gesamtkraft/Gwent, Kreaturen, Tinte und Orte)
siehe [Vier Regelprofile](kartenduell-vier-regelprofile.md).

- Kartenkatalog und Decks sind getrennt. Deckbau kann aus dem Autorenkatalog
  Karten entfernen/hinzufügen; Deckgröße und Kopienlimit bleiben verbindlich.
  `unlock_item_id` verknüpft Karten mit erspielten Weltgegenständen (bestehende
  Item-Belohnungen). Startdeck-Karten dürfen nicht gesperrt sein, der Gegner
  kann alle definierten Karten einsetzen. Freischaltungen bleiben unabhängig
  von kosmetischen Sammelkarten.
- Vor der ersten Runde wird deterministisch gemischt. Bei Reihen bleiben Hand
  und Stapel standardmäßig zwischen Runden erhalten; Einheiten landen in der
  Ablage. `carry_deck:false` startet Runden mit einem frischen Deck.
- Im Zug kann man Karten im Rahmen der Energie und der Platzkapazität legen.
  Das Ausdauerprofil unterstützt Angriffe auf die gegnerische Reihe bzw. bei
  freier Reihe direkt den Gegner; neu gelegte Einheiten sind zunächst erschöpft.
  Das Reihenprofil unterstützt Passen; wer passt, bleibt bis Rundenende inaktiv.
- Einheiten haben Stärke, Leben, Schild, Betäubung und befristete Boni.
  Geschlossene Effekte werden mit Auslöser, Bedingung, Kosten, Ziel, Höhe
  und optionaler Dauer beschrieben. Keine Content-Skripte, maximal sechs
  rekursive Effektebenen, maximal 256 Aktionen pro Partie. Optionaler
  `point_goal` oder `win_condition:deck_empty` als zusätzlicher Rundenauslöser.
- Die Computerstrategie wählt ausschließlich legale Züge. Gleiche
  Konfiguration, Seed und Eingaben ergeben gleiche Spielzustände.
- Laufender Spielstand speichert nur Deck und Spielerzüge; Rehydratisierung
  rekonstruiert auch Computeraktionen. Tastatur, Touch und Standard-Gamepad
  bedienen dieselben sichtbaren Schaltflächen.
- Ein Sieg ist standardmäßig Voraussetzung für den Weiter-Button.
  Niederlage und Unentschieden erlauben Wiederholung. Bei explizitem
  `allow_loss:true` kann ein alternatives Storyende folgen. Dafür existieren
  die typisierten Ergebnisfelder `duel_won`, `duel_draw`, `player_score`,
  `opponent_score`, `rounds`, `player_points` und `opponent_points`.
  Der Missions-/Belohnungsmechanismus bleibt unverändert.

Nicht enthalten: persistente eigene Deckzusammenstellungen über
Missionen hinweg, frei definierbare weitere Zonen oder Zugphasen, Ausrüstung/
Anheften/Stapeln von Karten, verdeckte Fallen und Reaktionsstack, Sonderkarten
mit globalen Effekten, Fraktions- bzw. Anführerfähigkeiten, externe
kommerzielle Karten und Mehrspieler. Diese Bausteine benötigen eine weitere
Entscheidung bzw. Erweiterung des Kernvertrags.
