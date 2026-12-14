# Questoria 2.0 – M0 · Bestand, Grafikversuche und Strato-Integration

Freigegeben am 14.12.2026 nach QUESTORIA_2_MASTERPLAN.md §§ 7.4, 9 und 12.1. Kurze Praxischecks für Mobilgeräte und Desktop. Keine Migration, Buchung oder Produktivveröffentlichung.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 1 | [Spielstand und Karten prüfen](phase-1-bestand.md) | standard | Bestand erhoben, Geräteabnahme offen |
| 2 | [Fünf Architekturentscheidungen vorbereiten](phase-2-architektur.md) | heikel | offen |
| 3 | [Isometrische Szene ausprobieren](phase-3-pixi.md) | standard | offen |
| 4 | [3D-Strecke ausprobieren](phase-4-babylon.md) | heikel | offen |
| 5 | [PHP-MCP mit OAuth für Strato integrieren](phase-5-betrieb.md) | heikel | offen |
| 6 | [Entscheidungen und Geräteabnahme bündeln](phase-6-bericht.md) | standard | offen |

## Gemeinsamer Vertrag

Phase 1 liefert den Vergleichsstand. Phase 2 dokumentiert die feste Betriebsentscheidung für Strato mit PHP, MySQL und dem bestehenden MCP-Kern mit OAuth. Die Grafikversuche aus Phase 3 und 4 bleiben außerhalb von Spielbuild und Deploy. Phase 5 integriert den Autorenendpunkt ins Backend. Echte Profile und Drive-Inhalte bleiben unverändert.

Je ein kurzer Durchlauf auf einem verfügbaren Mobilgerät und Desktop. Touchflächen möglichst 48 CSS-Pixel, freie Bildschirmränder, Hoch- und Querformat, Tastatur und reduzierte Bewegung berücksichtigen. Keine umfassende Gerätematrix. Emulation kennzeichnen.

Beide Grafikszenen jeweils drei Minuten aktiv bedienen. Gerät, OS, Browser, Pixeldichte, Qualitätsstufe, Ladezeit bei begrenztem Netz, FPS und p95 der Bilddauer ohne Ladephase festhalten. Ziel 60 FPS, auf niedriger Stufe mindestens stabile 30 FPS und p95 höchstens 33,3 ms. Szenen wiederholt verlassen und öffnen, Speichertrend, Freigabe von Renderloop und Eingaben, Hintergrundwechsel, Netzunterbrechung und Kontextverlust prüfen. Nur bei Auffälligkeiten gezielt nachmessen.

## Gesamtabnahme

- [ ] Bestehende Welt und gespeicherter Fortschritt funktionieren mobil und am Desktop.
- [ ] Beide Versuche sind unabhängig bedienbar und anhand derselben Messgrößen bewertet. Ohne reales Tablet bleibt die Tabletfreigabe offen.
- [ ] Der Bericht begründet die Grafikentscheidungen und belegt die Integration des MCP-Endpunkts, die Trennung der Rechte und den Rückweg bei fehlerhaften Releases.

## Offene Punkte

Mobilgerät, isolierte Strato-Testumgebung und verfügbare MCP-Clients beim Durchlauf erfassen. Weitere Befunde in [FINDINGS.md](FINDINGS.md).
