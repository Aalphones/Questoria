# Desktop-Worker für Questoria

Der Worker fragt ausschließlich den konfigurierten MCP-Server ab. Eine Runde bearbeitet nacheinander höchstens ein Gebäude, eine Sprachzeile, ein Bild, ein Musikstück und ein Geräusch, sofern die jeweils benötigten Fähigkeiten verfügbar sind. Danach wartet er 30 Sekunden. Ohne Antwort von ComfyUI auf `GET /system_stats` bleibt die Bildwarteschlange unberührt. Sprachaufträge mit Referenzen bleiben für Claude Code liegen. Bildaufträge mit Referenzen übernimmt er: Jede Rolle mit Referenz läuft über den Flux-Ablauf mit der ersten Referenz als Vorlage, ohne Referenz gilt Krea. Das gilt auch für Sprites. Solange ComfyUI einen Auftrag rechnet oder warten lässt, holt der Worker weder Bilder noch Sprache noch Musik/Geräusche.

## Renderprofil

Der Worker rendert höchstens 2.000.000 Pixel je Bild (bestätigt für RTX 3060 mit 12 GB), Batch 1, Kanten auf Vielfache von 16. Ohne eigene Datei gelten diese Größen: Hintergrund und Karte 1872×1056, Sammelkarte 1024×1440, Bildantwort und Icon 1024×1024, Sprite 1040×1568. Eine Referenz wird höchstens auf die Ausgabegröße skaliert. Das Zielformat entsteht erst danach durch Zuschnitt und Skalierung. Der Worker prüft jeden Ablauf vor der Warteschlange und zeigt Profil und Rendergröße im Terminal.

Abweichungen stehen in `tools/worker/render-profile.json` (nicht in Git), jeder Eintrag ist freiwillig. Die Datei wird vor jedem Auftrag neu gelesen:

```json
{ "paused": false, "max_pixels": 1500000, "sizes": { "card": [896, 1248] } }
```

Trägt ein Bildauftrag `footprint` (Stadtbild, Rolle `sprite`), läuft statt Freistellen und Figurenformat [`city_sprite.py`](../../data/_authoring/image-tools/city_sprite.py): Das Medium ist ein WebP mit `sprite_base` in seinen Angaben. Besteht das Rohbild die Vorprüfung nicht, scheitert der Auftrag ohne neuen Versuch mit dem Grund im Fehlertext.

Figuren, Icons und Props: `cutout.py` repariert kleine, umschlossene Maskenlücken nur bei verlässlich einfarbigem Bildrand und ursprünglicher Motivfarbe, die sich eindeutig vom Hintergrund unterscheidet. Hintergrundähnliche oder mehrdeutige Innenflächen (z. B. weißes Augenweiß auf weißem Grund) bleiben unverändert; die Warnungen stehen im Worker-Terminal. Für weiße Figurdetails ist ein motivfremder neutraler Hintergrund wie Mittelgrau sinnvoll. Deckende key-farbige Innenflächen und deckende Pixel am Bildrand sind QA-Hinweise, keine automatische Löschung. Ein zusätzlicher Gegenstand oder ein vom Modell eingeschlossener Streifen kann weiterhin eine visuelle Korrektur erfordern. `--keep-holes` bleibt für bewusste Aussparungen verfügbar. Keine geänderte Bildgröße oder Stadtgeometrie.

Bereits gerenderte Rohbilder können ohne weiteren GPU-Render lokal nachbearbeitet werden: Aus dem eigenen ComfyUI-Output `output/Questoria/job-<job-id>-image_*.png` nach Sichtprüfung das exakt passende Original wählen, `cutout.py` erneut ausführen (bei durchscheinendem Ergebnis ggf. vorhandenes `u2net` statt `isnet-anime` testen) und erst dann formatieren. Nicht die fehlerhafte alte Asset-Version ungeprüft überschreiben; Original/Resultat mit kontrastierendem Hintergrund vergleichen. Neue Worker-Bilder verwenden nach einem lokalen Neustart automatisch die korrigierte Freistellung; keine neue Server-API. CPU-Regressionstests ohne Modell/GPU: `python -m unittest discover -s data/_authoring/image-tools -p "test_cutout.py"`.

`paused: true` hält neue Aufträge an, der laufende wird fertig. `max_pixels` lässt sich nur senken, größere Wunschgrößen verkleinert der Worker passend. Sizes heißen wie die Rollen im Auftrag: `background`, `map`, `card`, `answer_image`, `icon`, `sprite`, `prop`. Bei einer ungültigen Datei holt der Worker keine Aufträge.

