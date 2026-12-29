# ADR-063 · Betreiber handelt als Besitzer

## Entscheidung

Der Betreiber kann fremde Welten per MCP bearbeiten und veröffentlichen. Die Autorenwerkzeuge ermitteln den Besitzer aus der gespeicherten Zuordnung von Entwurf, Prüfung, Beitrag, Auftrag, Upload, Release oder Welt. Entwürfe, Revisionen, Medien und Veröffentlichungen gehören dem Besitzer. Dessen Objektprüfungen, Revisionsschutz und Kontingente gelten beim Bearbeiten. Die OAuth-Rechte stammen aus der Verbindung des Betreibers.

Mit `list_worlds` und dem Filter `all` sieht der Betreiber alle Welten, ihre Besitzernummer und ihren Sperrstatus. Eine gesperrte Welt lässt sich erst nach der Entsperrung über `decide_report` bearbeiten. Der Zugriff auf Spielstände folgt weiterhin der Spielersitzung.

Eigene Beiträge des Betreibers bleiben in seinem Konto. Vorschau-Links und ihr Kontingent gehören dem handelnden Konto. Die Upload-Adresse bleibt an die OAuth-Verbindung gebunden, auch wenn der gespeicherte Upload dem Weltbesitzer gehört. Das Protokoll erfasst das handelnde Konto. Der Beginn eines fremden Entwurfs erzeugt `operator.edit` mit der Welt als Ziel.

## Verworfene Alternative

Eine Betreiberausnahme in jeder Besitzabfrage verteilt dieselbe Entscheidung über viele Stellen. Eine vergessene Abfrage fällt erst auf, wenn ein konkreter Schritt in einem sonst funktionierenden Ablauf fehlschlägt. Die zentrale Besitzerermittlung verwendet deshalb die vorhandenen fachlichen Prüfungen.
