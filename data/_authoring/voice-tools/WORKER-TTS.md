# Worker-Sprachmotoren ab 1.1.4

Orpheus ist im aktuellen Worker nicht mehr aktiv. Bestehende fertige Audios
bleiben unverändert. Eingereichte alte Orpheus-Namen werden bei der nächsten
Übernahme auf die neue Stimme abgebildet (männlich Thorsten, weiblich Serena).
Das ist ein Stimmenwechsel, keine Stimmidentität. Bereits fertige Dateien
werden niemals automatisch ausgetauscht. Kokoro bleibt als Alternative.

## Einmalige, ausdrücklich ausgelöste Installation (Windows / PowerShell)

Im Ordner `data/_authoring/voice-tools`:

```powershell
uv venv .venv-qwen3 --python 3.12
uv pip install --python .venv-qwen3\Scripts\python.exe torch torchaudio --index-url https://download.pytorch.org/whl/cu128
uv pip install --python .venv-qwen3\Scripts\python.exe -r requirements-qwen3.txt
uv venv .venv-piper --python 3.12
uv pip install --python .venv-piper\Scripts\python.exe -r requirements-piper.txt
```

Der folgende Download ist ausschließlich ein manueller Einrichtungsschritt.
Der Worker lädt Modelle nicht automatisch. Die beiden Python-Umgebungen
teilen standardmäßig den HuggingFace-Cache.

```powershell
.venv-qwen3\Scripts\python.exe -c "from huggingface_hub import snapshot_download; snapshot_download('Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice'); snapshot_download('Systran/faster-whisper-small')"
# Optional für eine zweite Prüfung bei ASR-Widerspruch:
.venv-qwen3\Scripts\python.exe -c "from huggingface_hub import snapshot_download; snapshot_download('Systran/faster-whisper-medium')"
New-Item -ItemType Directory -Force piper-models
$thorsten = "https://huggingface.co/Thorsten-Voice/Piper-Thorsten-CC0/resolve/main/onnx/de_DE-thorsten_cc0-medium.onnx"
$kerstin = "https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/kerstin/medium/de_DE-kerstin-medium.onnx"
Invoke-WebRequest $thorsten -OutFile "piper-models/de_DE-thorsten_cc0-medium.onnx"
Invoke-WebRequest "$thorsten.json" -OutFile "piper-models/de_DE-thorsten_cc0-medium.onnx.json"
Invoke-WebRequest $kerstin -OutFile "piper-models/de_DE-kerstin-medium.onnx"
Invoke-WebRequest "$kerstin.json" -OutFile "piper-models/de_DE-kerstin-medium.onnx.json"
```

Piper läuft auf CPU; Qwen standardmäßig auf CUDA (BF16 wenn unterstützt,
sonst FP16, SDPA ohne FlashAttention-Zwang). Der RTX-3060-Treiber muss zur
installierten CUDA-Torch-Version passen. Alternativ ausdrücklich
`QUESTORIA_QWEN_DEVICE=cpu`, FP32, langsamer.
Der Modellordner kann über `QUESTORIA_QWEN_MODEL` auf eine vollständige lokale
Qwen-Snapshot-Kopie und `QUESTORIA_PIPER_MODELS` auf eigene Modellordner zeigen.
Für vorhandene lokale ASR-Dateien können QUESTORIA_WHISPER_SMALL und QUESTORIA_WHISPER_MEDIUM auf die Modellordner zeigen.
FFmpeg muss im PATH sein. Für den bestehenden Martin-HTTP-Client müssen
numpy/soundfile in `.venv-kokoro` installiert sein.

## Prüfen ohne automatische Downloads und ohne laufende Queue

```powershell
$env:HF_HUB_OFFLINE='1'
$env:TRANSFORMERS_OFFLINE='1'
.venv-qwen3\Scripts\python.exe check_local.py qwen3
.venv-piper\Scripts\python.exe check_local.py piper
.venv-qwen3\Scripts\python.exe generate_line.py --engine qwen3 --voice qwen_serena --text "Hallo, schön dass du da bist!" --out probe\serena.mp3
.venv-piper\Scripts\python.exe generate_line.py --engine piper --voice piper_thorsten --text "Ra – pun – zel" --out probe\thorsten.mp3
```

Worker-Einstieg `node tools/worker/speech-check.mjs` im Repository meldet
nur nachgewiesene lokale Modelle/Voices. Kein Probe-Render dort.
Korrekte Testdatei anhören, erst dann größere Produktionsaufträge einreichen.
Generierte Silben werden einzeln mit 380 ms Pause zusammengesetzt; die
Solltextprüfung bleibt aktiv. Fehlende Modelle führen zu Exit 4, bleibende
ASR-Abweichungen zu Exit 3 ohne neue Zieldatei. Qwen/Piper laufen lokal;
kein Cloud-Synthesedienst. Direkte manuelle IPA-Ansteuerung ist Piper-spezifisch (optional --ipa "ʁaː | pʊn | tsɛl" --text "Ra – pun – zel") und wird nicht automatisch aus geschriebenen Silben erraten. Isolierte Laute, die ASR nicht sicher bestätigt, werden nicht ohne Prüfung freigegeben.

Quellen: [Qwen3-TTS](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice)
(Apache 2.0), [Piper API](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/API_PYTHON.md),
[Thorsten CC0 medium](https://huggingface.co/Thorsten-Voice/Piper-Thorsten-CC0)
und [Kerstin medium](https://huggingface.co/rhasspy/piper-voices/blob/main/de/de_DE/kerstin/medium/MODEL_CARD)
(CC0-Stimmdaten/Modelle; Piper-Laufzeit GPL, separat installiert).
Serena ist keine deutsche Muttersprachlerin laut Modellkarte; deutsche
Sprachqualität muss lokal hörend bestätigt werden. Die Texte werden mit
`language="German"` erzeugt; keine Stimmklonung.
