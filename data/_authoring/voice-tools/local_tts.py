"""Offline-only local Qwen3 CustomVoice and Piper adapters for the job worker."""
from __future__ import annotations

import json
import os
import subprocess
from pathlib import Path

import numpy as np

QWEN_MODEL = "Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice"
PIPER_VOICES = {"piper_thorsten": "de_DE-thorsten_cc0-medium", "piper_kerstin": "de_DE-kerstin-medium"}
TOOLS = Path(__file__).resolve().parent
TEMPO = 0.9  # Sprechtempo; unter 1.0 langsamer, Tonhöhe bleibt


def local_snapshot(repo: str) -> Path:
    from huggingface_hub import snapshot_download
    return Path(snapshot_download(repo, local_files_only=True))


def nonempty(path: Path) -> bool:
    return path.is_file() and path.stat().st_size > 0


def weights_ok(path: Path) -> bool:
    if not nonempty(path / "config.json"):
        return False
    for index in path.glob("*.index.json"):
        files = set(json.loads(index.read_text(encoding="utf-8")).get("weight_map", {}).values())
        if files and all(nonempty(path / name) for name in files):
            return True
    return any(nonempty(p) for p in path.glob("*.safetensors"))


def qwen_path() -> Path:
    configured = os.environ.get("QUESTORIA_QWEN_MODEL")
    return Path(configured).expanduser() if configured else local_snapshot(QWEN_MODEL)


def qwen_ready() -> bool:
    import torch

    device = os.environ.get("QUESTORIA_QWEN_DEVICE", "cuda")
    if device not in ("cpu", "cuda") or device == "cuda" and not torch.cuda.is_available():
        return False
    path = qwen_path()
    return (weights_ok(path) and weights_ok(path / "speech_tokenizer")
            and (nonempty(path / "tokenizer.json") or (nonempty(path / "vocab.json") and nonempty(path / "merges.txt") and nonempty(path / "tokenizer_config.json")))
            and nonempty(path / "speech_tokenizer" / "preprocessor_config.json"))


def piper_path(voice: str) -> Path:
    folder = Path(os.environ.get("QUESTORIA_PIPER_MODELS", TOOLS / "piper-models")).expanduser()
    return folder / (PIPER_VOICES[voice] + ".onnx")


def piper_ready(voice: str) -> bool:
    path = piper_path(voice)
    return nonempty(path) and nonempty(Path(str(path) + ".json"))


def asr_path(size: str) -> Path:
    configured = os.environ.get("QUESTORIA_WHISPER_" + size.upper())
    return Path(configured).expanduser() if configured else local_snapshot("Systran/faster-whisper-" + size)


def asr_ready() -> bool:
    try:
        path = asr_path("small")
        return all(nonempty(path / name) for name in ("config.json", "model.bin", "tokenizer.json"))
    except Exception:
        return False


def slow_down(samples: np.ndarray, rate: int) -> np.ndarray:
    """Qwen3 hat keinen Tempo-Regler und Thorsten folgt ihm kaum, deshalb streckt FFmpeg die Aufnahme."""
    raw = ["-f", "f32le", "-ar", str(rate), "-ac", "1"]
    done = subprocess.run(["ffmpeg", "-v", "error", *raw, "-i", "pipe:0", "-filter:a", f"atempo={TEMPO}", *raw, "pipe:1"],
                          input=samples.astype("<f4").tobytes(), capture_output=True, check=True)
    return np.frombuffer(done.stdout, dtype="<f4").astype(np.float32)


class QwenVoice:
    def __init__(self, voice: str):
        if voice != "qwen_serena" or not qwen_ready():
            raise ValueError("qwen unavailable")
        import torch
        from qwen_tts import Qwen3TTSModel

        device = os.environ.get("QUESTORIA_QWEN_DEVICE", "cuda")
        dtype = torch.float32 if device == "cpu" else (torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16)
        if device == "cpu":
            torch.set_num_threads(min(4, os.cpu_count() or 1))
            if os.environ.get("QUESTORIA_QWEN_CPU_BF16") == "1":
                dtype = torch.bfloat16
        self.model = Qwen3TTSModel.from_pretrained(
            str(qwen_path()), device_map="cpu" if device == "cpu" else "cuda:0",
            dtype=dtype, attn_implementation="sdpa", local_files_only=True)

    def synthesize(self, text: str, attempt: int) -> tuple[np.ndarray, int]:
        wavs, rate = self.model.generate_custom_voice(text=text, language="German", speaker="Serena",
            max_new_tokens=min(2048, max(180, 8 * len(text))), do_sample=attempt > 0, temperature=0.55)
        return slow_down(np.asarray(wavs[0], dtype=np.float32).reshape(-1), int(rate)), int(rate)


    def synthesize_phoneme(self, text: str, phoneme: str) -> tuple[np.ndarray, int]:
        # Upstream Qwen3-TTS explicitly ignores instruct on the installed 0.6B CustomVoice.
        # Only pass it on a locally configured 1.7B model whose actual API accepts it.
        from inspect import signature
        from generate_phoneme import PROMPTS
        if PROMPTS.get(phoneme) != text:
            raise ValueError("non-curated phoneme text")
        generate = self.model.generate_custom_voice
        kwargs = {}
        size = getattr(getattr(self.model, 'model', None), 'tts_model_size', None)
        if size == '1b7' and 'instruct' in signature(generate).parameters:
            kwargs['instruct'] = 'Nur den einen deutschen Laut gleichmäßig und durchgehend halten, ohne Buchstabennamen, Silbenpausen, Zusatzwörter oder Wiederholung.'
        wavs, rate = generate(text=text, language='German', speaker='Serena', max_new_tokens=180,
                               do_sample=False, **kwargs)
        return np.asarray(wavs[0], dtype=np.float32).reshape(-1), int(rate)


class PiperVoice:
    def __init__(self, voice: str):
        if voice not in PIPER_VOICES or not piper_ready(voice):
            raise ValueError("piper unavailable")
        from piper_tts import PiperVoice as Voice
        self.model = Voice.load(str(piper_path(voice)), use_cuda=False)

    def synthesize(self, text: str, attempt: int) -> tuple[np.ndarray, int]:
        from piper_tts import SynthesisConfig
        config = SynthesisConfig(length_scale=1.0 if attempt == 0 else 1.08,
                                 noise_scale=0.5, noise_w_scale=0.333)
        chunks = list(self.model.synthesize(text, syn_config=config))
        if not chunks:
            raise ValueError("empty synthesis")
        rate = chunks[0].sample_rate
        pause = np.zeros(round(rate * .20), dtype=np.float32)
        parts = [part for chunk in chunks for part in (chunk.audio_float_array, pause)]
        return slow_down(np.concatenate(parts[:-1]), int(rate)), int(rate)


def make_voice(engine: str, voice: str):
    return {"qwen3": QwenVoice, "piper": PiperVoice}[engine](voice)
