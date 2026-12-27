# /// script
# dependencies = ["faster-whisper", "numpy"]
# ///
"""Prueft Sprachaufnahmen per Spracherkennung gegen ihren Solltext.

Aufruf:
    uv run verify_lines.py <aufnahme> "<Solltext>" [<aufnahme> "<Solltext>" ...]
    uv run verify_lines.py --list zeilen.json    ([{"file": "...", "text": "..."}], Pfade relativ zur Liste)

Exit 1, sobald eine Aufnahme unter der Schwelle liegt. Ersetzt das Anhoeren nicht:
Betonung, Stimme und Aussprache von Eigennamen hoert die Erkennung nicht.
"""

import argparse
import json
import re
import subprocess
import sys
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel

SAMPLE_RATE = 16000
MINIMUM_SCORE = 0.9


def read_arguments() -> list[tuple[Path, str]]:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("pairs", nargs="*", help="abwechselnd Aufnahme und Solltext")
    parser.add_argument("--list", type=Path, help="JSON-Liste mit file und text")
    arguments = parser.parse_args()
    if len(arguments.pairs) % 2 != 0:
        parser.error("Zu jeder Aufnahme gehoert ein Solltext.")
    lines = [(Path(file), text) for file, text in zip(arguments.pairs[::2], arguments.pairs[1::2])]
    if arguments.list:
        entries = json.loads(arguments.list.read_text(encoding="utf-8"))
        lines += [(arguments.list.parent / entry["file"], entry["text"]) for entry in entries]
    if not lines:
        parser.error("Keine Aufnahme angegeben.")
    return lines


def normalize(text: str) -> str:
    return " ".join(re.sub(r"[^a-zäöüß0-9 ]", "", text.lower()).split())


def transcribe(model: WhisperModel, path: Path) -> str:
    command = ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(SAMPLE_RATE), "-"]
    pcm = subprocess.run(command, check=True, capture_output=True).stdout
    segments, _ = model.transcribe(np.frombuffer(pcm, np.float32), language="de", beam_size=5)
    return " ".join(segment.text.strip() for segment in segments)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    lines = read_arguments()
    model = WhisperModel("small", device="cpu", compute_type="int8")
    failed = 0
    for number, (path, expected) in enumerate(lines, 1):
        heard = transcribe(model, path)
        score = SequenceMatcher(None, normalize(expected), normalize(heard)).ratio()
        note = ""
        if score < MINIMUM_SCORE:
            failed += 1
            note = f"  <- gehoert: {heard}"
        print(f"[{number}/{len(lines)}] {path.name} {score:.2f}{note}", flush=True)
    print(f"{len(lines) - failed} von {len(lines)} Aufnahmen passen zum Solltext.")
    if failed:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
