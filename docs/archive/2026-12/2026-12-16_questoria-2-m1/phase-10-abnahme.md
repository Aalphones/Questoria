# Phase 10 – Zwei Missionen spielen und M1 abschließen

## Kontext

[Vertrag und Reihenfolge](README.md) · Masterplan § 9 M1, ADR-026 bis 032, M0 REPORT, data/_authoring/README.md und STATE.md. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Der komplette Ablauf ist ohne manuelle Content- oder Codeänderung reproduzierbar. Befunde, Restgrenzen und Rückweg sind dokumentiert. Ein fehlender Pflichtbeleg hält M1 offen.

## Umsetzung

- [ ] Vor dem Aufbau der lokalen Abnahmeumgebung den gewählten Codex- oder Claude-Code-Client starten und einen kurzen Modellaufruf mit aktiver Anmeldung ausführen. Nach dem Start des lokalen Endpunkts die Werkzeugliste mit demselben Client und Questoria-OAuth abrufen. Scheitert eine Probe, den weiterhin offenen Autorenlauf in der ersten Zeile des Abnahmeberichts nennen.
- [ ] Im realen MCP-Client als A ein zweites Gebiet mit zwei aufeinanderfolgenden Missionen erstellen. Dialog, Bildsuche und Belohnung mit vorhandenen Mechaniken kombinieren. Full-Report, Diff und Export per Tool erzeugen. Lokal importieren, Karte öffnen, abschließen und nach Reload weiterspielen. Basis und B-Welt per Hash vergleichen.
- [ ] Ergebnisse der finalen AK mit Client, Umgebung, anonymisierten Revisionen und beobachtetem Verhalten im Plan dokumentieren. Zugriffsgrenzen mit A, B und C einschließlich geratenen IDs, owner_id, Listen, Fehlern, Hashes und nicht angebotenen Jobs belegen. Offene Messungen explizit kennzeichnen, keine Zugangsdaten oder privaten Inhalte einchecken.
- [ ] Toolkit, LLM-Prompt, Glossar, Projektstatus und Betriebsanleitung mit dem tatsächlichen Ablauf abgleichen. Lokale Fixture-Daten klar abgrenzen. Erst bei erfüllten M1-Kriterien Abschlussabschnitte füllen, Plan archivieren, Links und STATE.md nachziehen. M2 separat lassen.
- [ ] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back

**Stand 16.12.2026** · Teilabnahme. M1 bleibt offen. Claude Code 2.1.346 meldete beim Modellaufruf HTTP 401 wegen abgelaufener Anmeldung. Codex war im Suchpfad nicht verfügbar. Der Ersatzlauf verwendete den JavaScript-Client aus dem MCP-SDK mit getrennten lokalen OAuth-Anmeldungen. Alle Daten waren synthetisch. Umgebung: MySQL 8.4.9 auf Loopback, PHP 8.5.12 mit Entwicklungsrouter und aktueller Angular-Vorschau-Build in Headless Chrome. Kein Produktivdeploy.

**Erstellen und übernehmen** · A und B legten getrennte gleichnamige private Welten an. Ihre Basisentwürfe erreichten jeweils Revision 2. A fügte in Folgeentwurf Revision 1 ein Observatorium mit zwei Missionen hinzu. Jede kombiniert Dialog, Bildsuche und Belohnung. `validate_draft(full)` meldete null Blocker und eine Warnung zum Ersatz einer fehlenden Lernstufenvariante. `get_draft_diff` meldete drei neue Objekte, eine Änderung und ein Spielstandrisiko. `export_draft` erzeugte das geprüfte Paket, die lokale CLI importierte es auf die erwartete Basis. Die SHA-256-Präfixe beider Manifeste blieben vor und nach dem Import identisch (A-Basis `d68a707252a1`, B `7f5dd400ec83`). Die danach gelesenen Inhalte und referenzierten Medien stimmten mit den Hashes dieser Manifeste überein.

