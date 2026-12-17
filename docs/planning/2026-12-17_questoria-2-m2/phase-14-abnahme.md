# Phase 14 – Abnahme auf questoria.info

## Kontext

[Kontrakt und finale Akzeptanzkriterien](README.md) · Masterplan § 9 M2: „Spielbarer Slice“, „Abnahme“, „Zusätzliche Community-Abnahme“ · Report-Backs der Phasen 1–13 · Probe-Skripte unter `tools/m2/probes/` · M1 Phase 10 als Muster für Nachweise.

## Akzeptanzkriterien

Die finalen Akzeptanzkriterien der README sind auf questoria.info belegt, jeder Punkt mit Probe, Ergebnis und Datum im Report-Back. Was nicht belegbar war, steht dort als offen mit Grund, nicht als erledigt.

## Umsetzung

- [ ] Vorher sichern (`deploy.cmd backup`).
- [ ] Spielbarer Slice: A baut aus claude.ai (Phase 13) eine neue Welt mit Kanon, zwei Gebieten, drei Missionen, Illustrationen, Icons und Sprachaufnahmen, mindestens ein Bild über die Auftrags-Queue, Vorschau, Review, Veröffentlichen, Community. B und C spielen im Browser mit getrennten Spielständen. B reicht einen Beitrag ein (Mission plus Belohnung im vorhandenen Belohnungsformat plus Asset). A prüft per Vorschau, übernimmt, veröffentlicht. C spielt die neue Mission ohne Fortschrittsverlust. B legt eine eigene Welt an. Ein Agent kompiliert ein Gebäude und lädt es in den M0-Viewer.
- [ ] Sicherheitsliste aus der Masterplan-Abnahme als Probe-Skript `tools/m2/probes/acceptance.mjs` mit Ausgabe je Punkt `[n/m] <Punkt>: ok|FEHLER <Befund>`: unterbrochener Upload, ungültiges Bild und SVG, Pfadtraversal in Asset-ID und Upload-Schlüssel, SSRF bei `import_asset`, abgelaufenes und widerrufenes Token, Veröffentlichung ohne Recht, gleichzeitige Entwurfsänderung, fehlerhafte Aktivierung, Asset ohne Sitzung und ohne Weltzugriff bei bekannter Adresse, dritter Account ohne Einblick in private Welt und Metadaten, Widerruf eines Grants, Sperre einer Community-Welt mit direkter Asset-Adresse, Spielrecht ohne Entwurfs- und Asset-Rechte, fremde Profil-ID im Spielstand, Teilen durch einen nicht berechtigten Agenten, Rollback und Reaktivierung, laufendes Level während einer Veröffentlichung zu Ende spielen. Aus M1 übernommen: Cursor einer fremden Liste oder eines anderen Kontos wird abgelehnt, fremde Spielstände sind weder lesbar noch schreibbar, B als Contributor erhält keine Entwurfsrechte an fremden Welten.
- [ ] Zusätzliche Community-Abnahme aus dem Masterplan Punkt für Punkt (B ändert nichts bei A, B genehmigt nicht selbst, Ablehnen, Änderungen anfordern, exakte Revision, Konflikt nach paralleler Änderung, Lizenzfehler, Merge ohne Publish, Publish mit Credits, gesperrte Welt, erratene Vorschau).
- [ ] Finale Akzeptanzkriterien der README abhaken, Report-Back mit Belegen. README-Bottom-Sektionen füllen (Summary, Files touched, Commits, Deviations, Follow-ups).
- [ ] Masterplan § 9 M2: Arbeitspakete abhaken, Abweichungen (z. B. synchrones `import_asset`, Musik nur als Upload) in einem Satz je Paket nennen. `STATE.md` auf abgeschlossen setzen, Plan nach `docs/archive/2026-12/` (bzw. aktueller Monat) verschieben.

## Report-Back
