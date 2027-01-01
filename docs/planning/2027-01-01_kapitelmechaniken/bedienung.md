# Bedienung und Spielgefühl

Grundlage sind `services/input-mode.service.ts`, `features/episode/stage-pause.ts`, `features/events/{action-pad.ts,learning-controls.ts,assembly/board-navigation.ts,scene-media/gamepad-focus.ts}`. Das bestehende Layout der jeweiligen Spielfläche bleibt maßgeblich. Alle neuen Belegungen gelten nur im passenden Profil.

| Aktion | Smartphone und Maus | Tastatur | Standardcontroller |
|---|---|---|---|
| Bewegen und greifen | Links Richtungsfläche mit gleitendem Wechsel. Oben greift in Reichweite | WASD oder Pfeile | Linker Stick oder Steuerkreuz |
| Springen, Griff wechseln | Rechts große Sprungfläche | Leertaste | A |
| Verbindung oder Objekt | Rechts zweite Fläche mit hervorgehobener Aktion | E | X |
| Lösen, fallen lassen, Auswahl verwerfen | Aktive Verbindung erneut tippen, zum Fallen unten und Sprung oder sichtbare Lösen-Aktion | E löst Seil, S und Leertaste lösen Griff, Esc verwirft Auswahl | X löst Seil, B löst Griff oder verwirft Auswahl |
| Segel | Eine Fläche halten und loslassen, alternativ Umschalten | D oder rechts | RT oder A |
| Schutzziel | Bedrohung direkt antippen | Links/rechts wechseln, Leertaste verscheucht | Steuerkreuz und A |
| Kampf und Menüs | Fähigkeit, dann Ziel antippen, Auswahl jederzeit zurücknehmen | Pfeile, Enter, Esc, optional 1–4 | Steuerkreuz, A, B |
| Kunst, Geste, Bildsuche und Montage | Zeichnen oder Anfang und Ziel antippen, Werkzeug antippen | Pfeile, Leertaste setzt Stift oder hält Objekt, Enter bestätigt, Esc bricht ab | Stick bewegt, A setzt oder hebt ab, B bricht ab, Schultertasten wechseln Werkzeug |
| Pause | Bestehende Pausentaste | Esc nach lokaler Auswahl | Start |

- Bei einem erreichbaren Hotspot am Boden ohne aktive Verbindung zeigt eine eigene Interaktionsfläche die Aktion. E/X bedient dann den Hotspot, sofern die markierte Seilaktion fehlt. Bei Konkurrenz lässt sich die Markierung vor Auslösung mit Tab/RB oder Tipp auf das Symbol wechseln. Nur die markierte Aktion feuert. Richtung nach oben ersetzt ausschließlich in Kletterprofilen den bisherigen W-Sprung. Alte Belegungen und Laufhilfe bleiben andernorts erhalten.
- Immer nur eine Instanz verarbeitet eine Aktion. Beim Wechsel zwischen Spiel, Dialog, Fokusnavigation, Unteraktion und Pause gedrückte Eingaben bis zur Freigabe sperren. Controlleranschluss und Stickrauschen allein wechseln den Modus nicht. Bei Trennung während einer Aktion pausieren, Eingaben neutralisieren und den nächsten Eingabemodus übernehmen. Touchflächen bei aktiver Tastatur oder Controller ausblenden, auf echte Berührung wieder anzeigen. Maus bleibt klickbar.
- Daumenflächen mindestens 44 × 44 CSS-Pixel, freie Sicht auf Landung, Wasserlinie und Gegner. Sichere Ränder, dynamische Browserhöhe, Hoch- und Querformat ohne Neuladen. Links und rechts unabhängige Pointer mit Capture. Bei Rotation, `pointercancel`, verlorenem Capture, Fokusverlust und Pause keine klemmende Richtung, keine ausgelöste Folgeaktion. Nur das Spielfeld fängt Browsergesten ab. Kein Zwang zu drei Fingern, präzisem Ziehen oder gleichzeitigem Zielen und Springen.
- Erste Handlung in ungefährlicher Situation sichtbar vormachen. Form, Bewegung und Kontrast zeigen Ziel und Treffer, Ton und Vibration ergänzen. Fokus sichtbar, beschriftete Schalter, zugängliche Reihenfolge und gleichwertige Alternative zu zeitkritischem Halten oder Nachfahren. Assistenz, Bewegung reduzieren, Ton und optionale Kurzerklärung pro Einstellung ins Zahnrad. Bei komplexen Aktionen zeigt ein abrufbares Symbol eine kurze Demonstration. Keine zweite Statusleiste.
- Schwierigkeit verändert Vorwarnung, Verfolgertempo und Zielhilfe. Kollisionsflächen, Schwerkraft und Belohnungen bleiben gleich. Freie Kunst endet bewusst, gelöste Ziele führen nach kurzem sichtbaren Erfolg selbst weiter. Bei Fehler sofort am letzten sicheren Ort üben, ohne erneuten Dialog oder Ressourcenkosten.
