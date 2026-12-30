# Action-, Trupp- und Strategiespielmechaniken

Erweiterung des generischen Eventkatalogs im gemeinsamen Git-Paket. Die fünf angenommenen Konzepte werden als vier technische Arbeitspakete umgesetzt. Die vorhandenen Releases und Spielstände bleiben kompatibel. Kein neuer Gameplay-REST-Endpunkt, keine eigene App, kein Echtgeld, keine Marken-Assets. Der Betreiber übernimmt Rollout und Spielabnahme.

| Arbeitspaket | Umfang | Technische Abnahme |
|---|---|---|
| Tor-Läufer (P1) + Runner | gemeinsamer deterministischer Bewegungs-/Kollisionskern, Boden, Flug und Trupp-Profil; konfigurierbare Toroperationen, Wellen/Hindernisse, Pickups, Checkpoints, Ende und Retry | erreichbare authored Strecken/Varianten, stabile begrenzte Zustände; Input, Pause, Restore, definierter Ausgang und Missionsergebnis |
| Helden-Team-RPG | konfigurierbare Rollen, Teams, Spezialangriffe/Cooldowns, Status und Synergien, Zugkampf gegen KI, Handsteuerung und Autoplay; weltbezogener Fortschritt und Training | KI und spezialisierte Fähigkeiten, reguläres Missionsergebnis, wiederherstellbare Team-/Kampfdaten, kein doppeltes Grant |
| Lane Tower Defense | Raster, Verteidiger, Kosten und Ressourcen, Gegnerwellen, Platzierungs-/Reichweitenregeln, Sieg/Niederlage und Retry | determ. Wellen, legale Eingaben, Pause, Speicherzustand, alternative Konfigurationen, Abschluss/Belohnung |
| Karten-Duell-Kern | Regelkonfiguration, Karten-/Zonen-/Stapelzustände, Züge, Kosten, Ziele, begrenzte Effekte und Gegner-KI; Deckbau im Rahmen des generischen Mechanismus | zwei eigenständige Regelprofile, legaler Zugprüfer, endliche Ausführung und Sieg/Niederlage/Retry, Datenzustand speicherbar |

Schnittstellen: Angular-Komponente, Eventregistry und Icon, v2-Content-Schema und Capability/Mechanik-Guide, validierte Medienreferenzen und dynamische Daten wo sinnvoll, begrenzte Savegame-Restore-Zustände. Die Resultate der Trupp-/Runner- und Helden-Mechanik müssen als Datenbus- bzw. autorisierte Spielstands-Information verknüpfbar bleiben; keine hartverdrahteten Welten. Optionale moderne 3D-Renderer, Produktions- und Warenübergabe und Weltinhalte sind klar von funktionsfähigen Spielkern-Inkrementen zu trennen.

Kein separater Spieltestauftrag; Build, Lint, Schema-/Semantik und gezielte lokale technische Proben. Fertigstatus nur für tatsächlich gelieferte, belegte Umsetzung. Der Paketbericht dokumentiert Restpunkte ausdrücklich.
