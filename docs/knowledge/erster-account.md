# Erstes Konto anlegen

Die Einrichtung funktioniert nur, solange die Nutzertabelle leer ist. Eine offene Registrierung gibt es nicht.

1. Das Einrichtungsgeheimnis aus `SETUP_TOKEN` ausschließlich im Header `X-Setup-Token` über HTTPS an `POST /api/setup/user` senden. Den Wert in keiner Anleitung oder Befehlschronik speichern.
2. Im JSON-Objekt `username` und `password` angeben. `email` und `display_name` sind freiwillig. Der Anmeldename hat 2 bis 50 Zeichen, kein @ und keine Leerzeichen am Rand. Das Passwort braucht mindestens 8 Zeichen.
3. Die Antwort 201 nennt die Kontonummer. Diese Nummer in `OPERATOR_USER_IDS` für den Betreiber eintragen. Bis dahin ist das Konto Autor. Verwaltungsrechte vergibt nur dieser Eintrag, nie das Feld `role`.

Ein fehlendes oder falsches Einrichtungsgeheimnis und jede Einrichtung nach dem ersten Konto ergeben 404. Weitere Nutzer legt ein angemeldeter Betreiber über `POST /api/admin/users` an. Ohne Angabe von `role` werden sie Spieler. Siehe [Konten und Sitzungen](../decisions/046-ein-nutzer-ist-ein-spieler.md).