**Spielen und speichern** · Im Browser öffnete der Dock-Abschluss das Observatorium. Dort war zunächst nur „Start“ erreichbar. Nach Dialog, Treffer in der Bildmitte und Belohnungsbildschirm erschien „Ort geschafft“. Die Ortskarte zeigte nach Reload weiterhin 1 von 2 Orten und öffnete „Fenster“. Während dessen Dialog setzte die CLI den aktiven Zeiger auf die Basis zurück. Das Suchbild wurde danach weiterhin aus dem Folgerelease angezeigt und die Mission ließ sich abschließen. Nach erneuter Aktivierung waren beide Orte abgehakt. Der Spielstand enthielt drei Abschlüsse und drei eindeutige Quittungen einschließlich Dock. Nach erneutem Abschluss von „Fenster“ blieben Anzahl und Eindeutigkeit gleich (Spielstandrevision 25 → 31). Die Quittung belegt den einmaligen Abschlussanspruch. Die Reward-Komponente merkt die Karten-ID im Lauf. Eine persistierte Sammelkartenvergabe wurde hier nicht beobachtet. Zwei parallele PUTs mit derselben Revision ergaben einmal 200 und einmal 409 mit aktueller Revision.

**Zugriff** · B sah in der eigenen Suche nach dem gemeinsamen Slug genau eine Welt. Fremde und geratene Entwurfs-IDs ergaben beim Weltabruf und Diff gleichlautend `not_found`. Eine Eingabe mit `owner_id` ergab `INVALID_ARGUMENT`. Ein veralteter Schreibauftrag von A ergab `revision_conflict` mit eigener aktueller Revision. A und B sahen je 18 Werkzeuge, C mit Leserecht 11 und keine eigenen Welten. Keiner sah Job-, Publish- oder Submit-Werkzeuge. B erhielt für das Manifest von A 404. C erhielt für Manifest und Medium vor, während und nach der Freigabe 404 → 200 → 404. Ohne Sitzung antwortete das Medium mit 403. Die Prüfung deckt diesen lokalen Router ab.

**Spielprobe C** · Mit erteilter Freigabe sah C genau A im Katalog und schloss mit dem eigenen Profil die Dock-Mission ab. Nach Entzug und Reload meldete der Browser, dass die Welt nicht geladen werden konnte. Die Freigabe blieb entzogen.

**Abschluss 17.12.2026** · M1 ist abgeschlossen, die offenen Pflichtbelege sind nach M2 verschoben (Entscheidung Sascha). Entwickelt und geprüft wird ab M2 direkt gegen questoria.info, ein lokaler Wiederholungslauf entfällt. Der Autorenlauf mit Claude Code als echtem Client (Anmeldung, Werkzeugliste, Entwurf anlegen) ist Akzeptanzkriterium von [M2 Phase 1](../../../planning/2026-12-17_questoria-2-m2/phase-1-remote.md). Die restliche Zugriffsmatrix (Cursor, fremde Spielstände, B als Contributor ohne fremde Entwurfsrechte) steht in [M2 Phase 14](../../../planning/2026-12-17_questoria-2-m2/phase-14-abnahme.md). Die Anmeldung von Claude Code funktioniert seit 17.12.2026 wieder (Modellaufruf mit 2.1.346 erfolgreich).

**Rückweg und offene Belege** · Der lokale Zeiger lässt sich mit `preview-reset`, der früher importierten Paket-ID und dem erwarteten aktiven Release zurücksetzen. Beide Releases blieben für A abrufbar. Die Rückkehr zur vorherigen Spielstandversion braucht die passende gesicherte Datenbank und den zugehörigen Programmstand. Offen bleiben der vollständige Autorenlauf mit Codex oder Claude Code sowie die vollständige Zugriffsmatrix einschließlich Cursor, Fremdspielständen und späterer Contributor-Rolle. Offen bleiben außerdem zwei Geräte mit Netzunterbrechung, Prozessabbruch zwischen Umbenennen und Commit, große Zahlenbereiche, Apache, WinSCP, Strato und Web-Clients. Die übrigen Ablehnungsfälle stehen in den Phasen 3 bis 7. M2 bleibt separat.