Kleine Requisiten (`prop`, freigestellt) und einzelne Bilder dürfen optional `render_size: {"width":512,"height":512}` und unabhängig davon `output_size: {"width":256,"height":256}` im Bildauftrag tragen. Ohne Vorgabe bleibt das Rollenprofil erhalten. Die native Größe wird auf 16-Pixel-Raster gerundet und durch die unveränderliche Grenze 2.000.000 Pixel bzw. das kleinere lokale Limit begrenzt. Die Zielgröße wird erst nach dem Freistellen mittels LANCZOS eingepasst (kein Verzerren). Ausgabemaße dürfen nicht mit Stadt-`footprint` kombiniert werden. Server weist falsche Ausgabemaße zurück. Alte Worker können solche Aufträge und neue `prop`-Aufträge nicht übernehmen; neue Worker melden `image_sizes: true` beim Claim. Server zuerst aktualisieren, anschließend Worker. Keine GPU-Probe erforderlich, bis der Rechner wirklich frei ist.

## Einrichtung unter Windows

- Node.js ab 22 und ein Backend mit Migration 037. In der Entwicklung müssen `MCP_ISSUER` und der hier verwendete Ursprung übereinstimmen. Standard ist `http://localhost:8000`. Alternativ lässt sich in PowerShell `$env:QUESTORIA_ISSUER = 'http://127.0.0.1:8000'` setzen. Der Serverbetrieb mit `https://questoria.info` erfordert eine ausdrückliche Umstellung nach dem Deploy.
- Für Bilder werden ComfyUI Desktop auf 127.0.0.1:8188, `comfy` im Suchpfad, [beide gespeicherten Abläufe](../../data/_authoring/image-prompts/GENERATING.md) und die [Bildumgebung](../../data/_authoring/image-tools/README.md) für Zuschnitt und Freistellung benötigt.
- Für Sprache werden FFmpeg im Suchpfad und die [Sprachumgebungen](../../data/_authoring/voice-tools/SETUP.md) benötigt. Qwen3-TTS und Piper verwenden getrennte `.venv-qwen3` / `.venv-piper`. Kokoro (einschließlich HTTP-Client für `martin`) verwendet `.venv-kokoro`. Für Martin muss der deutsche Kokoro-Server auf localhost:8880 laufen.

In PowerShell im Verzeichnis `tools/worker/` starten. Die Installation ist nur bei der Einrichtung und nach Änderungen am Lockfile nötig.

```powershell
npm.cmd ci
node worker.mjs
```

Den ausgegebenen Link im Browser öffnen und am selben Konto anmelden, das die Aufträge erstellt. Der Worker braucht `content:read`, `assets:write` und `jobs:work`. Die Zustimmung erteilt alle Rechte des Kontos; die übrigen danach in „Mein Profil“ unter „Verbundene Apps“ ausschalten. Der Rücksprung an `http://127.0.0.1:8765/callback` wartet zehn Minuten. Nur eine Instanz je Arbeitsverzeichnis starten. Die Anmeldung erneuert sich über die lokale Datei `.tokens.json`. Nur dem eigenen Windows-Konto Zugriff gewähren, niemals teilen. Vor einem Kontowechsel oder bei abgelaufener Verbindung den Worker stoppen, die Verbindung unter „Verbundene Apps“ trennen und die lokale Tokendatei entfernen.

## Musik und Geräusche (lokal, ab Worker 1.1.0)

Server zuerst auf Migration 055 aktualisieren, anschließend laufenden Worker-Auftrag abwarten, Worker stoppen und neu starten. Keine Modelle automatisch herunterladen. Die frühere manuelle ComfyUI-Erzeugung nutzt dieselben Abläufe:

