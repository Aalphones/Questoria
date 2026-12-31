# ADR-067 · Lernprotokoll und persönliche Aufgabensätze

**Angenommen am 29.12.2026.** Kontrakt: [Plan „Persönliche Aufgaben per MCP“](../archive/2026-12/2026-12-22_persoenliche-aufgaben/README.md). Ergänzt [ADR-028](028-besitz-rechte-und-beitraege.md) und [ADR-038](038-datenpools-und-dynamische-felder.md).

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

## Bindung im Lauf

Abenteuer und Helden-RPG nutzen denselben Missionsstart. Nur die in `data_pool_ids` genannten Pools kommen für einen persönlichen Satz infrage. Missionen ohne Pools und direkte Einzelspiele starten ohne Abfrage. Verlässt der Spieler die Mission während der Abfrage, darf deren Antwort keinen Lauf mehr starten.

Beim Fortsetzen lädt das Spiel die gespeicherten Satzversionen. Fehlt die Bindung, bleiben die Standardaufgaben auch dann erhalten, wenn inzwischen ein Satz aktiv ist. Die Mehrfachauswahl speichert die ursprünglichen Antwortindizes, die erste bestätigte Auswahl, die Zahl der Versuche und den Lösungsstatus in `cursor.interaction`. Zusammen mit Seed, gezogenen Werten und restlichen IDs bleibt damit auch eine unbestätigte Teilwahl der gleichen Aufgabe zugeordnet. Erst ein neuer Lauf übernimmt einen Satzwechsel.

- Nur ein neuer Lauf fragt die für das eigene Profil und Release aktiven Aufgabensätze ab. Sein unveränderliches `taskSets`-Mapping (`pool_id` → `set_id`) liegt mit Seed, Ziehzustand und Aufgabenfortschritt im Spielstand. Die Versionen der tatsächlich gespielten Sätze sind nicht mit der gegenwärtig aktiven Auswahl gleichzusetzen.
- Spielstandformat **7**, Wirtschaftsformat weiterhin 5. Spielstände 2–6 ohne Bindungen werden normalisiert; alte Tabs dürfen einen bereits gespeicherten Stand 7 nicht durch einen älteren Stand überschreiben. Ein Fortsetzen oder Zwischenspeichern darf keine Bindung austauschen oder entfernen. Solange ein persönlicher Lauf gesichert ist, bleibt auch sein Release erhalten; danach gilt die normale Release-Übernahme.
- Bei fehlender Verbindung vor dem Start gelten Standardaufgaben mit Hinweis; bei einem bereits gebundenen, nicht abrufbaren Satz gibt es den Rückweg statt einer neuen, inkonsistenten Ziehung. Abruf ist an Profil, Welt und Release gebunden, Sitzungswechsel leeren den Poolcache.
- Das Lernprotokoll führt `set_id` pro Pool-Ursprung, bei einem eindeutigen Satz zusätzlich im bisherigen Feld. Der Server bestimmt Lernziele anhand der tatsächlich gespeicherten persönlichen Version und prüft Profil, Welt und Pool; weder persönlicher Pool noch Lernziel oder Belohnung werden einem fremden Profil zugeschrieben.
