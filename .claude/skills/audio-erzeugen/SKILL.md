---
name: audio-erzeugen
description: Musik, Lieder und Geräusche für Spiele lokal mit ACE-Step 1.5 und Stable Audio 3 in ComfyUI erzeugen. TRIGGER wenn Hintergrundmusik, ein Lied, ein Jingle, ein Geräusch, ein Klangeffekt oder ein Umgebungsklang gebraucht wird — auch bei "musik für welt X", "sound", "soundeffekt", "ace-step", "stable audio". SKIP für gesprochene Sprache (→ vertonung) und für Bilder (→ krea2-bilder, flux2-bilder).
---

# Musik und Geräusche erzeugen

Der Standardweg für alle Spiele. Archive, Suno und Gemini aus [ASSET_SOURCES.md](../../../data/_authoring/ASSET_SOURCES.md) nur, wenn lokal nichts Brauchbares entsteht oder Sascha es verlangt.

**Per Questoria-MCP:** Bei verfügbarer Worker-Fähigkeit music/sfx bevorzugt request_asset_generation nutzen (gleichnamige Typen/Rollen, duration_seconds, BPM optional nur Musik; keine Referenzen). get_worker_status prüfen, fertige MP3 anhören und erst dann einbinden. Der folgende manuelle Ablauf bleibt als eigener lokaler Produktionsweg gültig.

**Vorher:** `server_info` — Comfy Desktop muss laufen. Die Warteschlange teilen sich alle Sitzungen: fremde Aufträge nie abbrechen und kein `free_memory`, solange welche laufen.

## Musik und Lieder (ACE-Step)

`run_template` mit `audio_ace_step_1_5_checkpoint`, `wait=false`. Ausgabe ist FLAC.

| Parameter | Inhalt |
|---|---|
| `94.tags` | englisch: Anlass, Stil, Instrumente, Stimmung, Tempogefühl, Gesang oder `no vocals` |
| `94.lyrics` | `[instrumental]`, sonst Liedtext mit `[Verse]` und `[Chorus]` |
| `94.language` | `de` bei deutschem Text |
| `94.bpm`, `94.keyscale` | ruhig um 70, verspielt um 120; Tonart wie `F major` |
| `94.duration`, `98.seconds` | Länge in Sekunden, in beiden gleich |
| `94.seed`, `3.seed` | in beiden gleich; neuer Wert ergibt eine neue Fassung |
| `106.filename_prefix` | Unterordner und Name der Ausgabe |

Anker Instrumental: `calm cozy instrumental background music for a tailor's workshop, soft music box, felt piano, warm acoustic guitar, gentle, peaceful, slow, no vocals`. Anker Lied: `German children's song, cheerful, warm female vocals, acoustic guitar, xylophone, hand claps, simple sing-along melody, very clear pronunciation`, kurze gereimte Zeilen.

## Geräusche (Stable Audio 3)

[geraeusch.json](../../../data/_authoring/audio-prompts/geraeusch.json) in den Scratchpad kopieren, dann `run_workflow` mit der Kopie. Ausgabe ist MP3. Die Galerie-Vorlage `audio_stable_audio_3_medium` nicht nehmen, sie scheitert an der Vorabprüfung.

Zu ändern: `3.text`, `5.seconds`, `6.seed`, `8.filename_prefix`. Der Text ist englisch, nennt Quelle, Material, Raum und Verlauf und endet mit `Length: N seconds`, derselbe Wert wie `5.seconds`. Anker: `A short soft magical sparkle chime when collecting a glowing thread, bright glockenspiel and tiny shimmer, dry, close. Length: 2 seconds`.

## Vor dem Einbau

1. Länge und Pegel mit `ffmpeg -af volumedetect` prüfen.
2. Proben in den Artefakt-Ordner legen, Sascha hört und wählt. Ungehört wird nichts eingebaut.
3. Stille am Rand abschneiden und alle Stücke eines Spiels auf eine gemeinsame Lautheit bringen.
4. Als Medium mit `origin=generated:ace-step-1.5` oder `generated:stable-audio-3-medium` und `license=own` ablegen. Nie ins öffentliche Frontend.

Ins Welt-JSON über `music_asset_id` und `world.sounds`: [Felder und geschlossene Ereignismenge](../../../data/_authoring/JSON_SCHEMA_REFERENCE.md#musik-und-geräusche), [Formate, Pegel und Schleifen-Befehl](../../../data/_authoring/ASSET_REQUIREMENTS.md#12-musik-und-geräusche).
