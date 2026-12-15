# 7 · Geräte- und Clientlauf (Sascha)

Diese Phase erledigt Sascha selbst. Sie liefert die Werte, die kein Agent erzeugen kann: echtes Tablet, echtes Spielgefühl, echte Chat-Clients.

## Kontext

- `tools/m0/scene/MESSEN.md` (Schritt-für-Schritt aus Phasen 4 und 5).
- `backend/README.md`, Abschnitt Client-Anmeldung (Phase 6).

## Abnahme

- Unter `tools/m0/scene/results/` liegen für Babylon und Three je ein Messprogramm und ein freies Spiel vom Tablet sowie je ein Messprogramm vom Desktop-Browser. Fehlt ein Tablet, steht das in `notes` des Desktop-Laufs.
- Jeder freie Lauf hat in `notes` drei Antworten: Fühlt sich Laufen und Springen direkt an? Ist das Ziel ohne Erklärung klar? Welche Version sieht besser aus?
- claude.ai und, falls im Konto verfügbar, ChatGPT sind gegen den MCP-Endpunkt im Strato-Testbereich verbunden; je Client ist notiert, ob `get_capabilities` antwortet und ob ein im Chat erzeugtes oder hochgeladenes Bild über `probe_image_transfer` oder `probe_upload_url` ankam. Fehlte der Testbereich in Phase 6, entfällt dieser Teil und bleibt offen.

## Arbeitsschritte

- [ ] Messungen nach `MESSEN.md`: Tablet Babylon, Tablet Three, Desktop Babylon, Desktop Three.
- [ ] Freies Spiel je Renderer auf dem Tablet bis zum Ziel und weiter bis 10 Minuten; Antworten in `notes`.
- [ ] claude.ai und ChatGPT mit dem Test-Endpunkt verbinden, `get_capabilities` aufrufen lassen, ein Bild übertragen lassen; Ergebnis je Client als eine Zeile im Report-Back.

## Report-Back
