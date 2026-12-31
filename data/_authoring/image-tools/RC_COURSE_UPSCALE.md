# RC-Kursbilder: nachträgliche 8K-Verfeinerung

Dieses Werkzeug arbeitet **nur mit den vorhandenen Originalbildern**, nicht mit Geometrieskizzen und nicht über die normale Krea/Flux-Auftragswarteschlange. Native Originale bleiben unverändert. Grundlage sind die vom Betreiber gelieferten API-Workflows `SeedVR2.json` und `Upscale.json`, mit fest eingebauter, einzelbildbasierter API-Kette (kein frei ausführbarer Workflow). Die bestehende Referenz-/Rausch-Kette aus `refine_map_tiles.py` wird wiederverwendet.

1. Erst ein tatsächlich passendes, opakes Original aus dem Worker laden, maximal 2.000.000 native Pixel. Datei und exakte Questoria-Asset-ID in ein JSON schreiben:

```json
[
  {"asset_id":"48edf567d2874e6bb218742a03e0efbb.webp","source":"Blumentopf-Ring.webp"}
]
```

Nach erfolgreichem Einzelpilot die Liste bis zu 20 Originale erweitern; niemals dieselbe Asset-ID doppelt. Quellpfade relativ zur Manifestdatei. Native Worker-Aufträge zuerst abschließen lassen; dieses Werkzeug verwendet denselben lokalen ComfyUI-Port 8188 und nimmt keine konkurrierende Arbeit auf.

2. In Questoria die bestehende Pillow/Numpy-Bildtools-Umgebung verwenden:

```powershell
cd data/_authoring/image-tools
.\.venv\Scripts\python.exe rc_course_upscale.py --manifest C:\RC\sources.json --out C:\RC\refined --dry-run
.\.venv\Scripts\python.exe rc_course_upscale.py --manifest C:\RC\sources.json --out C:\RC\refined
```

Das Werkzeug prüft die exakten lokalen Node-Klassen und Modellnamen via ComfyUI `object_info` vor der ersten GPU-Arbeit. Es installiert oder lädt nichts automatisch. SeedVR2 3B FP8, CPU-Offload/36 Blocks, VAE 1024/128 tiled, batch 1, max. 4096. Danach wird die komplette echte SeedVR2-Ausgabe seitenverhältnisgetreu auf längste Kante 8192 gebracht. Die CPU-Leinwand wird sequenziell in 1024²-Crops mit mindestens 128 px Überlappung verfeinert, Flux2 9B Q4, zwei Schritte, ImageAddNoise-Stärke .35 (wie die Benutzer-API, ausdrücklich kein KSampler-Scheduler-Denoise). Maximal 1.048.576 Pixel je Diffusionskachel. Keine 8K-Diffusion. Nahtmethode aus bestehendem Tool: Nachbarn als Kontext und schmaler 32px Übergang. 8K auf einer 120×106-Karte sind ungefähr 72 einzelne Flux-Crops; mehrere Strecken benötigen erhebliche GPU-Zeit.

3. Pro Quellasset eigener Ordner mit Settings/Source-SHA256, unverändertem SeedVR2-Rohbild, einzelnen Crop-Originalen/prompt receipts und Endausgaben. Abbruch/Wiederaufnahme mit exakt demselben Befehl erzeugt für gespeicherte Crops keine neuen GPU-Jobs. Ein unklarer POST/Timeout wird nicht blind wiederholt; bei unklarer Quittung werden lokale Historie und Queue nach dem eindeutigen Präfix gesucht, andernfalls wird gestoppt. Erst wenn die laufende ComfyUI-Arbeit beendet ist, fortsetzen.

4. Ergebnis: `course-8k.png` nur lokal, `course-4k.webp` echtes SeedVR2-Basisbild (max. 4096 px längste Kante), bis zu 16 nicht überlappende 2048px WebP-Detailkacheln und `manifest.json` mit Pixelpositionen, normalisierten `[x,y,w,h]`-Rechtecken, exakten Größen, Bytezahlen und SHA256. Kein Serverasset überschreitet 4096 Pixel oder 8 MiB. Das 8K-Gesamtbild ist absichtlich nicht direkt uploadfähig.

5. **Vor Aktivierung** tatsächlichen exakten Routenkorridor überlagern und optisch prüfen: insbesondere Straßenränder, Kurven, Hindernisse, Maßen und Texturkonsistenz. Flux kann Inhalte verschieben; der lokale Export prüft nur Bildformat, Deckkraft, Seitenverhältnis und vollständige Kachelfläche, keine semantische Geometrie. Nach erfolgreicher Sichtprüfung `course-4k.webp` und die WebP-Detailkacheln einzeln mit Asset-Rolle `background` in die berechtigte Welt/den Entwurf hochladen. Im Kurs die zurückgegebene Basis-Asset-ID als `background` mit `background_mode: "course"` eintragen. `background_detail_tiles` enthält je Kachel genau `{"asset_id":"<zurückgegebene geschützte Asset-ID>","rect":[x,y,w,h]}`; die normalisierten Rechtecke unverändert aus `manifest.json` übernehmen, nicht Pixelkoordinaten, Pfade oder SHA als Asset-ID verwenden. Bei einer tatsächlich gespiegelten Kursgeometrie `background_mirror_x: true` setzen; Basis und Detailkacheln werden gemeinsam gespiegelt. Auf Smartphone/reduzierter Darstellung bleibt das Basisbild sichtbar, nur bei hochauflösendem Desktop mit Maus lädt der Renderer höchstens sechs tatsächlich sichtbare Detailkacheln gleichzeitig. Kein vollständiges 8K-Bitmap im Browser. Kein Upload oder Freigabe geschieht automatisch. Erst den GPU-Pilot auf dem tatsächlich installierten RTX3060-Setup prüfen (CPU-Test ist kein GPU-Test).
