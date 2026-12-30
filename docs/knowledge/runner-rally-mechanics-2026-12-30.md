# Action-Mechaniken – Runner und Micro Rally

Datum: 30.12.2026. Abgleich mit den ursprünglichen Questoria-Plänen, der veröffentlichten Mechanik-Labor-Runde und offiziellen Produktbeschreibungen. Es werden ausschließlich allgemeine Bewegungs-/Kamera-/Gameplay-Prinzipien übernommen: keine fremden Grafiken, Marken, Level, Soundeffekte oder Melodien.

## Runner (Boden, Flug, Trupp)

Quellen:

- SYBO (Publisher, offizieller Store-Eintrag): https://play.google.com/store/apps/details?hl=en&id=com.kiloo.subwaysurf
- Halfbrick (offizielle Produktseite und Einführung): https://www.halfbrick.com/games/jetpack-joyride-classic und https://www.halfbrick.com/blog/jetpack-joyride-official-trailer
- Freeplay (Entwickler, Torwahl und Gruppe): https://play.google.com/store/apps/details?hl=en_US&id=freeplay.crowdrun.com und https://freeplay.io/unlocking-the-power-of-meta-enhancing-engagement-and-monetization-in-game-development/
- Eigene ursprüngliche Planung: [Runner-Framework](../planning/2026-12-24_runner-framework.md), Tor-Läufer / Oberflächenfeedback (Archiv).

Ableitung: Der Bodenlauf lebt von ankommenden, unmittelbar lesbaren Hindernissen, sichtbarer Vorwärtsfahrt und flüssigen Ausweich-/Sprungaktionen. Der Flug darf nicht nur denselben Lauf mit anderer Taste darstellen: sichtbarer Flugraum, Höhenziel, Cursor-/Fahrzeugpose und aufsteigende Impulse. Beim Tor-Läufer ist die wachsende Formation und nachvollziehbare Torwirkung entscheidend.

Umsetzung: ein gemeinsamer perspektivischer Canvas-Projektor für drei Profile; gerenderte Spur-/Höheninterpolation getrennt vom deterministischen 20-Hz-Spielkern, laufend wandernde Bahn- und Randstreifen mit durchgängiger Kurvengeometrie, tiefensortierte Kulisse und native Hindernisformen. Sprungbogen und physisch lesbare Rutschpose, optional echte freigegebene Frame-Sequenzen; ein eigenständiger Flugglider mit Bank/Pitch in Wolkenkorridor, räumlichen Ringen, Impuls/Boost und Höhen-HUD; eigene Truppformation mit sichtbarer Größenordnung und projiziertem Torergebnis. Die feste Simulations-, Ressourcen-, Savegame- und Missionslogik bleibt unverändert. Kein Claim auf grafische oder mechanische Gleichwertigkeit mit Referenztiteln.

Mechanik-Labor: Kurze, fokussierte Strecken (etwa 20–60 s), nicht der Umfang einer normalen Weltmission. Bereits vorhandene Original-Bot-Run-/Jump-Frames können über die neuen Felder eingebunden werden. Erst gegen konkrete Live-Daten prüfen bzw. nach Veröffentlichung durch Sascha spielen lassen, nicht als Geräteabnahme behaupten.

Offen: vollständig animierte individuelle Sprites für jede Pose in jeder Welt, echte 3D-/GLB-Strecken, prozedurale Chunk-Assemblierung, Geräte-Performance und Spielgefühlabnahme. Die Standardkulisse ist native Originalgrafik, kein Ersatz für eigene hochwertige Weltassets.

## Micro Rally (Referenz)

- PLAION/Deep Silver offizieller Produkt-/Presseauftritt: https://presse.plaion.com/Micro-Machines-World-Series
- Xbox offizieller Launch-Post: https://news.xbox.com/en-us/2017/06/29/micro-machines-world-series-is-now-available-for-xbox-one/
- Halfbrick über dynamische Strecken, Momentum und Kamera im Rennspiel: https://www.halfbrick.com/blog/a-whole-new-way-to-race-in-jetpack-joyride-racing
- Eigene ursprüngliche Planung: [RC-Rennspiel-Konzept](../planning/2026-12-25_rc-rennspiel-konzept.md).

Miniaturmaßstab entsteht durch den Kontrast zum erkennbar größeren Umfeld; Fahrtempo braucht lesbare Kurven, Reifen-/Driftbewegung, Reaktion auf Rampen und Hindernisse sowie eine mitlaufende Kamera. Eigene generische 2,5D-Diorama-Objekte, keine Kopien bekannter Rennstrecken.

Umsetzung: drei erkennbare Original-Diorama-Materialien (Garten mit Pflanzen/Gießkanne; Werkbank mit Stift/Behältern/Holz; Hof mit Pflaster und Sitzbank), stabile Weltkulisse außerhalb des fahrbaren Korridors, perspektivische Kurvenränder und körperhaft gezeichnete Rampen, Reifenbewegung aus tatsächlich gefahrener Distanz, weltfeste Drift-/Schmutzspuren, zeitabhängige Hazard-Ringe, sichtbare Kontakte und geschwindigkeitsabhängige, an Sim-Ticks gekoppelte Mitfahrkamera. Vollbreite bleibt responsive. Optionale echte Schlamm-/Eis-/Boostzonen ändern Fahrphysik über denselben Kernel für Spieler und KI; alte Strecken ohne diese Felder verhalten sich unverändert. Ein kurzer Garten-Sprint mit 2 Runden ist als zusätzliche MCP-Variante enthalten (kein neuer Live-Content).

Offen: vorgerenderte eigene Diorama-Sets und individuelle Modell-/Reifenframes, fein balancierte Fahrzeuge/Meisterschaften, Cup/Werkstatt/Ghost/Mehrspieler sowie reale Spielgefühl-/Geräte-/Performanceabnahme. Keine Behauptung, mit den kommerziellen Vorbildern gleichwertig zu sein.
