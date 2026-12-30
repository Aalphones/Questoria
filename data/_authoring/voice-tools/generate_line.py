"""Eine Sprachzeile mit den vorhandenen Generatoren als MP3 speichern.

Orpheus-Aufnahmen werden wortgenau geprüft (check_speech.py) und bei Abweichung neu erzeugt. Bleibt jeder
Versuch fehlerhaft, entsteht keine Datei und das Skript endet mit Code 3.
"""

import argparse
import sys
from pathlib import Path

from voice_lines import CastingEntry, convert_to_mp3, trim_silence, write_wav

ORPHEUS_ATTEMPTS = 4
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


def save(samples, rate: int, target: Path) -> None:
    wav = target.with_suffix(".wav")
    write_wav(wav, trim_silence(samples, rate), rate)
    convert_to_mp3(wav)


def speak_orpheus(casting: CastingEntry, text: str, target: Path) -> None:
    from check_speech import SpeechCheck
    from generate_orpheus import DEFAULT_MODEL_ID, OrpheusEngine

    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    check = SpeechCheck()
    engine = OrpheusEngine(model_id=DEFAULT_MODEL_ID, device="cuda", load_4bit=False)
    problems: list[str] = []
    for attempt in range(1, ORPHEUS_ATTEMPTS + 1):
        settings = argparse.Namespace(max_new_tokens=2000, temperature=0.6, top_p=0.95, repetition_penalty=1.1,
                                      extra_seconds=2 * (attempt - 1))
        save(*engine.synthesize(text, casting, settings), target)
        problems = check.problems(target, text)
        if not problems:
            print(f"[{attempt}/{ORPHEUS_ATTEMPTS}] geprüft, passt", flush=True)
            return
        print(f"[{attempt}/{ORPHEUS_ATTEMPTS}] verworfen: {'; '.join(problems)}", flush=True)
        target.unlink()

    print("abgewiesen: " + "; ".join(problems), file=sys.stderr)
    sys.exit(REJECTED)


if __name__ == "__main__":
    main()
