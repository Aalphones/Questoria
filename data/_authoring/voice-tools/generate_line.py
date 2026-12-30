"""Eine Sprachzeile mit den vorhandenen Generatoren als MP3 speichern.

Orpheus-Aufnahmen werden geprüft (check_speech.py) und bei Abweichung neu erzeugt. Bleibt jeder Versuch
fehlerhaft, entsteht keine neue Datei und das Skript endet mit Code 3.
"""

import argparse
import re
import sys
from collections.abc import Callable
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

from voice_lines import CastingEntry, convert_to_mp3, trim_silence, write_wav

ORPHEUS_ATTEMPTS = 4
SENTENCE_ATTEMPTS = 2
SENTENCE_PAUSE_SECONDS = 0.25
SYLLABLE_PAUSE_SECONDS = 0.35
REJECTED = 3


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--engine", choices=("orpheus", "kokoro"), required=True)
    parser.add_argument("--voice", required=True)
    parser.add_argument("--text", required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if args.out.suffix != ".mp3":
        parser.error("--out braucht eine MP3-Zieldatei")

    casting = CastingEntry(engine=args.engine, voice=args.voice, speed=1.0, language=args.voice[0])
    if args.engine == "orpheus":
        speak_orpheus(casting, args.text, args.out)
        return

    from generate_kokoro import HttpBackend, TorchBackend

    backend = HttpBackend("http://localhost:8880", "kokoro") if args.voice == "martin" else TorchBackend()
    save(*backend.synthesize(args.text, casting), args.out)


def save(samples: np.ndarray, rate: int, target: Path) -> np.ndarray:
    wav = target.with_suffix(".wav")
    trimmed = trim_silence(samples, rate)
    write_wav(wav, trimmed, rate)
    convert_to_mp3(wav)
    return trimmed


def save_parts(parts: list[np.ndarray], rate: int, pause_seconds: float, target: Path) -> None:
    pause = np.zeros(round(rate * pause_seconds), dtype=np.float32)
    separated = [part for samples in parts for part in (trim_silence(samples, rate), pause)]
    save(np.concatenate(separated[:-1]), rate, target)


def speak_orpheus(casting: CastingEntry, text: str, target: Path) -> None:
    from check_speech import SpeechCheck
    from generate_orpheus import DEFAULT_MODEL_ID, OrpheusEngine

    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    check = SpeechCheck()
    engine = OrpheusEngine(model_id=DEFAULT_MODEL_ID, device="cuda", load_4bit=False)

    def synthesize(line: str, attempt: int) -> tuple[np.ndarray, int]:
        settings = argparse.Namespace(max_new_tokens=2000, temperature=0.6, top_p=0.95, repetition_penalty=1.1,
                                      extra_seconds=2 * attempt)
        return engine.synthesize(line, casting, settings)

    def render(line: str, attempt: int, candidate: Path) -> tuple[np.ndarray, int, list[str]]:
        samples, rate = synthesize(line, attempt)
        samples = save(samples, rate, candidate)
        problems, cut = check.inspect(candidate, line)
        if cut is not None:
            samples = save(samples[:round(cut * rate)], rate, candidate)
            problems = check.problems(candidate, line)
        if problems:
            print("verworfen: " + "; ".join(problems), flush=True)
        return samples, rate, problems

    sentences = re.split(r"(?<=[.!?])\s+(?=[A-ZÄÖÜ])", text.strip())
    syllables = re.split(r"\s+[–—-]\s+", text.strip().rstrip(".!?"))
    syllable_line = len(syllables) > 1 and all(re.fullmatch(r"[^\W\d_]{1,4}", part) for part in syllables)
    target.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=target.parent) as temp:
        candidate = Path(temp) / "candidate.mp3"
        if syllable_line:
            for _ in range(ORPHEUS_ATTEMPTS):
                parts = []
                for syllable in syllables:
                    samples, rate = synthesize(syllable, 0)
                    parts.append(samples)
                save_parts(parts, rate, SYLLABLE_PAUSE_SECONDS, candidate)
                problems = check.problems(candidate, text)
                if not problems:
                    break
                print("Silben verworfen: " + "; ".join(problems), flush=True)
        else:
            problems = render_sentences(text, sentences, candidate, render, check.problems)

        if not problems:
            candidate.replace(target)
            print("geprüft, passt", flush=True)
            return

    print("abgewiesen: " + "; ".join(problems), file=sys.stderr)
    sys.exit(REJECTED)


def render_sentences(
    text: str,
    sentences: list[str],
    candidate: Path,
    render: Callable[[str, int, Path], tuple[np.ndarray, int, list[str]]],
    problems_for: Callable[[Path, str], list[str]],
) -> list[str]:
    _, _, problems = render(text, 0, candidate)
    if not problems:
        return problems

    if len(sentences) == 1:
        for attempt in range(1, ORPHEUS_ATTEMPTS):
            _, _, problems = render(text, attempt, candidate)
            if not problems:
                break
        return problems

    print("Erneuter Versuch in einzelnen Sätzen", flush=True)
    parts = []
    for sentence in sentences:
        for attempt in range(SENTENCE_ATTEMPTS):
            samples, rate, problems = render(sentence, attempt, candidate)
            if not problems:
                parts.append(samples)
                break
        if problems:
            break
    else:
        save_parts(parts, rate, SENTENCE_PAUSE_SECONDS, candidate)
        problems = problems_for(candidate, text)

    if problems:
        _, _, problems = render(text, ORPHEUS_ATTEMPTS - 1, candidate)
    return problems


if __name__ == "__main__":
    main()
