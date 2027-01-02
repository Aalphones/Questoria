# Bedienung und Spielgefühl

Grundlage sind `services/input-mode.service.ts`, `features/episode/stage-pause.ts`, `features/events/{action-pad.ts,learning-controls.ts,assembly/board-navigation.ts,scene-media/gamepad-focus.ts}`. Das bestehende Layout der jeweiligen Spielfläche bleibt maßgeblich. Alle neuen Belegungen gelten nur im passenden Profil.

| Aktion | Smartphone und Maus | Tastatur | Standardcontroller |
|---|---|---|---|
| Bewegen und greifen | Links transparenter Analogstick mit beweglichem Knauf. Oben greift in Reichweite | WASD oder Pfeile | Linker Stick oder Steuerkreuz |
| Springen, Griff wechseln | Rechts große Sprungfläche | Leertaste | A |
| Seil, Stab oder Objekt | Kleinere Kontexttaste diagonal links über Sprung, Symbol nach Fähigkeit | E | X |
| Lösen, fallen lassen, Auswahl verwerfen | Aktive Verbindung erneut tippen, zum Fallen unten und Sprung oder sichtbare Lösen-Aktion | E löst Seil, S und Leertaste lösen Griff, Esc verwirft Auswahl | X löst Seil, B löst Griff oder verwirft Auswahl |
| Segel lösen / anziehen | Links / rechts halten, optional tippen | A / D oder links / rechts | LT / RT |
| Paddelschub | Mittig einmal tippen | Leertaste | A |
| Schutzziel | Bedrohung direkt antippen | Links/rechts wechseln, Leertaste verscheucht | Steuerkreuz und A |
| Kampf und Menüs | Fähigkeit, dann Ziel antippen, Auswahl jederzeit zurücknehmen | Pfeile, Enter, Esc, optional 1–4 | Steuerkreuz, A, B |
| Kunst, Geste, Bildsuche und Montage | Zeichnen oder Anfang und Ziel antippen, Werkzeug antippen | Pfeile, Leertaste setzt Stift oder hält Objekt, Enter bestätigt, Esc bricht ab | Stick bewegt, A setzt oder hebt ab, B bricht ab, Schultertasten wechseln Werkzeug |
| Pause | Bestehende Pausentaste | Esc nach lokaler Auswahl | Start |

- In den Referenzprofilen genau ein Stick, Sprung und höchstens eine Kontexttaste. Kein Dash, Fadenkreuz oder zusätzlicher Interaktionsknopf. Beim Läufer ohne Fähigkeit nur Sprung. Ohne Verbindung Bodenaktion am Objekt direkt antippen oder per E/X auslösen. Bei Konkurrenz vorab genau eine Aktion markieren. Oben klettert nur im Kletterprofil. Lokale Rücksetzung beliebig oft, keine Herzen oder Energie. Sonstige Profile behalten ihre Belegung.
- Immer nur eine Instanz verarbeitet eine Aktion. Beim Wechsel zwischen Spiel, Dialog, Fokusnavigation, Unteraktion und Pause gedrückte Eingaben bis zur Freigabe sperren. Controlleranschluss und Stickrauschen allein wechseln den Modus nicht. Bei Trennung während einer Aktion pausieren, Eingaben neutralisieren und den nächsten Eingabemodus übernehmen. Touchflächen bei aktiver Tastatur oder Controller ausblenden, auf echte Berührung wieder anzeigen. Maus bleibt klickbar.
- Daumenflächen mindestens 44 × 44 CSS-Pixel, freie Sicht auf Landung, Wasserlinie und Gegner. Sichere Ränder, dynamische Browserhöhe, Hoch- und Querformat ohne Neuladen. Links und rechts unabhängige Pointer mit Capture. Bei Rotation, `pointercancel`, verlorenem Capture, Fokusverlust und Pause keine klemmende Richtung, keine ausgelöste Folgeaktion. Nur das Spielfeld fängt Browsergesten ab. Kein Zwang zu drei Fingern, präzisem Ziehen oder gleichzeitigem Zielen und Springen.
- Erste Handlung in ungefährlicher Situation sichtbar vormachen. Form, Bewegung und Kontrast zeigen Ziel und Treffer, Ton und Vibration ergänzen. Fokus sichtbar, beschriftete Schalter, zugängliche Reihenfolge und gleichwertige Alternative zu zeitkritischem Halten oder Nachfahren. Assistenz, Bewegung reduzieren, Ton und optionale Kurzerklärung pro Einstellung ins Zahnrad. Bei komplexen Aktionen zeigt ein abrufbares Symbol eine kurze Demonstration. Keine zweite Statusleiste.
- Schwierigkeit verändert Vorwarnung, Verfolgertempo und Zielhilfe. Kollisionsflächen, Schwerkraft und Belohnungen bleiben gleich. Freie Kunst endet bewusst, gelöste Ziele führen nach kurzem sichtbaren Erfolg selbst weiter. Bei Fehler sofort am letzten sicheren Ort üben, ohne erneuten Dialog oder Ressourcenkosten.