- Musik: [ACE-Step 1.5 Checkpoint, offizielle Vorlage](https://github.com/Comfy-Org/workflow_templates/blob/main/templates/audio_ace_step_1_5_checkpoint.json), identische Knotenverbindungen als gekürzter API-Graph im Modul audio.mjs; Standarddatei ace_step_1.5_turbo_aio.safetensors, 8 Schritte, Batch 1, instrumental. Dauer 78–198 s (durch die tatsächlichen Knotengrenzen gedeckelt, mindestens 3 s Überlänge) rendert 60–180 s fertige Schleife. Aus den 18 s Puffer wählt [loop.mjs](loop.mjs) den Startpunkt so, dass leises Intro und Ausklang wegfallen, beide Enden gleich laut sind und die Naht ruhig liegt. Eine Stille von mindestens 2,5 s in der Schleife verwirft den Take ohne automatisches Neurendern.
- Geräusche: die bereits lokal erprobte [Stable Audio 3 Medium API-Vorlage](../../data/_authoring/audio-prompts/geraeusch.json), stable_audio_3_medium.safetensors und t5gemma_b_b_ul2.safetensors, 8 Schritte, Batch 1. 1–2 s.
- FFmpeg/FFprobe mit libmp3lame, ebur128, volume, silenceremove, loudnorm im Suchpfad. Ausgabe immer MP3 44,1 kHz, 128 kbit/s, -18 LUFS Zielpegel, ohne prompt-/workflow-Metadaten. Musik bekommt eine 3-s-Überblendung gleicher Leistung und **einen** festen Verstärkungsfaktor, nichts wird im Verlauf nachgeregelt; reicht die Spitze nicht, bleibt das Stück leiser. An der fertigen MP3 werden Lautheit, Spitze und Naht gemessen und im Terminal ausgegeben; über 3 dB Pegelsprung zwischen letzter und erster Sekunde scheitert der Auftrag mit audio_loop_seam. SFX werden am Beginn entstummt. Rückgabe ist ein noch zu hörendes Medium, keine automatische Inhaltsfreigabe.

Die lokalen Modellnamen können optional in tools/worker/audio-profile.json (nicht Git) angepasst werden. Beispiel:

    {
      "music": {"enabled": true, "checkpoint": "ace_step_1.5_turbo_aio.safetensors"},
      "sfx": {"enabled": true, "checkpoint": "stable_audio_3_medium.safetensors", "clip": "t5gemma_b_b_ul2.safetensors"}
    }

Die Namen müssen exakt im lokalen ComfyUI /object_info auswählbar sein. Deaktivieren je Typ mit enabled: false. Abweichende Modellarchitekturen (z.B. Split statt All-in-One) benötigen einen geprüften Adapter, nicht nur einen anderen Dateinamen. Bei einer abweichenden bereits funktionierenden lokalen ACE-Version bitte den API-JSON-Export (class_type / inputs, insbesondere Knoten 94/98/3/106), Modellnamen und die Audio-Save-Node prüfen. Keine fremden Prompts/Tokens oder Modelle übermitteln.

Nur lesender Vorabcheck, ohne Aufträge anzulegen oder zu rendern:

    node audio-check.mjs

Die Ausgabe zeigt music und sfx getrennt als available, disabled, audio_profile oder audio_workflow_unavailable. Der Worker prüft dieselben Knoten, Einträge, Dauergrenzen und Werkzeuge vor jeder Queue-Runde. Ungeprüfte Typen werden nicht als verfügbar gemeldet oder abgeholt. Der Status steht zusätzlich in get_worker_status und Entwicklung → Worker. Ausschließlich dann neue Audioaufträge einreihen, wenn ein geeigneter Worker verfügbar ist oder die Wartezeit ausdrücklich akzeptiert wurde.

MCP-Beispielaufrufe (IDs und Prompts sind Platzhalter; keine Aufträge durch die Dokumentation):

    request_asset_generation({world_id: "...", type: "music", role: "music", prompt: "Original gentle instrumental background, soft bells and piano, no vocals", duration_seconds: 90, bpm: 100, idempotency_key: "..."})
    request_asset_generation({world_id: "...", type: "sfx", role: "sfx", prompt: "Short soft sparkle chime, dry and close", duration_seconds: 2, idempotency_key: "..."})

Alternativ draft_id statt world_id. Keine references, voice oder footprint. Bei Wiederholung desselben MCP-Aufrufs denselben idempotency_key benutzen. Der Worker übernimmt nur die eigene ComfyUI-Prompt-ID und das zugehörige Ausgabemedium. Er bricht niemals eine fremde Berechnung ab oder leert den GPU-Speicher. Unklare Submit-/Timeout-/Uploadfehler nach möglichem Rendern werden nicht automatisch neu gerendert. Vor einem manuell neu geöffneten Auftrag den lokalen Verlauf/Output prüfen. Eine vollständig laufende GPU-Warteschlange lässt den Auftrag pending.

## Gebäudemodelle

Für `scene_compile` genügt Node mit den Abhängigkeiten aus dem Lockfile. Der Worker liest die drei Texturen über `get_asset` mit Entwurf und `job_id`. Nur die Verbindung mit der aktiven Leihe erhält dafür die Bytes. Die SHA-256-Werte müssen dem Auftrag entsprechen. Die 60 Sekunden Laufzeit gelten für die Erzeugung im eigenen Thread. Bei Zeitüberschreitung beendet der Worker den Thread und meldet `generation_scene_timeout` über `fail_job`.

Die Kopie in `out/<build_id>.glb` enthält die eingebetteten Texturen. Sie bleibt auch nach einem fehlgeschlagenen Upload lokal liegen. Ein erfolgreicher Upload hat Rolle `model`, Herkunft `generated:building_modular_v1@1` und Lizenz `own`. Erst `complete_job` verknüpft das Modell und das Manifest mit dem Build. [Lokale Ansicht in Babylon](../m0/scene/README.md#gebäudevorschau).

Mit einem Betreiberkonto übernimmt der Worker Bilder, Sprachaufnahmen, Musik und Geräusche für alle Konten. Gebäudeaufträge übernimmt er für sein eigenes Konto. Für jeden Upload verwendet er `job_id` aus der laufenden Leihe. Der Speicher zählt beim Auftraggeber.

## Betrieb und Fehler

Fortschritt und Fehler stehen im Terminal. `list_jobs` und `get_job_status` zeigen Versuche, Frist (UTC), Fehlergrund und Ergebnis-IDs. Bei `generation_out_of_memory` (Grafikspeicher voll) oder `generation_render_limit` (Ablauf passt nicht zum Profil) endet der Auftrag sofort ohne neuen Versuch: andere GPU-Programme schließen oder `max_pixels` senken, beim zweiten den gespeicherten Ablauf prüfen. Bei `generation_ENOENT` die Python-Umgebungen und den Suchpfad prüfen. Bei `generation_failed` oder einem Prozessfehler die ComfyUI-Konsole, Modellinstallation und GPU prüfen. Bei `delivery_…` die Freigaben, Mediengrenzen und den Entwurf prüfen. Prompts, Upload-Adressen und Tokens gehören in keine Fehlermeldung. ComfyUI behält Rohbilder unter `output/Questoria/` und den Verlauf.

Strg+C stoppt den Worker. Nach einem harten Abbruch können unter `tmp/` Arbeitsdateien mit privaten Inhalten zurückbleiben. Nach 15 Minuten kann ein anderer Abholer den Auftrag übernehmen. Nach dem dritten erfolglosen Versuch endet er mit `failed`. Nur vorübergehende Fehler erneut versuchen. Nach dem Upload die Ergebnisse im Entwurf prüfen und über die Autorenwerkzeuge einbinden.

### Fern-Diagnose im Browser und per MCP

Nach Aktualisierung von Server **und** Worker: Entwicklung → Worker zeigt die
tatsächlich beobachteten Polls und Claim-Filter pro OAuth-Verbindung. Der Worker
meldet alle 30 Sekunden einen Heartbeat während der Arbeit und meldet gehaltene
Renderphasen, die tatsächliche native Auflösung inklusive Auffüllung und den
Modellablauf. Fehlende Meldungen sind kein Beweis für einen Prozessabsturz; bei
einem älteren Client bleiben Fähigkeiten unbekannt. Das Feld „letzte OAuth-Nutzung“
ist kein Prozesssignal. Keine Rechenfortschritte ableiten, wenn der Backend-Ablauf
keine Prozentwerte liefert.

Vom Telefon: `get_worker_status` (Betreiber mit `development:approve`) liefert
dieselben eigenen Verbindungen, Warteschlangenzahlen und die jüngsten 100 typisierten Ereignisse.
`without_references=true` ist ein realer Filter, nicht ein Hinweis aus der
Modellwahl. Für Bildreferenzen nutzt dieser Worker Flux; für referenzfreie
Bilder Krea. Bei ausgeschlossenen Aufträgen den passenden Worker verwenden,
nicht blind neu einstellen. Der vorhandene Reiter Medienaufträge bietet
Wiederaufnahme und Abbruch sowie die gesonderte Duplikatprüfung. Logs werden
auf die jüngsten 200 je Verbindung und höchstens sieben Tage begrenzt; kopierte
Diagnosen enthalten keine Rohtexte, Prompts, Adressen, lokalen Pfade oder Tokens.
Die Anzeige kann den Rechner weder fernstarten noch fernsteuern. Wenn der
Worker aktualisiert werden muss, laufenden Auftrag abwarten, lokal stoppen und
wie oben beschrieben neu starten.

### Worker 1.1.1: Wiederaufnahme statt Doppelrender

Jeder Bild-/Audioauftrag nutzt einen stabilen Ausgabepräfix mit Job-ID und einen
lokalen exklusiven Marker in tmp/render-ledger. Ein Timeout der CLI ist keine
Bestätigung, dass ComfyUI gestoppt hat. Der Worker sucht die eigene Ausgabe im
Verlauf, wartet darauf oder meldet render_uncertain. Auch nach Neustart kann
eine vorhandene Ausgabe wiederverwendet werden. Kein erneuter Submit mit
derselben Job-ID, solange ein Marker existiert; niemals fremde GPU-Arbeit
unterbrechen oder Modelle aus deren Speicher entladen. Der Marker bleibt bis
zur bewussten manuellen Klärung, auch bei unklarem Fehler. Nicht löschen, solange
ein Auftrag noch laufen könnte. Ein bewusst neu erstellter Auftrag erhält eine
andere ID. Für bereits unter 1.0/1.1 zufällig benannte Alt-Outputs ist manuelle
Zuordnung nötig; kein automatischer Neurender als Behelf.

Nach Update von Server und Worker prüft node speech-check.mjs lesend, welche
konkreten Sprachdateien/Modelle lokal vorliegen. Kein Download und keine
Sprachprobe. Qwen3-TTS-/Piper-/Kokoro-Modelle erscheinen nur bei lokalem Nachweis,
unvollständige Modelle bleiben unerreichbar; die Queue filtert nach den
tatsächlich gemeldeten Stimmen. HTTP Martin ist nur bei erreichbarer lokaler
Voices-Liste verfügbar. Die lokale Hörprüfung und tatsächliche Laufzeitprobe
bleiben beim Betreiber.

Ab Worker 1.1.4 wird jede Qwen3-/Piper-Aufnahme per Spracherkennung wortgenau geprüft ([check_speech.py](../../data/_authoring/voice-tools/check_speech.py), faster-whisper small auf der CPU). Gleich klingende Schreibungen wie „Rappunzel“ werden gezielt abgeglichen. Zusätzliche Wörter nach einem vollständigen Solltext können an einer messbaren Pause entfernt werden. Die gekürzte Aufnahme wird erneut geprüft. Verbleibende fehlende, falsche oder zusätzliche Wörter und Ton nach dem letzten Wort verwerfen den Versuch.

Scheitert eine mehrsätzige Aufnahme, versucht der Worker einzelne Sätze mit der gewählten Stimme, prüft sie vor dem Zusammensetzen und prüft das Ergebnis erneut. Kurze Silben mit abgesetzten Strichen wie „Ra – pun – zel“ werden einzeln erzeugt, mit Pausen zusammengesetzt und zusammen geprüft. Scheitern alle Versuche, meldet der Worker `generation_speech_mismatch` samt Abweichung. Ohne lokales Small-Erkennungsmodell meldet der Worker keine Qwen3-/Piper-Stimme. Bei Widerspruch kann lokal installiertes Whisper Medium eine zweite Prüfung übernehmen.

### Wiederholte Medienzustellung (ab 1.1.3)

Erst nach erfolgreicher lokaler Erzeugung und Nachbearbeitung werden fertige
Dateien in `tmp/delivery-cache/` atomar hinterlegt. Bei erneut übernommener
identischer Aufgabe werden dieselben SHA-256-geprüften Bytes ohne neue
Generierung zugestellt. Der Schlüssel bindet Aussteller, Auftrag, Welt,
Entwurfsstand, Typ und vollständige Auftragseingabe; keine Eingabetexte,
Upload-URLs oder OAuth-Token im Manifest. Die Medien selbst bleiben lokal
und dürfen deshalb nicht versehentlich geteilt werden. Ein geänderter Auftrag
trifft den alten Eintrag nicht. Beschädigte Einträge werden nicht stillschweigend
neu gerendert. Erfolgreicher Auftragsabschluss entfernt den Eintrag; sonst
bleibt er maximal sieben Tage erhalten. Der Cache ist auf 512 MiB/100 Einträge
begrenzt; bei erschöpftem Speicher wird ein Fehler gemeldet, keine fremde
laufende Lieferung verdrängt. Ein erneut übernommener Auftrag braucht wegen der
serverseitigen Leihprüfung eine frische Upload-ID; unsichere Antworten innerhalb
derselben Leihe werden mit identischen Finalize-/Complete-Idempotenzschlüsseln
wiederholt. Es werden keine freien Servertexte oder lokalen Pfade protokolliert.
Der normale GPU-/Verfügbarkeits-Schutz für die Auftragsübernahme bleibt aktiv.

Technischer, lokaler Test ohne Server/GPU: `node delivery-probe.mjs`.

### Gezielte Bildänderung (Region Edit, Worker 1.1.5)

Ein vorhandenes Bild aus derselben berechtigten Welt bzw. demselben Entwurf
als Quelle verwenden. Separate deckende PNG-Maske mit identischen Abmessungen
(Quelle und Maske jeweils höchstens 2 MP, Kanten höchstens 4096 px) über
`prepare_asset_upload` / `finalize_asset_upload` mit **ausschließlich** Rolle
`conditioning` und passenden Tags speichern. Schwarz schützt, Weiß erlaubt
Änderungen. Keine Grauwerte, keine Transparenz, nicht vollständig weiß oder
schwarz. Bei Poseänderung sowohl alte als auch neue Bein-/Armflächen abdecken.

Auftrag: `request_asset_generation` mit `type: image`, gewünschter Rolle,
Prompt und `region_edit: {source_asset_id, mask_asset_id}`. Keine zusätzlichen
`references`, `render_size`, `output_size` oder `footprint`.
Ungeeignete/ältere Worker nehmen solche Aufträge nicht an.
Worker 1.1.5 prüft den vorhandenen Flux2-Ablauf und die benötigten Knoten;
es werden keine neuen Modelle heruntergeladen oder GPU-Tests ausgelöst.

Der Worker rendert **nur einen** quadratischen Ausschnitt mit Kontext und
übernimmt danach ausschließlich Pixel der weißen Maske. Er hält das
16-Pixel-Raster, Batch 1 und maximal 2.000.000 native Pixel ein. Bei transparenter
Quelle muss die freigestellte Ausgabe exakt dieselbe Crop-Geometrie behalten;
kein Trim, keine Skalierung der gesamten Figur. Das Serverergebnis wird im
jobgebundenen PNG-Pfad dekodiert, kanonisiert und gegen die gespeicherte Quelle
an allen geschützten Pixeln inklusive Alphakanal geprüft (GD-Dekodierauflösung).
Abweichungen werden abgelehnt. Normale Bildaufträge behalten ihren
bisherigen Speicherweg. Originalbilder bleiben eigene Assets.

**Wichtig:** Das ist FLUX-Referenzbearbeitung mit deterministischer Nachmaske,
kein echter Masken-Diffusions-, OpenPose-, Kontur- oder Depth-Controller.
Die Posen/Objekte innerhalb der Maske müssen visuell geprüft werden. Der
Prompt beschreibt die gewünschte Änderung; das Modell darf außerhalb
anders rendern, diese Pixel werden niemals übernommen. Geometrisch
verbindliche Strecken und Stadt-Footprints bleiben Engine-Daten: Führungsbilder
aus ihrer Geometrie gehören künftig an einen lokal nachgewiesenen, festen
Workflow mit expliziten Eingängen statt an beliebige ComfyUI-Graphen.
Für echte Pose/Kontur/Inpaint-Steuerung benötigen wir zunächst den exportierten
funktionsfähigen lokalen API-Graphen samt Nodes, Modellen und Probe.

Offline CPU-Tests: `python -m unittest discover -s data/_authoring/image-tools -p "test_region_edit.py"`
und `php backend/bin/test-region-edit.php` (PHP 8.4 + GD + fileinfo).

### Deckkraft-Qualitätstor für bewusst opake freigestellte Motive

Bei einem neuen Sprite-, Icon- oder Prop-Auftrag, dessen Motiv wirklich
undurchsichtig sein soll (z. B. Steinmauer oder Getreide), den exakten Tag
`opaque-interior` setzen. Nicht bei Glas, Rauch, Geistern oder anderen bewusst
transparenten Motiven; ein Geometrie-Referenzbild allein ist kein Grund für
diese Prüfung. Die Prüfung kontrolliert das bereits formatierte Bild vor dem
Upload: mindestens 2 % des sichtbaren Motivs mit Alpha >=230, und in einer hinreichend
großen, vom Rand erodierten Innenfläche Median-Alpha >=245 sowie höchstens
5 % unter Alpha 230. Sehr dünne Motive werden nicht an einer fehlenden
Innenfläche gemessen. Keine automatische Alpha-Korrektur oder Änderung der
Silhouette; echte Löcher werden weiterhin nicht pauschal gefüllt.

Scheitert die Prüfung, ist der Auftrag nicht READY und wird nicht automatisch
erneut gerendert. Der Worker bewahrt das Original-Rohbild, das beanstandete
formatierte PNG und die kurze Diagnose unter `tmp/alpha-qa/job-<job-id>-image/`
auf, ohne frühere Dateien desselben Jobs zu überschreiben. Der Cache ist auf
7 Tage, 100 Fälle und 512 MiB begrenzt; das Original bleibt außerdem im
zugeordneten ComfyUI-Output. Aus dem Rohbild kann lokal mit vorhandenem
alternativem Freistellungsmodell (z. B. `cutout.py --model u2net`) nach
Sichtprüfung eine bessere Fassung hergestellt werden, ohne erneut zu rendern.
Neue Version erst nach Prüfung einbinden. Der Tag ändert weder Stadt-Footprint-
Preflight noch Region-Edit-Komposition, die ihre eigene Prüfung haben.

CPU-Prüfungen: `python -m unittest discover -s data/_authoring/image-tools -p "test_opaque_interior.py"`
und `node tools/worker/alpha-qa-probe.mjs`.

### Animationsraster: ein Render, bis zu 16 geordnete Einzelbilder (Worker 1.1.7)

Beispiel für einen Laufzyklus mit 8 Posen, Zeilenreihenfolge links nach rechts:

```json
{
  "type": "image",
  "role": "sprite",
  "render_size": {"width": 1536, "height": 1280},
  "output_size": {"width": 384, "height": 640},
  "sprite_sheet": {
    "columns": 4,
    "rows": 2,
    "gutter": 16,
    "alignment": "baseline",
    "guide": "character"
  },
  "references": ["<berechtigte Figur-Asset-ID>"],
  "tags": ["walk-cycle", "opaque-interior"],
  "prompt": "Same character, side view. Row 1: four exact near-foot phases. Row 2: four exact far-foot phases."
}
```

Dazu wie üblich die Welt- oder Entwurfs-ID, Label und Idempotency-Key angeben.
1536 × 1280 sind 1.966.080 native Pixel (unter 2 MP), acht Zellen zu
384 × 640. Batch 1. Das Raster darf nicht stillschweigend verkleinert oder
aufgerundet werden. Native Abmessungen müssen durch 16 und durch die jeweiligen
Rasterachsen teilbar sein. Das normale `output_size` bezeichnet hier **jedes**
Einzelbild; zusammen maximal 4.194.304 Ausgabepixel, 2–16 Frames.
Keine Kombination mit `footprint` oder `region_edit`.

- `guide: "none"`: Krea, keine Referenz, Rasterprompt automatisch.
- `guide: "character"`: Flux, genau eine autorisierte Charakterreferenz,
  die nur die Identität und Materialien vorgibt; keine verbindliche Pose.
- `guide: "sheet"`: Flux, genau eine passende Rastervorlage.
- `guide: "cells"`: Flux, je eine autorisierte Pose-Skizze pro Zelle in
  Zeilenreihenfolge, alle Skizzen mit derselben Ausgangsgröße. Der Worker setzt
  sie automatisch mit gemeinsamer Skalierung auf ein weißes Raster, keine
  künstlich erfundene Anatomie. Neu erstellte Skizzen als
  `reference-only`/ `vector-guide` verschlagworten; das lokal zusammengesetzte
  Führungsbild ist **kein** veröffentlichtes Spielasset.

Der Worker rendert eine einzige Bilderdatei mit unsichtbaren, leeren
Zellrändern. Vor dem Freistellen prüft er das exakte Raster und die Ränder.
Jede Zelle wird separat mit demselben bestehenden CPU-Freistellungsmodell
(eine gemeinsame Modell-Session) bearbeitet. Leere Zellen, auffällige
mehrere große getrennte Figuren, Zellrandüberlappung, Alpha-Fehler bei
`opaque-interior` und ungültige Ausrichtung werden abgelehnt. Alle Zellen
teilen denselben horizontalen Rasterpivot und denselben Skalierungsfaktor;
kein individuelles Strecken oder Neuzentrieren anhand wechselnder Armlängen.
`baseline` richtet die sichtbare Unterkante auf diesen gemeinsamen Rahmen
aus; `cell` hält die relative Zellposition samt intendiertem Auf/Ab erhalten.
Beides sind Bildgeometrie-Regeln, keine automatische Erkennung anatomischer
Gelenke. Kontrolle, ob Pose, Identität, Bewegungsqualität und Reihenfolge
inhaltlich stimmen, bleibt notwendig.

Erst wenn **alle** Frames die technische Prüfung bestehen, erfolgen die
bestehenden Einzelbild-Uploads. Der Auftrag liefert geordnete Asset-IDs;
jedes Asset erhält `sheet-frame-01` … sowie `sprite-sheet` und eine
entsprechende Nummer im Label. Der Server prüft Anzahl, Reihenfolge und
Ausgabegröße; das Roh-Raster selbst ist kein Spielasset.
Bei technischem Fehler kein automatischer zweiter Render und kein READY:
Original-Raster und verfügbares Kandidaten-Raster bleiben im vorhandenen
begrenzten QA-Cache erhalten; Diagnose nennt die Zelle.

Zuerst Server aktualisieren, anschließend lokalen Worker 1.1.7 neu starten.
Ältere Worker übernehmen keine Rasteraufträge. Die Fähigkeit wird nur bei
vorhandenen Python-Bildwerkzeugen und geprüften Flux-/Krea-Workflows angezeigt.
Keine Models/Nodes neu installieren; GPU-Render ist weiterhin das bestehende
Workflow-Verfahren. CPU-Tests ohne echtes Modell:

```
python -m unittest discover -s data/_authoring/image-tools -p "test_sprite_sheet.py"
node tools/worker/sprite-sheet-probe.mjs
php backend/bin/test-sprite-sheet.php
```

Lokale Nachbearbeitung eines bereits vorliegenden Roh-Rasters ohne neuen
Render: `sprite_sheet.py split --config plan.json --source raw.png --out neuer-ausgabeordner`.
`plan.json` enthält genau `sprite_sheet`, `render_size`, `output_size`.
Der optionale lokale Schalter `--already-alpha` ist ausschließlich für
vorher bereits freigestellte RGBA-Raster gedacht; der Worker verwendet ihn
niemals für reguläre Renderaufträge.

### Private Rohbild-Diagnose (Worker 1.1.8)

Bei einem eigenen fehlgeschlagenen Bildauftrag mit Alpha-, Animationsraster- oder Stadt-Sprite-QA kann der Betreiber per MCP `request_job_diagnostic` mit der `job_id` das lokal erhaltene Original anfordern. Danach `get_job_diagnostic` mit derselben ID aufrufen: `pending`/`claimed` bedeutet Übertragung ausstehend, `ready` liefert das unveränderte PNG als Bild, `unavailable` bedeutet keine passende lokale Datei mehr oder ein ungültiges Bild. Die Diagnose ist kein Welt-Asset und wird nicht veröffentlicht. Der Worker prüft sie vor ComfyUI und unabhängig von pausierten Renderaufträgen; sie löst keinen neuen Render aus. Nur `tmp/alpha-qa/job-<job_id>-image/raw.png` (höchstens 7 Tage alt, 8 MiB und 2 MP) wird übertragen. Maximal fünf private Diagnosen je Betreiber für je 24 Stunden; die abgelaufenen Daten werden bei Diagnoseoperationen dieses Kontos gelöscht. Server zuerst aktualisieren, anschließend Worker neu starten. Ohne aktualisierten Server wartet der Worker nach einem fehlgeschlagenen Diagnose-Poll fünf Minuten, bevor er ihn wiederholt.

Beim Fehlschlagen der undurchsichtigen Innenflächenprüfung versucht der Worker vor dem Abbruch eine alternative, bereits lokal zwischengespeicherte CPU-Freistellungsvariante. Keine Modell-Downloads und kein zusätzlicher GPU-Render. Nur eine ebenfalls geprüfte Variante wird als Asset zugestellt.

### Deutsche Lautprobe (Worker 1.1.9)

Nur für die Lautwerkstatt: `request_asset_generation` mit eigenem `draft_id`, `type: speech`, `role: phoneme_candidate`, `speech_mode: phoneme`, `voice: qwen_serena` und genau einer festen Paarung:

| phoneme_id | prompt | Ziellaut |
|---|---|---|
| m | Mmmmmm | /m/ |
| a-long | Aaaaaaa | /aː/ |
| o-long | Ooooooo | /oː/ |
| sch | Schhhhh | /ʃ/ |
| n | Nnnnnn | /n/ |
| l | Llllll | /l/ |
| f | Ffffff | /f/ |
| s | Ssssss | /s/ |

Sprechproben sind Versuche, keine gesicherte phonetische Synthese. Das installierte 0.6B-CustomVoice ignoriert `instruct` im offiziellen Qwen-Code. Eine ausdrücklich lokal konfigurierte 1.7B-CustomVoice bekommt die Halteanweisung nur, wenn die API sie tatsächlich anbietet. Keine Downloads oder anderen Anbieter; normales `speech` mit Wörtern behält seine bisherige strikte ASR-Prüfung.

Nur die äußere Stille wird entfernt; keine Wiederholung, Dehnung oder Verklebung. Eine technische Signalprüfung (0,7–4 s, Mono-PCM 24 kHz, Clipping, Lautstärke, Kontinuität) wird im Worker und unabhängig auf dem Server ausgeführt. Sie beweist weder Lautidentität noch natürliche Aussprache. Eine bestandene WAV-Probe bleibt ausschließlich `phoneme_candidate`, Auftrag `review`, nicht im Spiel verwendbar und nicht übertragbar. Nicht bestandene Proben werden nicht hochgeladen. Die Rohbild-Diagnose und ihre Limits bleiben unverändert.

Betreiber öffnen **Entwicklung → Medienaufträge → Hörprüfung**, laden den angegebenen Kandidaten, hören ihn vollständig ab und entscheiden mit einer kurzen Begründung. Nur der authentifizierte Betreiber-Webdialog kann die konkrete Datei mit derselben SHA-256 und Job-ID freigeben; erst dann erhält sie `voice` und der Auftrag `ready`. Ablehnung bleibt ungeprüft. In der Lautwerkstatt getrennte geprüfte Einzellaute und echte verbundene Silben-/Wortaufnahmen verwenden. Keine automatisch aus Buchstaben zusammengesetzten Worte.

Worker 1.1.10: Lautproben melden automatisch einen festen Diagnosecode im normalen Auftrag (z. B. `generation_phoneme_candidate_qa: qa_too_short` oder `generation_phoneme_runtime: runtime_synthesis_failed`). Warnungen aus fremden Bibliotheken werden nicht mehr als Fehlergrund übernommen. `runtime_sox_missing` wird nur bei einem tatsächlichen fehlgeschlagenen SoX-Dateiaufruf gemeldet, nicht bei einer SoX-Warnung. Ohne eindeutige Meldung bleibt der Fehler `runtime_diagnostic_missing`; keine geratenen Ursachen. Kein extra Diagnoseskript und kein automatischer erneuter Render nach Kandidatenfehler. Alle Signalgrenzen und die manuelle Hörfreigabe bleiben unverändert.
