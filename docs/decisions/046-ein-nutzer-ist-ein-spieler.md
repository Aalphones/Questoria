# ADR-046 — Ein Nutzer ist ein Spieler

**Angenommen am 24.12.2026.** Ersetzt das gemeinsame Elternkonto und den bisherigen Verwaltungsweg aus [ADR-008](008-zugang-und-sitzung.md). Ergänzt die [Zugriffsprüfung](029-geschuetzte-auslieferung.md).

**Ergänzt am 25.12.2026:** [ADR-054](054-drei-rollen-und-alles-per-mcp.md) führt die Rollen Autor und Spieler ein und ersetzt die mitgelieferte alte Rolle.

## Entscheidung

Jeder Spieler meldet sich mit Anmeldename oder E-Mail und Passwort an. Eine E-Mail ist freiwillig. Auf einem gemeinsam genutzten Gerät wechseln die Spieler durch Abmelden und erneutes Anmelden. Eine offene Registrierung bleibt ausgeschlossen.

Der Betreiber legt das erste Konto mit dem [geschützten Einrichtungsaufruf](../knowledge/erster-account.md) an. Weitere Konten verwaltet er über `/api/admin/users`. Die Betreiberrechte richten sich bei jedem Aufruf nach `OPERATOR_USER_IDS`. Die bisherige Rolle bleibt für ältere Clients in der Antwort. Betreiber können über die Verwaltung weder gesperrt noch gelöscht oder umbenannt werden. Änderungen protokolliert das Backend mit Aktion und Kontonummern.

Das Konto behält die interne Profilzeile. So bleiben die Schlüssel für Spielstände, Erfolge und Statistik erhalten. Bei mehreren Zeilen erscheint die älteste nach Nummer. Fehlt sie, legt der erste Profilabruf sie unter einer Sperre der Nutzerzeile an. Die API bietet keine Profilauswahl oder separate Profillöschung mehr an.

## Konsequenzen

- Nach zehn Fehlversuchen für dieselbe Kombination aus Login und IP-Adresse pausieren Spiel und OAuth-Anmeldung bis zum Ende des 15-Minuten-Fensters.
- Bei einer Kontosperre oder einem vom Betreiber neu gesetzten Passwort verfallen Sitzungen, verbundene Apps und offene Zustimmungen. Beim eigenen Passwortwechsel bleibt der Zugang der Apps bestehen und nur dieses Gerät erhält ein neues Cookie. Der Sitzungsbeginn im Token unterscheidet auch vor und nach einem Widerruf in derselben Sekunde ausgestellte Cookies.
- Anzeigename und Bild ändert der Nutzer selbst. Für E-Mail und Passwort braucht er das aktuelle Passwort. Eigene Bilder liegen außerhalb des Webroots in `backend/storage/avatars/` und sind nur für das zugehörige Konto und Betreiber abrufbar.
- Löschen entfernt Profil, Spielstände, Freigaben an das Konto und eigene Profilbilder. Verhindert ein Fremdschlüssel etwa wegen einer eigenen Welt die Löschung, bleiben auch die Freigaben bestehen. Das Konto kann gesperrt werden.
- Betreiber dürfen aktive veröffentlichte Welten auch bei einer Weltsperre lesen und spielen. Das erweitert keine Rechte auf Entwürfe, privaten Kanon, Beiträge und Veröffentlichung.
