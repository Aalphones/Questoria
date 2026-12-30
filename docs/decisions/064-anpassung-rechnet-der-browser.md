# ADR-064 · Anpassung rechnet der Browser

Angenommen am 30.12.2026. Ergänzt [das Lernprotokoll](067-lernprotokoll-und-aufgabensaetze.md).

## Entscheidung

Bei einem neuen Missionslauf mit Datenpools liest das Spiel für das eigene Profil über `GET /api/profiles/{profileId}/learning-state?world_id=…` pro Lernziel bis zu acht Ergebnisse der Welt, neueste zuerst, ohne Tonfehler. Regeln gelten für das Profil über alle Welten. Über MCP liest `get_learner_profile` mit `learning:read` den weltübergreifenden Stand. `set_learning_rule` mit `learning:write` setzt für ein Ziel 1, 2, 3 oder `auto`. Die Profilprüfung gilt für beide Werkzeuge.

Der Browser lässt manuell vorgelesene Ergebnisse (`assisted`) aus. Er beginnt bei 2 oder verwendet die letzte gespielte Stufe. Von den letzten fünf Ergebnissen dieser Stufe müssen vier auf Anhieb richtig sein, um aufzusteigen. Ab drei Ergebnissen mit höchstens einem direkten Treffer sinkt die Stufe um eins. Feste Regeln gehen vor. Ein Fehler oder ein weiterer Versuch beim letzten gewerteten Ergebnis macht das Ziel zur Wiederholung fällig.

Die Ziehung beachtet die Quellfilter und reserviert zwingend benötigte Einträge. Sie bevorzugt fällige Ziele und die nächste verfügbare Stufe. Im Lauf bleiben Stufen, offene Wiederholungen und gezogene Kennungen zusammen mit den Aufgabensätzen erhalten. Ohne Lernstand, in der Vorschau und bei alten Läufen bleibt die bisherige Ziehung erhalten. Die allgemeine Lernstufe des Spielstands bleibt unabhängig.

Einträge ohne `stage` zählen als 2. Die Frageleiste zeigt `help_text` mit optionaler Aufnahme `help_audio_path` auf Zielstufe 1 sofort, sonst nach einem Fehler. Die Sternwertung bleibt gleich. Das Ergebnis meldet die tatsächlich gezogene Stufe. Bei mehreren Quellen zählt der erste Eintrag mit Lernziel, bei Toren je Tor.

## Alternativen

Eine Anpassung nur durch Agenten setzt für jede Änderung eine Verbindung zum Autorenwerkzeug voraus. Eine Bestätigung durch den Betreiber verzögert den nächsten Lauf. Die lokale Regel wirkt direkt und bleibt über eine feste Stufe steuerbar.
