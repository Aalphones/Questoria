"""Eine Sprachzeile mit den vorhandenen Generatoren als MP3 speichern."""

import argparse
from pathlib import Path

from voice_lines import CastingEntry, convert_to_mp3, trim_silence, write_wav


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
        from generate_orpheus import DEFAULT_MODEL_ID, OrpheusEngine

        engine = OrpheusEngine(model_id=DEFAULT_MODEL_ID, device="cuda", load_4bit=False)
        settings = argparse.Namespace(max_new_tokens=2000, temperature=0.6, top_p=0.95, repetition_penalty=1.1)
        samples, rate = engine.synthesize(args.text, casting, settings)
    else:
        from generate_kokoro import HttpBackend, TorchBackend

        backend = HttpBackend("http://localhost:8880", "kokoro") if args.voice == "martin" else TorchBackend()
        samples, rate = backend.synthesize(args.text, casting)
    wav = args.out.with_suffix(".wav")
    write_wav(wav, trim_silence(samples, rate), rate)
    convert_to_mp3(wav)


if __name__ == "__main__":
    main()
