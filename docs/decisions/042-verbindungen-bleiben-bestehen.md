# ADR-042 · Verbindungen bleiben bestehen

**Angenommen am 25.12.2026.** Teil der [Entwicklungssteuerung](../archive/2026-12/2026-12-25_entwicklungssteuerung/README.md). Ergänzt [ADR-027](027-autorenebene-php-mcp-auf-strato.md).

## Kontext

Eine App bekam nur dann eine Verlängerung, wenn sie `offline_access` anforderte. ChatGPT tut das nicht und verlor nach einer Stunde den Zugriff. Die Zustimmungsseite bot außerdem nur angeforderte Rechte an. ChatGPT merkt sich die Liste vom ersten Verbinden, deshalb musste der Connector für jedes neue Recht gelöscht und neu angelegt werden. Erneuerten ein Chat und ein geplanter Lauf gleichzeitig, wertete der Server das als Missbrauch und beendete die Verbindung.

## Entscheidung

- **Jede Verbindung bekommt ein Refresh-Token** für 60 Tage. Jede Erneuerung ersetzt es und beginnt die Frist neu. `offline_access` wird weiter angenommen und in den Metadaten genannt, hat aber keine Wirkung.
- **Die Zustimmungsseite bietet immer alle Rechte des Kontos an**, unabhängig von der Anfrage. Eingeschränkt wird danach je Verbindung unter „Verbundene Apps“. Eine Erneuerung kann Rechte nie über die Zustimmung hinaus erweitern. Die Tokens tragen die volle Zustimmung, wirksam ist bei jedem Aufruf nur, was Rolle und Konto gerade erlauben ([ADR-054](054-drei-rollen-und-alles-per-mcp.md)). Ein wieder eingeschaltetes Kontorecht gilt deshalb ohne neues Verbinden.
- **Ein eingelöstes Refresh-Token gilt noch 30 Sekunden.** Wird es in dieser Zeit erneut vorgelegt, gibt der Server ein neues Paar aus und widerruft die übrigen Refresh-Tokens der Verbindung. Danach beendet die Wiederverwendung die Verbindung wie bisher.
- **Die Karenz belebt nichts wieder.** Sie gilt nur, solange die Verbindung noch ein gültiges Refresh-Token hat. Nach Trennen, Widerruf oder Kontosperre hilft sie nicht.

## Alternativen

- **Nur angeforderte Rechte anbieten:** gibt einer App nie mehr, als sie verlangt, zwingt bei ChatGPT aber zur Neuanlage für jedes neue Recht.
- **Einzelne Rechte schon auf der Zustimmungsseite abwählen:** ein zusätzlicher Schritt bei jedem Verbinden, obwohl die Schalter im Profil dasselbe leisten.
- **Refresh-Tokens nicht ersetzen:** löst die gleichzeitige Erneuerung, macht ein gestohlenes Token aber unbemerkt nutzbar.

## Konsequenzen

- Jede neue Verbindung hat zunächst alle Rechte des Kontos, beim Betreiber auch die Moderation. Das betrifft auch Apps und Hilfsprogramme, die nur wenige Rechte brauchen.
- Ein gestohlenes, gerade eingelöstes Refresh-Token ist bis zu 30 Sekunden nutzbar. Die nächste Erneuerung der rechtmäßigen App deckt das auf und beendet die Verbindung.
- Bei gleichzeitiger Erneuerung bleibt nur das zuletzt ausgegebene Refresh-Token gültig. Arbeitet eine App mit dem früheren weiter, muss sie sich neu verbinden.
- Verbindungen aus der Zeit davor, die keine Verlängerung haben, müssen einmal neu verbunden werden.
