# Fahrgeräusche: Bergfahrt, Reittiere, Micro Rally

Keine Musik und keine Audio-Samples sind Teil dieser Codeänderung. Die folgenden IDs sind ausschließlich Beispiele für vorhandene oder durch den Asset Worker zu erstellende, echte Audiodateien. Die Welt muss die jeweilige Datei in ihrem Release besitzen (Rolle `sfx` bzw. `music`). Ohne optionale Konfiguration bleiben alte Levels unverändert.

Hill-Climb (`hill_climb.config`, auch direkte Endlos-Strecken):

```json
{
  "sound_profile": {
    "mode": "engine",
    "loop_asset_id": "traktor-motor-loop.ogg",
    "brake_asset_id": "reifen-rutschen.ogg",
    "landing_asset_id": "fahrwerk-landung.ogg",
    "crash_asset_id": "aufprall.ogg"
  },
  "music_asset_id": "bergfahrt-musik.ogg"
}
```

Reittier (im selben Hill-Climb-Ereignis, unabhängig vom Sprite):

```json
{
  "sound_profile": {
    "mode": "hooves",
    "step_asset_id": "einzelner-huf.ogg",
    "landing_asset_id": "huf-landung.ogg"
  }
}
```

Micro Rally: `config.vehicles[i].sound_profile` ist fahrzeugspezifisch, `config.music_asset_id` pro Strecke optional. Der Motor benötigt ein möglichst kurz nahtlos wiederholbares, gleichmäßiges Sample, keinen schon aufgenommenen Hoch-/Runterdrehvorgang. Hufe brauchen einen kurzen einzelnen Huftritt ohne eingebauten Galopprhythmus. Bremsen, Landen und Aufprall sind kurze Einzelgeräusche ohne Musik. Eine optionale musikalische Untermalung kommt als eigenes Asset auf den vorhandenen MusicService, mit dessen Musikschalter und Ducking; Weltmusik wird überblendet, niemals als zweiter dauerhafter Track darübergelegt.

Die feste Simulationszeit gibt den Klangrhythmus vor. Motordrehzahl folgt tatsächlichem Tempo, Pedal, Last und Boost mit geglätteter Änderung; bei Gaswegnahme sinken Pitch und Lautstärke. Bodenkontakt und Geschwindigkeit steuern die Hufschlag-Frequenz; in der Luft und im Stand keine Schritte. Bremse wird nur beim Einsetzen einer schnellen Bremsung bzw. eines Drifts ausgelöst, Landung bei echtem Bodenkontakt nach Sprung, Crash bei Kollision/Ende. Kurzsamples werden vor geladen, verspätete Einzelgeräusche verworfen. Pause, versteckter Tab, Ton aus, AudioContext-Unterbrechung, Routenwechsel und Komponentenabbau beenden die aktiven Stimmen und annullieren noch ladende Requests. Nach Ende stoppt der Motor unmittelbar; ein letzter Aufprall darf ausklingen. Grundlegende Spielgeräusche wie Sammeln und Ziele bleiben erhalten. Sound beeinflusst weder Physik noch Speicherstand, Ergebnis oder Belohnung.
