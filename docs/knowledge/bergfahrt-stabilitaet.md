# Bergfahrt: dynamische Fahrstabilität

Optionales `stability: "balanced"` bzw. `"challenging"` in der bestehenden `hill_climb`-Konfiguration (auch direkte Endless-Strecke). Ohne Feld bleibt die bisherige deterministische Physik erhalten. Kein neuer Speicherzustand, keine Änderung an Belohnung, Münzen oder Eingabe-Replay. Bei einer veröffentlichten Konfigänderung gilt die bestehende releasegebundene Wiederaufnahme.

* **balanced:** Für die Heimat-Abenteuer geeignet. Das Fahrzeug kippt sichtbar beim Anfahren, Turbo, steilen Kuppen und Landungen. Die niedrige Achse/der niedrige Huf bestimmt die physische Stützhöhe. Nickmoment entsteht aus Antrieb, Steigung und Geländekrümmung, nicht aus animiertem Skalieren; stark geneigtes Fahrzeug verliert Bodengrip. In der Luft bleibt Drehimpuls erhalten. Gas loslassen beruhigt die Rotation für Kinder, ständig Gas/Turbo halten verhindert diese Beruhigung. Falsche steile, harte Landungen können sofort zum Sturz führen. Bestehende Bremse kann optional aktiviert werden (`brake_control: true`), ist im balanced-Profil für die geprüften Heimatstrecken nicht erforderlich.
* **challenging:** Weniger Rückstellkraft und Dämpfung, größere Nick-/Boost-Reaktion, niedrigerer Kippgrenzwert. Für anspruchsvollere Rennen, ideal mit Gas und Bremse. Nicht standardmäßig für Kinder oder besonders steile Heimatstrecken aktivieren.
* Die Lage wird vom tatsächlichen `HillState.angle` und der physischen Stützhöhe dargestellt. Keine zufälligen Stürze, keine Abkürzungen oder zeitgesteuerten Zwangsfehler.

## Technische Regression auf den veröffentlichten Heimat-Strecken

Release 4e3a18f416f461d7f06909645ff4d3aa; Home Sam `dedad6921ea22d83ebfddbbbc5fb3ad7` (220 m), Peyton `74780bbfcf89fca9bc7945a4d4062a1d` (172 m). Tatsächlich vorhandene Terrainpunkte, Münzpositionen und Startupgrades jeweils Motor/Reifen/Nitro 1. Keine Änderung der Strecken oder Medien erforderlich; empfehlenswert ist ausschließlich `events[1].config.stability = "balanced"`.

| Probe | Sam | Peyton |
|---|---:|---:|
| Gas dauerhaft | Sturz bei 64,1 m / 8,05 s | Sturz bei 63,4 m / 10,67 s |
| Gas und Boost dauerhaft | Sturz bei 63,7 m / 7,17 s | Sturz bei 61,7 m / 7,10 s |
| Kontrolliertes Gas, kurz vor Kuppen und im Sprung lösen, ohne Bremse | 16/16 Parameterkombinationen Ziel erreicht (~48 s) | 16/16 Parameterkombinationen Ziel erreicht (~31 s) |

Die Kontrollprobe variiert Kuppenvorausschau und Freigabegrenze auf dem echten Raster. Dies ist eine technische Machbarkeitsprüfung, keine Aussage zum tatsächlichen Schwierigkeitsgefühl eines Kindes. Anfangsneigung bei Vollgas auf ebenem Boden ~19°, bei Boost ~38°, zuvor <1°. Reihenfolge und Ergebnis blieben im Replay identisch. Keine manuelle Spielprobe, kein Rollout durch diese Änderung.
