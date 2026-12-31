"""Portable actual generator entry-point probe; model inference/ASR substituted, real MP3 pipeline."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import numpy as np
import generate_line
import local_tts
from check_speech import differences


class TestWorkerTts(unittest.TestCase):
    def test_entry_points(self):
        class Voice:
            def __init__(self): self.lines = []
            def synthesize(self, text, attempt):
                self.lines.append(text)
                return np.sin(np.linspace(0, 100, 8000, dtype=np.float32)) * .2, 16000
        class Check:
            def inspect(self, recording, text):
                self.assert_file(recording)
                return [], None
            def problems(self, recording, text):
                self.assert_file(recording)
                return []
            @staticmethod
            def assert_file(file):
                assert file.stat().st_size > 100

        for engine, voice, text in [
            ("qwen3", "qwen_serena", "Hallo Welt"),
            ("piper", "piper_thorsten", "Ra – pun – zel"),
            ("piper", "piper_kerstin", "Hallo Welt"),
        ]:
            with self.subTest(engine=engine, voice=voice), tempfile.TemporaryDirectory() as temp:
                target = Path(temp) / "voice.mp3"
                mock_voice = Voice()
                with patch.object(local_tts, "asr_ready", return_value=True), patch.object(local_tts, "make_voice", return_value=mock_voice) as make, patch("check_speech.SpeechCheck", Check), patch.object(sys, "argv", ["generate_line.py","--engine",engine,"--voice",voice,"--text",text,"--out",str(target)]):
                    generate_line.main()
                make.assert_called_once_with(engine, voice)
                self.assertGreater(target.stat().st_size, 100)
                self.assertEqual(len(mock_voice.lines), 3 if voice == "piper_thorsten" else 1)
        self.assertEqual(differences("Ra pun zel", "Rapunzel"), [])
        self.assertTrue(differences("Hallo", "Hallo Haus"))

    def test_unavailable_never_writes(self):
        with tempfile.TemporaryDirectory() as temp:
            target = Path(temp)/"voice.mp3"
            with patch.object(local_tts,"asr_ready",return_value=False), patch.object(sys,"argv",["generate_line.py","--engine","piper","--voice","piper_thorsten","--text","Hallo","--out",str(target)]):
                with self.assertRaises(SystemExit) as exc: generate_line.main()
            self.assertEqual(exc.exception.code,4)
            self.assertFalse(target.exists())


if __name__ == "__main__":
    unittest.main()
