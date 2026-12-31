"""Read-only, offline checks for the exact local speech routes. No inference."""
import importlib.util
import json
import sys
from pathlib import Path


def available(module):
    return importlib.util.find_spec(module) is not None


def snapshot(model, *patterns):
    # Nur die benötigten Dateien verlangen: ein fehlendes README macht ein Modell sonst "unvollständig".
    from huggingface_hub import snapshot_download
    return Path(snapshot_download(model, local_files_only=True, allow_patterns=list(patterns)))


def complete_weights(path):
    if not (path / "config.json").is_file():
        return False
    for index in path.glob("*.index.json"):
        files = set(json.loads(index.read_text(encoding="utf-8")).get("weight_map", {}).values())
        if files and all((path / name).is_file() and (path / name).stat().st_size > 0 for name in files):
            return True
    return any(f.is_file() and f.stat().st_size > 0 for pat in ("*.safetensors", "pytorch_model.bin") for f in path.glob(pat))


def main():
    route = sys.argv[1]
    result = []
    try:
        if route in ("qwen3", "piper"):
            from local_tts import asr_ready, piper_ready, qwen_ready, PIPER_VOICES
            common = ("numpy", "soundfile", "huggingface_hub", "faster_whisper")
            if all(available(name) for name in common) and asr_ready():
                if route == "qwen3" and all(available(name) for name in ("qwen_tts", "torch")) and qwen_ready():
                    result = ["qwen_serena"]
                elif route == "piper" and all(available(name) for name in ("piper_tts", "onnxruntime")):
                    result = [voice for voice in PIPER_VOICES if piper_ready(voice)]
        elif route == "kokoro":
            if all(available(name) for name in ("kokoro", "torch", "numpy", "soundfile", "huggingface_hub")):
                model = snapshot("hexgrad/Kokoro-82M", "config.json", "kokoro-v1_0.pth")
                if (model / "config.json").is_file() and (model / "kokoro-v1_0.pth").is_file():
                    result = [p.stem for p in (model / "voices").glob("*.pt") if p.is_file() and p.stat().st_size > 0]
        elif route == "http":
            # Never synthesize a probe. Martin needs both local Python client deps and an explicit voice listing.
            if all(available(name) for name in ("numpy", "soundfile")):
                import urllib.request
                with urllib.request.urlopen("http://127.0.0.1:8880/v1/audio/voices", timeout=3) as response:
                    data = json.load(response)
                voices = data.get("voices", []) if isinstance(data, dict) else data
                if isinstance(voices, list) and any(v == "martin" or isinstance(v, dict) and v.get("id") == "martin" for v in voices):
                    result = ["martin"]
    except Exception:
        pass
    print(json.dumps(result))


if __name__ == "__main__":
    main()
