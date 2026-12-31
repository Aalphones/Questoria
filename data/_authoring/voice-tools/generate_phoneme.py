"""One curated German sound candidate. Signal QA only; a human must hear it before voice use."""
from __future__ import annotations

import argparse
import sys
import wave
from pathlib import Path

import numpy as np

PROMPTS = {"m": "Mmmmmm", "a-long": "Aaaaaaa", "o-long": "Ooooooo", "sch": "Schhhhh",
           "n": "Nnnnnn", "l": "Llllll", "f": "Ffffff", "s": "Ssssss"}
RATE = 24000


def checked_pcm(samples: np.ndarray, rate: int) -> np.ndarray:
    x = np.asarray(samples, dtype=np.float32).reshape(-1)
    if rate != RATE or not len(x) or not np.isfinite(x).all() or len(x) > RATE * 8:
        raise ValueError("invalid signal")
    # Trim only outer silence. Never stretch, crossfade, duplicate or join raw sound.
    block = 240
    rms = np.array([np.sqrt(np.mean(x[i:i+block] ** 2)) for i in range(0, len(x), block)])
    active = np.flatnonzero(rms >= max(.006, float(np.max(rms)) * .13))
    if not len(active):
        raise ValueError("silent")
    start = max(0, int(active[0]) * block - 480)
    end = min(len(x), (int(active[-1]) + 1) * block + 480)
    x = x[start:end]
    if len(x) < RATE * .7 or len(x) > RATE * 4 or np.max(np.abs(x)) < 1000 / 32768 or np.mean(np.abs(x) >= 32600 / 32768) > .001:
        raise ValueError("too short, long, weak or clipped")
    total_rms = float(np.sqrt(np.mean(x*x)))
    windows = np.array([np.sqrt(np.mean(x[i:i+1200]**2)) for i in range(0, len(x)-1199, 1200)])[1:-1]
    quiet = windows < max(.006, total_rms*.2)
    if total_rms < .012 or not len(windows) or np.mean(quiet) > .12 or np.any(quiet[1:] & quiet[:-1]) or np.percentile(windows,10,method="lower") < np.percentile(windows,90,method="lower")*.25:
        raise ValueError("weak or interrupted sound")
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
    from local_tts import QwenVoice
    try:
        voice = QwenVoice('qwen_serena')
    except Exception:
        sys.exit(4)
    try:
        pcm = checked_pcm(*voice.synthesize_phoneme(args.text, args.phoneme))
        with wave.open(str(args.out), 'wb') as out:
            out.setnchannels(1);out.setsampwidth(2);out.setframerate(RATE);out.writeframes(pcm.tobytes())
    except ValueError as exc:
        print(str(exc), file=sys.stderr);sys.exit(3)


if __name__ == '__main__':
    main()
