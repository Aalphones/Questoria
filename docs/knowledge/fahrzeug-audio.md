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

## Wiederverwendbare Klangbibliothek (30.12.2026)

Vor neuen Medienaufträgen zuerst vorhandene Welt- und Bibliotheksmedien suchen,
danach tatsächliche freie Quellen (für SFX vorzugsweise CC0-1.0; keine
NonCommercial-Lizenz). Nur fehlende oder unpassende Klänge erzeugen. Das
Lizenzergebnis und die Herkunft pro Datei im Asset-Metadatensatz hinterlegen.
Einzelimpuls für Hufe, kurzer stabiler Motorloop statt fertig vertonter Fahrt.
Schnitt, Ausblendung, Kanal-/Pegel-Normalisierung und Loopnaht können
unabhängig vom GPU-Worker bearbeitet werden. Tonhöhe, Takt, Lautstärke
bestimmt erst die Simulation.

Diese sechs SFX wurden aus nachweislich CC0-freigegebenen Aufnahmen
aufbereitet und bereits über die Questoria-Autorenebene in beiden privaten
Weltarchiven angelegt. SFX-Assets nicht in Git einbetten oder extern veröffentlichen.

| Klang | Quelle/Urheber | Heimatabenteuer ID | Mechanik-Labor ID |
|---|---|---|---|
| Einzelner Hufschlag | [Horse Trotting, Joseph SARDIN](https://bigsoundbank.com/horse-trotting-s0610.html) | deca20261230a0d10000000000000001.wav | deca20261230a0d11000000000000001.wav |
| Traktormotor | [Small Tractor, Joseph SARDIN](https://bigsoundbank.com/small-tractor-s0499.html) | deca20261230a0d10000000000000002.wav | deca20261230a0d11000000000000002.wav |
| Kleiner Elektro-/RC-Motor | [Electric circuit, 1 car, Joseph SARDIN](https://bigsoundbank.com/electric-circuit-1-car-s1608.html) | deca20261230a0d10000000000000003.wav | deca20261230a0d11000000000000003.wav |
| Bremse/Reifengeräusch | [Screeching Tires #1, Dorian CLAIR](https://bigsoundbank.com/screeching-tires-1-s2368.html) | deca20261230a0d10000000000000004.wav | deca20261230a0d11000000000000004.wav |
| Landung | [Plastic tube, cecilegatina](https://bigsoundbank.com/plastic-tube-s0628.html) | deca20261230a0d10000000000000005.wav | deca20261230a0d11000000000000005.wav |
| Aufprall | [Tin can #4, DenisChardonnet](https://bigsoundbank.com/tin-can-4-s0249.html) | deca20261230a0d10000000000000006.wav | deca20261230a0d11000000000000006.wav |

Alle Dateien 44,1 kHz Mono PCM, technisch begrenzter Pegel, Motor-Loop-Endpunkte
angepasst, keine generierte Musik. Hörqualität noch nicht vom Betreiber
abgenommen; beim Rollout zunächst private Testwelten konfigurieren.
Hintergrundmusik bleibt separat und optional über `music_asset_id`; vorhandene
freigegebene passende Musik bevorzugen, andernfalls nach der Hörabnahme
eines eigenen Originaltracks durch den Betreiber einbinden.
