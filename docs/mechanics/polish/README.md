# Mechaniken: Spielgefühl-Überarbeitung (30.12.2026)

Die Abnahmeeinheit ist eine verständliche, direkte Spielhandlung mit sichtbarer
Reaktion, nicht bloß ein registrierter Eventtyp. Das private Mechanik-Labor
demonstriert in kurzen, übersichtlichen Szenen einzelne Mechaniken (Ziel ca.
20–60 Sekunden, bei freien Formaten selbstbestimmtes Ende); echte Welten dürfen
dieselben Regeln zu längeren Herausforderungen kombinieren.

## Abdeckung

Die einzelnen Berichte enthalten Referenzspiele/Primärquellen, konkrete
Übertragung in das Questoria-Regelwerk, technische Nachweise und Grenzen.

| Bereich | Betroffene Eventtypen | Bericht |
|---|---|---|
| Bewegung/Rennen | `runner` (Boden, Flug, Trupp), `micro_rally` (Rennen, Zeitfahren, Training; Direktspiel) | [Runner und Rally](../../knowledge/runner-rally-mechanics-2026-12-30.md) |
| Abenteuer/Entdecken | `platformer`, `pokemon_catch`, `gesture`, `image_search` | [Abenteuerqualität](../../planning/2026-12-30_adventure-qualitaet.md) |
| Kampf | `lane_tower`, `squad_battle` (inkl. Helden-Hub) | [Tower und Heldenkampf](../2026-12-30_tower-und-heldenkampf.md) |
| Kartenspiel | `card_duel` (Reihenmehrheit, Ausdauer, Siegel-Ablage; Direktspiel) | [Kartenduell-Spielfluss](../../knowledge/kartenduell-spielfluss.md) |
| Lernwerkstatt/Logik | `multiple_choice`, `text_input`, `word_match`, `memory`, `light_sequence`, `sorting`, `number_line`, `logic_path`, `attention`, `quantity_board`, `cell_grid`, `measuring_tool` | [Spielgefühl Lernwerkstatt](../../planning/2026-12-30_spielgefuehl-lernwerkstatt.md) |
| Kreativwerkstatt | `interaction_scene`, `puzzle`, `assembly_composer`, `arrangement`, `creative`, `trace_path`, `storybook` | [Kreativ und Mitmachen](../2026-12-30_kreativ-und-mitmach-spielgefuehl.md) |
| Story/Systeme | `dialog`, `reward`, `reveal`, `generate`, `compose` | [Story und Systeme](story-systeme.md) |

`generate` und `compose` sind unsichtbare Datenbausteine, keine künstlichen
Spielbildschirme. Der Lab-Content nutzt sie für interaktive Zufallssuche und
Zahlenschloss. Sie müssen deshalb nicht durch eigenständige Animationen oder
zusätzliche Bestätigungsseiten verkleidet werden.

## Architektur und Qualität

- Runner ist ausdrücklich eine flüssige perspektivische **2,5D-Darstellung**:
  eine echte 3D-Szene ist keine Voraussetzung. Boden, Flug und Trupp bleiben
  unterschiedliche Regelprofile, keine drei Kopien desselben Bildes.
- Mehrere Autorenkonfigurationen wurden erweitert, aber bestehende Werte und
  Spielstandfelder bleiben weiterhin gültig. Neue Felder müssen erst nach
  Engine-/Schema-Rollout in veröffentlichten Content geschrieben werden.
- Inhalte des privaten Labors werden getrennt über MCP gepflegt. Kein
  Prod-Spielstand wird im Repository abgelegt; bestehende Missionen,
  Karten-IDs und Zugriff bleiben erhalten. Die überarbeiteten Beispiele
  setzen neue und vorhandene eigene Medien ein, nicht Material der
  Referenzspiele.
- Vollständige Spielgefühl-/Geräteabnahme ist keine technische Build-Prüfung.
  Der Betreiber testet privat direkt auf Prod. Offene Grenzen (z. B. kein
  vollwertiger 3D-Renderer, keine vollständigen Klone kommerzieller Spiele,
  keine noch nicht implementierten Simulationsmodule) werden nicht als
  fertige Bestandteile ausgegeben.
