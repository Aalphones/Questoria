# Strategie: Spielstände und Gerätewechsel

Solo-Partien werden in TypeScript simuliert und beim Wiederaufnehmen gegen die
zugehörige Inhaltsfassung und die gespeicherte Befehlshistorie geprüft.
Es gibt bewusst keine zweite Simulation in PHP und keinen Multiplayer-Dienst.
Ein Ergebnis und die zugehörigen Fortschritts-/Belohnungsänderungen gehören
weiterhin in dasselbe revisionsgebundene Speicherpaket.

Große Strategie-Zwischenstände werden von Migration 057 transparent in zwei
optionalen, an Profil, Welt, Revision und Slot gebundenen Datensätzen gespeichert:
`run` (Abenteuerpartie) und `match` (Direktpartie). Je Slot gilt das bisherige
Strategie-Limit (220000 Bytes bzw. 180000 für den großen Basismodus); für den
übrigen Welt- und Fortschrittsstand bleiben 256 KiB. Der HTTP-Transport bleibt
kompatibel und ist auf 1 MiB begrenzt. Ältere eingebettete Partiestände bleiben
lesbar; beim nächsten Speichern werden sie automatisch ausgelagert.

Die bisherige Compare-and-swap-Revision sperrt den Datensatz; Hauptstand und
Spielstand-Datensätze werden in derselben InnoDB-Transaktion geschrieben.
Beim Lesen werden alle drei Datensätze in einer Abfrage gelesen. Die Prüfsumme
deckt Speicherbeschädigung auf, ist **kein** serverseitiger Anti-Cheat-Beweis.
Ein fehlender oder beschädigter Datensatz wird nicht stillschweigend geleert.
Es verbleiben höchstens die aktuelle und unmittelbar vorherige Revision;
ein expliziter Reset der Generation entfernt die alten ausgelagerten Stände.

Auf einem zweiten Gerät ist der letzte vom Server bestätigte Stand verfügbar.
Noch nicht synchronisierte Offline-Befehle bleiben bis zur nächsten erfolgreichen
Synchronisierung lokal. Revisionskonflikte werden wie bisher über das lokale
Journal behandelt; alte Geräte können bestätigte Stände nicht einfach überschreiben.
