# Kanalhof auf Rechner und Tablet messen

## Vorschau starten

Für den Rechner allein reicht ein Doppelklick auf `kanalhof.cmd` im selben Ordner. Das Fenster beim Spielen offen lassen. Die [Startseite](http://127.0.0.1:5180/) bietet beide Spielversionen an. Vor dem Wechsel zur WLAN-Vorschau diese lokale Vorschau mit Strg+C beenden, damit Port 5180 frei ist.

In Windows PowerShell auf dem Rechner ausführen. Die Vorschau ist im lokalen Netz erreichbar und nimmt Messdateien an. Nur im eigenen WLAN laufen lassen und anschließend mit Strg+C beenden.

```powershell
Set-Location -LiteralPath 'C:\Users\sasch\develop\EduQuest\tools\m0\scene'
npm.cmd ci
npm.cmd run build
ipconfig
npm.cmd run preview
```

Am Rechner [Babylon öffnen](http://localhost:5180/babylon.html), nach dem Babylon-Lauf den Browser vollständig beenden und neu starten, dann [Three öffnen](http://localhost:5180/three.html). Auf dem Tablet im selben WLAN die unter „Network“ angezeigte Adresse mit Port 5180 öffnen und je nach Lauf `babylon.html` oder `three.html` an den abschließenden Schrägstrich hängen. Bei mehreren Adressen die IPv4-Adresse des WLAN-Adapters aus `ipconfig` nehmen. Bei einer Firewall-Rückfrage nur das private Netz zulassen.

## Pro Gerät und Renderer

1. Browser-Zwischenspeicher leeren und die Seite einmal frisch öffnen. Bei Bedarf gleich `?quality=tablet` anhängen. Die erste Ladezeit zählt ab Seitenstart. Für den Vergleich dieselbe Ausrichtung, Auflösung und Qualitätsstufe beibehalten.
2. **Messen** öffnen oder M drücken. Build-Zeit kontrollieren, Gerätekürzel wie `tablet-1` eingeben (Kleinbuchstaben, Ziffern und Bindestrich). Modell, Betriebssystem, Browser und Besonderheiten unter Notizen eintragen. Das Tablet-Profil begrenzt die Pixeldichte auf 1,25 und verzichtet auf Bloom und Kantenglättung.
3. **Messprogramm starten**. Seite im Vordergrund lassen, Bildschirm wach halten und nicht eingreifen. Der Standardlauf wiederholt sich je drei Minuten mit gebackenem Licht und dynamischem Licht. Eine Minute Kartenansicht und zehn komplette Szenenwechsel folgen. Erst „Vier Messdateien gesendet“ bestätigt den Empfang aller Etappen. Bei einem Fehler die Verbindung prüfen und den Lauf erneut starten. Bereits gespeicherte Dateien bleiben erhalten.
4. **Freies Spiel messen** startet eine neue Runde. Acht Kugeln sammeln und die Leuchtsäule auf dem hohen Dach erreichen. Der Lauf endet am Ziel oder nach zehn Minuten aktiver Messzeit. Bei früherem Ziel mit Retry zurückkehren und weitere freie Runden bis insgesamt zehn Minuten spielen. Eindrücke vor dem letzten Lauf in Notizen ergänzen. Das Feld `notes` wird mit dem jeweiligen Lauf gesendet.

### Drei Fragen für die Notizen

- Reagieren Laufen und Springen rechtzeitig, besonders an der Treppe und beim Ausstieg aus dem Aufzug?
- Bleiben Figur und Ziel sichtbar, wenn du die Kamera in der Gasse oder auf dem Dach drehst?
- Wo ruckelt das Spiel oder wird die Bedienung nach mehreren Minuten spürbar schlechter?

## Bedienung

WASD oder Pfeile laufen relativ zur Kamera. Q und E drehen sie, Leertaste springt, Esc pausiert und R startet neu. Auf dem Touchscreen links ziehen zum Laufen, rechts ziehen zum Drehen, rechts unten springen. Ein Sturz ins Wasser bringt dich zum letzten Checkpoint. Vom Start aus geradeaus über den Platz, hinten links die Treppe hoch, auf dem Dach am rechten Rand zum Aufzug springen und oben nach rechts zum Ziel.

Unter **Messen → Ansicht → iso** schwenkt Ziehen die Karte. Zwei Finger oder das Mausrad zoomen. Kurz tippen platziert ein Haus auf freier Fläche. Grün bedeutet frei, Rot gesperrt. Die Belegung steht auch als Text im Bild.

## Ergebnisse lesen

Die Dateien liegen auf dem Rechner unter `tools/m0/scene/results/`. Das Feld `stage` unterscheidet `baked`, `dynamic`, `iso`, `switches` und `free`. `elapsed_ms` ist Spielzeit in festen Schritten, `duration_s` die aktive Messdauer. Beim Replay zählt der letzte abgeschlossene Durchlauf. Draw Calls und Dreiecke sind Spitzenwerte. Three zählt alle Durchgänge des Composers einschließlich Schatten und Nachbearbeitung. Babylon meldet die Dreiecke aus den aktiven Szenenindizes. Die Wechseldatei enthält Ladezeit und Heap pro Aufbau, fehlende Browserwerte bleiben `null`. Bildzeiten der Spielrunden schließen das Laden aus. Für das Tablet gelten mindestens stabile 30 FPS und p95 höchstens 33,3 ms. Headless-Läufe und Emulation dienen ausschließlich der Funktionsprobe.

Für einen neuen Standardlauf nach Änderungen an Route oder Physik in diesem Ordner in PowerShell `node scripts/record.mjs` ausführen und neu bauen. Beide Renderer verwenden dieselbe Aufzeichnung.
