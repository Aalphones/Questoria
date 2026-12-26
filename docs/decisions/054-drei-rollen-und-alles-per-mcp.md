# ADR-054 · Drei Rollen, und alles geht per MCP

**Angenommen am 25.12.2026.** Wirksam mit der [Entwicklungssteuerung](../archive/2026-12/2026-12-25_entwicklungssteuerung/README.md). Ersetzt aus [ADR-048](048-konzepte-und-leitfaeden-als-dokumente.md) den Satz „Agenten löschen nichts und geben nichts frei“ und aus [ADR-046](046-ein-nutzer-ist-ein-spieler.md) die mitgelieferte alte Rolle.

## Kontext

Questoria soll aus jedem Chat heraus weiterentwickelt und verwaltet werden. Heute darf jedes Konto alles bauen, und Freigaben gibt es nur im Browser.

## Entscheidung

- **Drei Rollen:** Betreiber (alles), Autor (eigene Welten, Konzepte, Vorschläge), Spieler (nur spielen, keine MCP-Verbindung). Betreiber ist, wer in `OPERATOR_USER_IDS` steht; Autor und Spieler stehen am Konto.
- **Ein Recht wirkt nur, wenn alle vier Stufen es erlauben:** Rolle, Kontoeinschränkung, erteilte Zustimmung, Schalter der Verbindung. Die Berechnung steht an einer Stelle.
- **Alles, was im Browser geht, geht auch per MCP**, einschließlich Freigaben, Löschen und Nutzerverwaltung. Ausgenommen sind Anmeldung, Passwörter und die Vergabe der Betreiberrolle.

## Alternativen

- **Freigaben nur im Browser:** Ein Agent könnte dann nie über seine eigene Arbeit entscheiden. Sascha will vom Telefon aus im Chat freigeben und hat das abgelehnt.
- **Freies Rechtesystem mit eigenen Rollen:** Für den privaten Nutzerkreis zu schwer.

## Konsequenzen

- Ein Agent, der fremde Texte liest, kann durch eine darin versteckte Anweisung eine Freigabe oder Löschung auslösen, wenn seine Verbindung das Recht dazu hat. Begrenzt wird das durch abschaltbare Rechte je Konto und Verbindung, Bestätigungsfelder beim Löschen, das Protokoll und darin, dass Betreiberrolle und Passwörter nicht erreichbar sind. Ausgeschlossen ist es nicht.
- Wer für unbeaufsichtigte Läufe sicher sein will, schaltet `development:approve`, `users:manage` und `guide:manage` gleich nach dem Verbinden unter „Verbundene Apps“ aus. Die Zustimmung selbst erteilt immer alle Rechte des Kontos ([ADR-042](042-verbindungen-bleiben-bestehen.md)).
- Bestehende Konten werden Autor, neue Konten Spieler.
