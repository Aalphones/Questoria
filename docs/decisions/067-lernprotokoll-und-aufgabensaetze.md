# ADR-067 · Lernprotokoll und persönliche Aufgabensätze

**Angenommen am 29.12.2026.** Kontrakt: [Plan „Persönliche Aufgaben per MCP“](../planning/2026-12-22_persoenliche-aufgaben/README.md). Ergänzt [ADR-028](028-besitz-rechte-und-beitraege.md) und [ADR-038](038-datenpools-und-dynamische-felder.md).

## Entscheidung

- **Der Browser meldet jede bewertete Aufgabe** an `POST /api/profiles/{profileId}/learning-results`, nicht erst die Missionssumme. Auch eine abgebrochene Mission bleibt so sichtbar. Die vier Summen in `statistics` bleiben unverändert.
- **Lernziele bestimmt der Server** aus dem Release (Pool-Element, ausgelagerte Aufgabe), nie der Browser.
- **Ein Aufgabensatz ersetzt für ein Profil die Elemente genau eines Datenpools.** Ablauf, Aufgabentyp, Anzahl und Belohnung legt weiter die Mission fest. Pools mit `$content`-Verweisen sind nicht anpassbar.
- **Zugriff über MCP:** Jeder Nutzer für die Profile des eigenen Kontos, der Betreiber für alle. MCP-Antworten enthalten Profil- und Kontonummer, nie Namen oder E-Mail.

## Abgrenzung

- **Zu ADR-028:** Der Betreiber sieht das Lernprotokoll aller Profile. Spielstände sieht weiterhin niemand außer dem Spieler.
- **Zu Critical Rule 8:** Die Routen speichern und lesen. Das Backend spielt und wertet nichts aus, `correct` kommt vom Browser.

## Folgen

- Das Protokoll ist so verlässlich wie der Browser des Spielers. Für eine Lernhilfe im privaten Kreis genügt das, als Leistungsnachweis taugt es nicht.
- Ergebnisse bleiben, bis das Profil gelöscht wird.

## Alternativen

- **Persönliche Kopien ganzer Missionen oder Releases:** Jede Weltänderung müsste in alle Kopien nachgezogen werden, Spielstände hingen an abweichenden Releases. Verworfen.
- **Nur die Missionssumme speichern:** zeigt nicht, welche Aufgabe zu schwer war. Verworfen.
