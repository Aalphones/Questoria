# Miniwelt für den Karten- und Spielstandcheck

Dieser Ordner bildet eine eigene Content-Wurzel ab. Die Miniwelt hat zwei Lernstufen, eine Etappe, eine Ortskarte mit zwei Kacheln und eine kurze Formenaufgabe. Alle Texte und Bilder wurden für diese Probe erstellt.

Für einen isolierten Lauf `CONTENT_PATH` im lokalen PHP-Prozess auf diesen Ordner setzen, das vorhandene Backend mit einer eigenen lokalen Datenbank starten und das Frontend an diese Instanz anbinden. Der Entwicklungsrouter `backend/dev-router.php` setzt `CONTENT_PATH` selbst auf `data/`. Daher beim isolierten Start `backend/public/index.php` für API-Anfragen und `backend/public/content-gate.php` für Medien aufrufen.

Mit einem frischen Testprofil Miniwelt → Start → Insel → Startpunkt öffnen, „Kreis“ wählen und den Lauf abschließen. Nach dem Neuladen und nach einer erneuten Anmeldung in einem frischen Browserkontext muss am Startpunkt der Haken erscheinen. Die zweite Lernstufe „Weiter“ lädt unter derselben Event-ID eine andere Frage.
