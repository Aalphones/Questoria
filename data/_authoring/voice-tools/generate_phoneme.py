"""One curated German sound candidate. Signal QA only; a human must hear it before voice use."""
from __future__ import annotations

import argparse
import sys
import subprocess
import wave
from pathlib import Path

# Keep startup diagnostics available even if a local Python dependency is broken.
try:
    import numpy as np
except Exception:
    np = None

PROMPTS = {"m": "Mmmmmm", "a-long": "Aaaaaaa", "o-long": "Ooooooo", "sch": "Schhhhh",
           "n": "Nnnnnn", "l": "Llllll", "f": "Ffffff", "s": "Ssssss"}
RATE = 24000
DIAG_PREFIX = "QUESTORIA_PHONEME_DIAG_V1:"


class SignalError(ValueError):
    """Fixed safe code, never a package error message or local path."""


def diagnostic(code: str, exit_code: int) -> None:
    print(DIAG_PREFIX + code, file=sys.stderr, flush=True)
    sys.exit(exit_code)


def runtime_reason(exc: Exception, stage: str) -> str:
    # A SoX warning is not evidence that SoX caused the failure. Classify it only
    # if the failed executable itself is identified by the OS/subprocess error.
    if isinstance(exc, FileNotFoundError) and exc.filename and Path(exc.filename).name.lower() in ("sox", "sox.exe"):
        return "runtime_sox_missing"
    if isinstance(exc, subprocess.CalledProcessError) and isinstance(exc.cmd, (list, tuple)) and exc.cmd and Path(str(exc.cmd[0])).name.lower() in ("sox", "sox.exe"):
        return "runtime_sox_failed"
    if isinstance(exc, (ModuleNotFoundError, ImportError)):
        name = (getattr(exc, "name", None) or "").split(".")[0]
        if name in ("numpy", "qwen_tts", "torch", "soundfile", "huggingface_hub"):
            return "runtime_dependency_" + name
        return "runtime_dependency_import"
    if type(exc).__name__ == "OutOfMemoryError":
        return "runtime_cuda_oom"
    return {"model": "runtime_model_unavailable", "synthesis": "runtime_synthesis_failed", "signal": "runtime_signal_failed", "write": "runtime_write_failed"}[stage]


def checked_pcm(samples: np.ndarray, rate: int) -> np.ndarray:
    x = np.asarray(samples, dtype=np.float32).reshape(-1)
    if rate != RATE:
        raise SignalError("qa_sample_rate")
    if not len(x):
        raise SignalError("qa_empty")
    if not np.isfinite(x).all():
        raise SignalError("qa_nonfinite")
    if len(x) > RATE * 8:
        raise SignalError("qa_raw_duration")
    # Trim only outer silence. Never stretch, crossfade, duplicate or join raw sound.
    block = 240
    rms = np.array([np.sqrt(np.mean(x[i:i+block] ** 2)) for i in range(0, len(x), block)])
    active = np.flatnonzero(rms >= max(.006, float(np.max(rms)) * .13))
    if not len(active):
        raise SignalError("qa_silent")
    start = max(0, int(active[0]) * block - 480)
    end = min(len(x), (int(active[-1]) + 1) * block + 480)
    x = x[start:end]
    if len(x) < RATE * .7:
        raise SignalError("qa_too_short")
    if len(x) > RATE * 4:
        raise SignalError("qa_too_long")
    if np.max(np.abs(x)) < 1000 / 32768:
        raise SignalError("qa_weak_peak")
    if np.mean(np.abs(x) >= 32600 / 32768) > .001:
        raise SignalError("qa_clipping")
    total_rms = float(np.sqrt(np.mean(x*x)))
    windows = np.array([np.sqrt(np.mean(x[i:i+1200]**2)) for i in range(0, len(x)-1199, 1200)])[1:-1]
    quiet = windows < max(.006, total_rms*.2)
    if total_rms < .012:
        raise SignalError("qa_weak_rms")
    if not len(windows) or np.mean(quiet) > .12 or np.any(quiet[1:] & quiet[:-1]):
        raise SignalError("qa_interrupted")
    if np.percentile(windows,10,method="lower") < np.percentile(windows,90,method="lower")*.25:
        raise SignalError("qa_unsteady")
    # Direct conversion, not gain normalisation. Reject clipping instead of hiding it.
    return np.rint(np.clip(x, -.999969, .999969) * 32768).astype('<i2')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--phoneme', choices=tuple(PROMPTS), required=True)
    parser.add_argument('--text', required=True)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    if args.text != PROMPTS[args.phoneme] or args.out.suffix != '.wav':
        parser.error('Only curated phonetic forms and WAV previews are accepted')
    if np is None:
        diagnostic("runtime_dependency_numpy", 4)
    try:
        from local_tts import QwenVoice
        voice = QwenVoice('qwen_serena')
    except Exception as exc:
        diagnostic(runtime_reason(exc, "model"), 4)
    try:
        samples, rate = voice.synthesize_phoneme(args.text, args.phoneme)
    except Exception as exc:
        diagnostic(runtime_reason(exc, "synthesis"), 4)
    try:
        pcm = checked_pcm(samples, rate)
    except SignalError as exc:
        diagnostic(str(exc), 3)
    except Exception as exc:
        diagnostic(runtime_reason(exc, "signal"), 4)
    try:
        with wave.open(str(args.out), 'wb') as out:
            out.setnchannels(1);out.setsampwidth(2);out.setframerate(RATE);out.writeframes(pcm.tobytes())
    except Exception as exc:
        diagnostic(runtime_reason(exc, "write"), 4)


if __name__ == '__main__':
    main()
