"""CPU regression tests for cutout topology, genuine details and QA-only masks."""
import io
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from PIL import Image, ImageDraw

from cutout import (
    MAX_PATCH_PERCENT, cached_cpu_session, count_opaque_key_patches, cut_out,
    fill_translucent_patches, verified_border_key,
)


def images(key=(255, 255, 255)):
    source = Image.new("RGBA", (96, 96), (*key, 255))
    cut = Image.new("RGBA", source.size, (0, 0, 0, 0))
    rect = (12, 12, 83, 83)
    for image in (source, cut):
        ImageDraw.Draw(image).rectangle(rect, fill=(47, 62, 53, 255))
    return source, cut


def hole(source, cut, rect, rgb, alpha, original_alpha=255):
    ImageDraw.Draw(source).rectangle(rect, fill=(*rgb, original_alpha))
    ImageDraw.Draw(cut).rectangle(rect, fill=(*rgb, alpha))


class CutoutRegression(unittest.TestCase):
    def test_cached_cpu_missing_before_import(self):
        with tempfile.TemporaryDirectory() as home, patch.dict(os.environ, {"U2NET_HOME": home}):
            with patch.dict(sys.modules, {"rembg.sessions.u2net": None}):
                with self.assertRaises(FileNotFoundError):
                    cached_cpu_session()

    def test_cached_cpu_overrides_downloader_and_selects_cpu(self):
        class FakeSession:
            @classmethod
            def download_models(cls, *args, **kwargs):
                raise AssertionError("original downloader must never execute")

            def __init__(self, model, options, *args, providers=None, **kwargs):
                self.model = model
                self.providers = providers
                self.path = self.download_models(*args, **kwargs)
                if Path(self.path).read_bytes() == b"corrupt":
                    raise RuntimeError("local ONNX parse error")

        fake = {"rembg.sessions.u2net": SimpleNamespace(U2netSession=FakeSession),
                "onnxruntime": SimpleNamespace(SessionOptions=lambda: object())}
        with tempfile.TemporaryDirectory() as home, patch.dict(os.environ, {"U2NET_HOME": home}), patch.dict(sys.modules, fake):
            model = Path(home) / "u2net.onnx"
            model.write_bytes(b"synthetic model")
            session = cached_cpu_session()
            self.assertEqual(session.providers, ["CPUExecutionProvider"])
            self.assertEqual(session.model, "u2net")
            self.assertEqual(Path(session.path), model)
            model.write_bytes(b"corrupt")
            with self.assertRaisesRegex(RuntimeError, "local ONNX parse error"):
                cached_cpu_session()
            self.assertEqual(model.read_bytes(), b"corrupt")

    def repair(self, source, cut):
        diagnostics = {}
        result = fill_translucent_patches(cut, source, MAX_PATCH_PERCENT,
                                          diagnostics=diagnostics)
        return result, diagnostics

    def test_white_void_stays_transparent(self):
        source, cut = images()
        hole(source, cut, (26, 26, 31, 31), (255, 255, 255), 0)
        before = cut.tobytes()
        self.assertEqual(self.repair(source, cut), ((0, 0), {"background_like": 1, "ambiguous": 0}))
        self.assertEqual(cut.tobytes(), before)

    def test_white_eye_on_verified_gray_key_restored(self):
        source, cut = images((128, 128, 128))
        hole(source, cut, (26, 26, 31, 31), (255, 255, 255), 20)
        self.assertEqual(self.repair(source, cut)[0], (1, 36))
        self.assertEqual(cut.getpixel((28, 28)), (255, 255, 255, 255))
        self.assertEqual(cut.getpixel((20, 20)), (47, 62, 53, 255))
        self.assertEqual(cut.size, source.size)

    def test_tinted_outline_detail_restored_not_background(self):
        source, cut = images((128, 128, 128))
        hole(source, cut, (26, 26, 30, 30), (211, 199, 186), 35)
        self.assertEqual(self.repair(source, cut)[0], (1, 25))
        self.assertEqual(cut.getpixel((28, 28)), (211, 199, 186, 255))

    def test_white_detail_on_white_is_not_guessed(self):
        source, cut = images()
        hole(source, cut, (26, 26, 31, 31), (255, 255, 255), 30)
        before = cut.tobytes()
        self.assertEqual(self.repair(source, cut), ((0, 0), {"background_like": 0, "ambiguous": 1}))
        self.assertEqual(cut.tobytes(), before)

    def test_background_tinted_edge_remains_unmodified(self):
        source, cut = images()
        hole(source, cut, (26, 26, 31, 31), (255, 255, 255), 3)
        hole(source, cut, (26, 26, 26, 31), (225, 228, 230), 32)
        before = cut.tobytes()
        result, diagnostics = self.repair(source, cut)
        self.assertEqual(result, (0, 0))
        self.assertGreater(diagnostics["ambiguous"] + diagnostics["background_like"], 0)
        self.assertEqual(cut.tobytes(), before)

    def test_already_transparent_original_never_filled(self):
        source, cut = images((128, 128, 128))
        hole(source, cut, (26, 26, 31, 31), (255, 255, 255), 0, 0)
        self.assertEqual(self.repair(source, cut)[0], (0, 0))
        self.assertEqual(cut.getpixel((28, 28))[3], 0)

    def test_unreliable_border_never_guesses(self):
        source, cut = images()
        ImageDraw.Draw(source).line((0, 0, 95, 0), fill=(120, 110, 75, 255), width=1)
        hole(source, cut, (26, 26, 31, 31), (200, 190, 185), 30)
        self.assertIsNone(verified_border_key(source))
        before = cut.tobytes()
        self.assertEqual(self.repair(source, cut)[0], (0, 0))
        self.assertEqual(cut.tobytes(), before)

    def test_genuine_large_opening_is_not_filled(self):
        source, cut = images((128, 128, 128))
        hole(source, cut, (26, 26, 46, 46), (245, 245, 245), 10)
        before = cut.tobytes()
        self.assertEqual(self.repair(source, cut)[0], (0, 0))
        self.assertEqual(cut.tobytes(), before)

    def test_opaque_key_component_is_qa_only(self):
        source, cut = images()
        hole(source, cut, (26, 26, 31, 31), (255, 255, 255), 255)
        before = cut.tobytes()
        self.assertEqual(count_opaque_key_patches(cut, source), 1)
        self.assertEqual(cut.tobytes(), before)

    def test_entrypoint_preserves_canvas_and_border_strip_reports(self):
        source, cut = images()
        hole(source, cut, (26, 26, 31, 31), (255, 255, 255), 0)
        ImageDraw.Draw(cut).rectangle((0, 93, 95, 95), fill=(175, 175, 175, 255))
        with tempfile.TemporaryDirectory() as directory:
            input_path = Path(directory) / "raw.png"
            output_path = Path(directory) / "result.png"
            source.save(input_path, "PNG")
            fake = SimpleNamespace(new_session=lambda _: object(),
                                   remove=lambda *_a, **_kw: cut.copy())
            output = io.StringIO()
            with patch.dict(sys.modules, {"rembg": fake}), redirect_stdout(output):
                cut_out(input_path, output_path, "isnet-anime", False, 4, False)
            self.assertIn("Bildrand", output.getvalue())
            self.assertIn("hintergrundähnliche Innenlücken", output.getvalue())
            with Image.open(output_path) as actual:
                self.assertEqual(actual.size, source.size)
                self.assertEqual(actual.tobytes(), cut.tobytes())

    def test_keep_holes_explicit_override(self):
        source, cut = images((128, 128, 128))
        hole(source, cut, (26, 26, 31, 31), (255, 255, 255), 20)
        with tempfile.TemporaryDirectory() as directory:
            input_path = Path(directory) / "raw.png"
            output_path = Path(directory) / "result.png"
            source.save(input_path, "PNG")
            fake = SimpleNamespace(new_session=lambda _: object(),
                                   remove=lambda *_a, **_kw: cut.copy())
            with patch.dict(sys.modules, {"rembg": fake}), redirect_stdout(io.StringIO()):
                cut_out(input_path, output_path, "isnet-anime", False, 4, True)
            with Image.open(output_path) as actual:
                self.assertEqual(actual.tobytes(), cut.tobytes())


if __name__ == "__main__":
    unittest.main()
