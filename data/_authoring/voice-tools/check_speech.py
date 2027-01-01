"""Eine fertige Sprachaufnahme wortgenau gegen ihren Solltext prüfen (offline, auf der CPU).

Aufruf:
    python check_speech.py <aufnahme> "<Solltext>" [<aufnahme> "<Solltext>" ...]

Abgewiesen wird jedes fehlende, falsche oder zusätzliche Wort und hörbarer Ton nach dem letzten Wort.
Betonung, Stimme und Aussprache von Eigennamen prüft das nicht.
"""

from __future__ import annotations

import re
import subprocess
import sys
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np

WHISPER_MODEL = "small"
RATE = 16_000
TAIL_GRACE_SECONDS = 0.6
TAIL_LIMIT_SECONDS = 0.5
SOUND_THRESHOLD_DB = -40
CUT_PAUSE_SECONDS = 0.1
NUMBERS = {word: str(value) for value, word in enumerate(
    "null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn zwanzig".split())}
# Gleich klingende Schreibungen. Andere Lautfolgen wie "der Punze" bleiben Fehler.
EQUIVALENT_SPELLINGS = {"dass": "das", "rappunzel": "rapunzel"}


def words(text: str) -> list[str]:
    found = re.findall(r"[a-zäöü0-9]+", text.lower().replace("ß", "ss"))
    return [NUMBERS.get(word, EQUIVALENT_SPELLINGS.get(word, word)) for word in found]


def differences(expected: str, heard: str) -> list[str]:
    wanted, got = words(expected), words(heard)
    found = []
    for tag, a, b, c, d in SequenceMatcher(None, wanted, got, autojunk=False).get_opcodes():
        # "Schatz truhe" statt "Schatztruhe" ist dieselbe Ansage.
        # Zahlwörter werden oben exakt normalisiert; getrennte Zahlentokens dürfen
        # dagegen nicht zusammengeklebt werden ("eins drei" ist nicht "dreizehn").
        if tag == "equal" or (not any(word.isdecimal() for word in wanted[a:b] + got[c:d])
                              and "".join(wanted[a:b]) == "".join(got[c:d])):
            continue
        if tag == "insert":
            found.append("zusätzlich: " + " ".join(got[c:d]))
        elif tag == "delete":
            found.append("fehlt: " + " ".join(wanted[a:b]))
        else:
            found.append(f"statt „{' '.join(wanted[a:b])}“: „{' '.join(got[c:d])}“")
    return found


def sound_after(samples: np.ndarray, start_seconds: float) -> float:
    """Sekunden mit hörbarem Ton ab `start_seconds`."""
    window = RATE // 20
    tail = samples[int(start_seconds * RATE):]
    usable = tail.size - tail.size % window
    if usable == 0:
        return 0.0
    level = np.sqrt((tail[:usable].reshape(-1, window).astype(np.float64) ** 2).mean(axis=1))
    return float((level > 10 ** (SOUND_THRESHOLD_DB / 20)).sum()) * window / RATE


class SpeechCheck:
    def __init__(self) -> None:
        from faster_whisper import WhisperModel

        from local_tts import asr_path

        self.model = WhisperModel(str(asr_path(WHISPER_MODEL)), device="cpu", compute_type="int8", local_files_only=True)
        self.medium = None
        self.medium_checked = False

    def problems(self, recording: Path, expected: str) -> list[str]:
        problems, _ = self.inspect(recording, expected)
        return problems

    def inspect(self, recording: Path, expected: str) -> tuple[list[str], float | None]:
        command = ["ffmpeg", "-v", "error", "-i", str(recording), "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-"]
        pcm = subprocess.run(command, check=True, capture_output=True, timeout=60).stdout
        samples = np.frombuffer(pcm, np.float32)
        found, cut = self._inspect_samples(samples, expected, self.model)
        if found and cut is None:
            if not self.medium_checked:
                self.medium_checked = True
                try:
                    from faster_whisper import WhisperModel
                    from local_tts import asr_path
                    self.medium = WhisperModel(str(asr_path("medium")), device="cpu", compute_type="int8", local_files_only=True)
                except Exception:
                    pass
            if self.medium is not None:
                return self._inspect_samples(samples, expected, self.medium)
        return found, cut

    @staticmethod
    def _inspect_samples(samples, expected, model):
        segments, _ = model.transcribe(
            samples, language="de", beam_size=5, temperature=0.0,
            condition_on_previous_text=False, word_timestamps=True)
        spoken = [word for segment in segments for word in (segment.words or [])]
        transcript = [word.word.strip() for word in spoken]
        found = differences(expected, " ".join(transcript))
        if spoken:
            tail = sound_after(samples, spoken[-1].end + TAIL_GRACE_SECONDS)
            if tail > TAIL_LIMIT_SECONDS:
                found.append(f"{tail:.1f} s Ton nach dem letzten Wort")

        # Nur hinter einer vollständigen, korrekten Ansage mit messbarer Pause schneiden.
        if found:
            for index in range(1, len(spoken)):
                last_end = spoken[index - 1].end
                cut = last_end + CUT_PAUSE_SECONDS
                if cut > spoken[index].start or differences(expected, " ".join(transcript[:index])):
                    continue
                if not sound_after(samples[:round(cut * RATE)], last_end):
                    return found, cut
        return found, None


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    pairs = sys.argv[1:]
    if not pairs or len(pairs) % 2:
        print(__doc__)
        return 2
    check = SpeechCheck()
    failed = 0
    for number, (path, expected) in enumerate(zip(pairs[::2], pairs[1::2]), 1):
        found = check.problems(Path(path), expected)
        failed += bool(found)
        print(f"[{number}/{len(pairs) // 2}] {Path(path).name}: {'; '.join(found) or 'passt'}", flush=True)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
