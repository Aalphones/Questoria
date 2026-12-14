# Questoria 2.0 – M0 · Technische Machbarkeit

Freigegeben am 14.12.2026 nach QUESTORIA_2_MASTERPLAN.md §§ 7.4, 9 und 12.1. Kurze Praxischecks für Mobilgeräte und Desktop. Keine Migration, Buchung oder Produktivveröffentlichung.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 1 | [Spielstand und Karten prüfen](phase-1-bestand.md) | standard | offen |
| 2 | [Fünf Architekturentscheidungen vorbereiten](phase-2-architektur.md) | heikel | offen |
| 3 | [Isometrische Szene ausprobieren](phase-3-pixi.md) | standard | offen |
| 4 | [3D-Strecke ausprobieren](phase-4-babylon.md) | heikel | offen |
| 5 | [Hosting und Autorenverbindung prüfen](phase-5-betrieb.md) | heikel | offen |
| 6 | [Entscheidungen und Geräteabnahme bündeln](phase-6-bericht.md) | standard | offen |

## Gemeinsamer Vertrag

Phase 1 liefert den Vergleichsstand. Phase 2 definiert die Grenzen für die unabhängigen Versuche 3–5. Fehlender Fernzugang blockiert nur die jeweilige Messung. Versuche vom Spielbuild und Deploy trennen. Keine Änderungen an echten Profilen oder Drive-Inhalten.

Je ein kurzer Durchlauf auf einem verfügbaren Mobilgerät und Desktop. Touchflächen möglichst 48 CSS-Pixel, freie Bildschirmränder, Hoch- und Querformat, Tastatur und reduzierte Bewegung berücksichtigen. Keine umfassende Gerätematrix. Emulation kennzeichnen.

Beide Grafikszenen jeweils drei Minuten aktiv bedienen. Gerät, OS, Browser, Pixeldichte, Qualitätsstufe, Ladezeit bei begrenztem Netz, FPS und p95 der Bilddauer ohne Ladephase festhalten. Ziel 60 FPS, auf niedriger Stufe mindestens stabile 30 FPS und p95 höchstens 33,3 ms. Szenen wiederholt verlassen und öffnen, Speichertrend, Freigabe von Renderloop und Eingaben, Hintergrundwechsel, Netzunterbrechung und Kontextverlust prüfen. Nur bei Auffälligkeiten gezielt nachmessen.

## Gesamtabnahme

- [ ] Bestehende Welt und gespeicherter Fortschritt funktionieren mobil und am Desktop.
- [ ] Beide Versuche sind unabhängig bedienbar und anhand derselben Messgrößen bewertet. Ohne reales Tablet bleibt die Tabletfreigabe offen.
- [ ] Der Bericht begründet Grafik- und Betriebsentscheidungen einschließlich Kosten, Schutz der Inhalte und Rückweg. Fehlende Nachweise erlauben keine Freigabe des betreffenden Teils.

## Offene Punkte

Mobilgerät, isoliertes Hosting-Testziel und verfügbare Remote-Clients beim Durchlauf erfassen. Weitere Befunde in [FINDINGS.md](FINDINGS.md).
