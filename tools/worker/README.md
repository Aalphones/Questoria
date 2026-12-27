# Desktop-Worker für Questoria

Der Worker fragt ausschließlich den konfigurierten MCP-Server ab. Eine Runde bearbeitet nacheinander höchstens ein Gebäude, eine Sprachzeile und ein Bild. Danach wartet er 30 Sekunden. Ohne Antwort von ComfyUI auf `GET /system_stats` bleibt die Bildwarteschlange unberührt. Sprachaufträge mit Referenzen bleiben für Claude Code liegen. Bildaufträge mit Referenzen übernimmt er: Sprites bekommen die erste Referenz als Vorlage in den Flux-Ablauf, alle anderen Rollen entstehen mit Krea ohne Referenzbild. Ein Sprite ohne Referenz scheitert, weil der Flux-Ablauf ein Bild verlangt. Querformate rendert er mit 1872×1056, also unter 2 Mio. Pixeln.

## Einrichtung unter Windows

- Node.js ab 22 und ein Backend mit Migration 037. In der Entwicklung müssen `MCP_ISSUER` und der hier verwendete Ursprung übereinstimmen. Standard ist `http://localhost:8000`. Alternativ lässt sich in PowerShell `$env:QUESTORIA_ISSUER = 'http://127.0.0.1:8000'` setzen. Der Serverbetrieb mit `https://questoria.info` erfordert eine ausdrückliche Umstellung nach dem Deploy.
- Für Bilder werden ComfyUI Desktop auf 127.0.0.1:8188, `comfy` im Suchpfad, [beide gespeicherten Abläufe](../../data/_authoring/image-prompts/GENERATING.md) und die [Bildumgebung](../../data/_authoring/image-tools/README.md) für Zuschnitt und Freistellung benötigt.
- Für Sprache werden FFmpeg im Suchpfad und die [Sprachumgebungen](../../data/_authoring/voice-tools/SETUP.md) benötigt. Orpheus und der HTTP-Client für `martin` verwenden `.venv-orpheus`. Für Martin muss der deutsche Kokoro-Server auf localhost:8880 laufen. Andere Kokoro-Stimmen verwenden `.venv-kokoro` mit Torch.

In PowerShell im Verzeichnis `tools/worker/` starten. Die Installation ist nur bei der Einrichtung und nach Änderungen am Lockfile nötig.

```powershell
npm.cmd ci
node worker.mjs
```

Den ausgegebenen Link im Browser öffnen und am selben Konto anmelden, das die Aufträge erstellt. Der Worker braucht `content:read`, `assets:write` und `jobs:work`. Die Zustimmung erteilt alle Rechte des Kontos; die übrigen danach in „Mein Profil“ unter „Verbundene Apps“ ausschalten. Der Rücksprung an `http://127.0.0.1:8765/callback` wartet zehn Minuten. Nur eine Instanz je Arbeitsverzeichnis starten. Die Anmeldung erneuert sich über die lokale Datei `.tokens.json`. Nur dem eigenen Windows-Konto Zugriff gewähren, niemals teilen. Vor einem Kontowechsel oder bei abgelaufener Verbindung den Worker stoppen, die Verbindung unter „Verbundene Apps“ trennen und die lokale Tokendatei entfernen.

## Gebäudemodelle

Für `scene_compile` genügt Node mit den Abhängigkeiten aus dem Lockfile. Der Worker liest die drei Texturen über `get_asset` mit Entwurf und `job_id`. Nur die Verbindung mit der aktiven Leihe erhält dafür die Bytes. Die SHA-256-Werte müssen dem Auftrag entsprechen. Die 60 Sekunden Laufzeit gelten für die Erzeugung im eigenen Thread. Bei Zeitüberschreitung beendet der Worker den Thread und meldet `generation_scene_timeout` über `fail_job`.

Die Kopie in `out/<build_id>.glb` enthält die eingebetteten Texturen. Sie bleibt auch nach einem fehlgeschlagenen Upload lokal liegen. Ein erfolgreicher Upload hat Rolle `model`, Herkunft `generated:building_modular_v1@1` und Lizenz `own`. Erst `complete_job` verknüpft das Modell und das Manifest mit dem Build. [Lokale Ansicht in Babylon](../m0/scene/README.md#gebäudevorschau).

## Betrieb und Fehler

Fortschritt und Fehler stehen im Terminal. `list_jobs` und `get_job_status` zeigen Versuche, Frist (UTC), Fehlergrund und Ergebnis-IDs. Bei `generation_ENOENT` die Python-Umgebungen und den Suchpfad prüfen. Bei `generation_failed` oder einem Prozessfehler die ComfyUI-Konsole, Modellinstallation und GPU prüfen. Bei `delivery_…` die Freigaben, Mediengrenzen und den Entwurf prüfen. Prompts, Upload-Adressen und Tokens gehören in keine Fehlermeldung. ComfyUI behält Rohbilder unter `output/Questoria/` und den Verlauf.

Strg+C stoppt den Worker. Nach einem harten Abbruch können unter `tmp/` Arbeitsdateien mit privaten Inhalten zurückbleiben. Nach 15 Minuten kann ein anderer Abholer den Auftrag übernehmen. Nach dem dritten erfolglosen Versuch endet er mit `failed`. Nur vorübergehende Fehler erneut versuchen. Nach dem Upload die Ergebnisse im Entwurf prüfen und über die Autorenwerkzeuge einbinden.
