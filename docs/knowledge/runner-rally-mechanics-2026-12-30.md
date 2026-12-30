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

## Nachschärfung Tor-Läufer: Impulstruppe

Inspiration: [Last War: Survival – Entwicklerlisting](https://play.google.com/store/apps/details?hl=en-US&id=com.fun.lastwar.gp) beschreibt Spurwahl und direkten Kampf; [Mob Control – Entwicklerlisting](https://play.google.com/store/apps/details?id=com.vincentb.MobControl) zeigt Gruppenvervielfachung und Aktion an Toren. Die Werbung war der Nutzerbezug, nicht ein Auftrag zum Kopieren der vollständigen Spiele. Questoria verwendet eigene Spielzeug-Bots, Lichtimpulse und vorhandene, berechtigte Sprite-Assets.

* Ein Trupp sendet in seiner gewählten Spur automatisch Impulse an den nächsten erreichbaren Gegner. Tore und Blöcke in der Spur schützen weiter entfernte Gegner bis zum Passieren. Die Größe des Trupps bestimmt den Impulswert. Feste 20-Hz-Ticks und eine nachvollziehbare Flugzeit bestimmen Treffer, nicht der Canvas. Ein abgeschossener Impuls wechselt bei der Spurwahl nicht nachträglich sein Ziel.
* `enemy.amount` sind Trefferpunkte und die Obergrenze des Truppverlusts bei Kontakt. Ein Gegner, dessen HP durch Impulse auf null fallen, zählt als besiegt und verschwindet mit visueller Trefferrückmeldung vor dem Kontakt. Bleibt ein Gegner am Kontakt übrig, verliert der Trupp entsprechend seinen Rest-HP Einheiten (Minimum eins) und einen Gesundheitspunkt. Bereits besiegte Gegner können weder nochmals treffen noch Punkte vergeben.
* `required_enemies` ist ein optionaler Troop-Zielwert. Die Autorvalidierung prüft Gegneranzahl und maximale Werte, nicht sämtliche möglichen Steuerungsverläufe. Ein explizit geplanter, spielbarer Weg bleibt Pflicht. Bei fehlenden Zielen kein automatischer Erfolg oder Missionsreward. Die frühere Ausweichstrecke bleibt mit unveränderten Daten gültig.
* Vorhandene `pieces[].sprite`, `player_sprite`, `player_animation.run` und `scenery` bleiben wirksam. Optional zusätzlich `troop_projectile: {sprite}` und `player_animation.fire: [{sprite}, ...]` (max. 12) für echte eigene Schussgrafik. Grafikfrei bleiben sichtbare Lichtimpulse, HP-Balken, Truppanimation und Hit-Effekt. Boden- und Flugprofile werden nicht geändert.
* Alte Spielstände ohne Kampf-Snapshot bleiben lesbar; bevorstehende Gegner sind beim Wiederaufnehmen unbeschädigt. Neue Zwischenstände enthalten die begrenzte Menge aktiver Impulse und bereits verursachten Schaden; ein Neustart räumt beides auf.

Technische Beispielstrecke (145 m bei 6 m/s, 24,2 Sekunden): 15 m Tore +4/×2/−3; 33 m Gegner links HP18/Mitte HP30; 51 m Tore +6/×2/÷2; 69 m Fundstück links/Verstärkung Mitte/Block rechts; 87 m Tore −6/+8/×2; 105 m Gegner links HP40/Mitte HP60; 123 m Gegner links HP50/Mitte HP80/Fundstück rechts. Anfang 8 Bots, max. 80, 3 Gesundheit, Pflichtziel 2 Gegner. Technische deterministische Mittellinienprobe: 3 Gegner vor Kontakt besiegt, 45 Bots und 3 Gesundheit im Ziel. Gezieltes Ausweichen ohne Treffer erfüllt das Pflichtziel nicht. Kein Geräte-/Gameplay-Test und kein Anspruch auf nachgebildete Grafiken des Vorbilds.
## Optionale Spurhilfe für kleine Touchscreens

Die offizielle [Disney-Speedstorm-Ankündigung zu Arbee Drive](https://disneyspeedstorm.com/news/disney-speedstorm-community-pit-stop-season-4-update) unterscheidet automatisches Lenken/Beschleunigen von der vom Spieler gewählten Strecke. Questoria greift das Bedienprinzip auf, nicht die Spielgrafiken, Rennstrecken oder Figuren.

Micro Rally bietet **Klassisch** (direkte Lenkung/Gas/Bremse/Drift) und **Spurhilfe** (Auto fährt/lenkt selbst; links, Mitte, rechts auswählen). Die drei Spuren sind echte seitliche Zielpositionen relativ zur Straßenbreite. Im engen Kurvenradius werden sie sanft zum sicheren Fahrkorridor hin geführt. Auf der Fahrt gelten weiterhin Grip, Untergrund, Rampen, Hindernisse, Zeitlimit und die geordneten Checkpoint-/Rundenbedingungen. Die automatische Lenkung ersetzt nur Eingaben, teleportiert nie und überspringt keine Tore. Die Kontrollpunkte werden durch dieselbe drive-Simulation geprüft. Wischen, Tippen auf Fahrbahn/drei große Tasten, Pfeiltasten und Controller-Stick sind mögliche Eingaben. Keine Gerätebewegung oder Sensorberechtigung.

Der Modus wird vor dem Start gewählt und für die Partie gespeichert; zum Wechsel eine neue Partie starten. Alte Speicherpunkte ohne assistLane bleiben klassisch. Direkte Einzelspiele zeichnen im Spurmodus nur begrenzte gültige Spurwahlen im bestehenden deterministischen Journal auf, nicht beliebige Steuerungswerte. Bisherige klassische Bestzeiten bleiben unverändert, Spurhilfe hat separate lokale und Einzelspiel-Bestzeiten. Erträge und Missionsziele benutzen denselben bestehenden Abschlussweg. Autorinnen brauchen keine bestehenden Strecken zu ändern.

Technische Tests: Mittellinie mit originalen Gefahren und beide Außenspuren ohne Gefahren auf den vier autorisierten Beispielkursen, stabiler Spurwechsel im kanonischen Hof-Rennen mit 0 Kollisionen und korrekt erreichter Ziellinie in 29,02 s. Klassische Simulation blieb für je 1500 identische Tick-Eingaben auf vier Kursen unverändert. Kein Browser-/Geräte-Spieltest; weiterführende Strecken können bewusst schwierige Hindernisse auf einzelnen Spuren haben, die einen Wechsel verlangen.
