"""Macht aus Rohbildern der Bildmaschine fertige Stadt-Sprites und ein Sichtblatt.

Ein Gebäude steht im Spiel so breit wie seine Grundfläche, die untere Mitte des
Bildes liegt auf der vorderen Ecke. Dafür nimmt das Werkzeug den weißen Grund weg,
auch in Durchblicken, schneidet den Sockel unter dem Grundstück ab, bringt das Bild
auf die Breite der Grundfläche und legt es als WebP bis 60 Kilobyte ab. Boden- und
Straßentexturen werden nahtlos gemacht.

Beispiele:
    python city_sprite.py roh --out fertig --sheet sichtblatt.png
    python city_sprite.py roh/turm.png --out fertig --cells 2
    python city_sprite.py roh --out fertig --settings stadtbilder.json

Die Einstellungsdatei nennt je Bildname nur, was abweicht:
    {"turm": {"cells": 2, "plinth": 30}, "park": {"hole": 12}, "boden": {"texture": true}}
"""

from __future__ import annotations

import argparse
import io
import json
import re
import sys
from dataclasses import dataclass, fields
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

# Windows-Python schreibt sonst nach cp1252 und bricht beim ersten Umlaut ab.
sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")

# Ausgabebreite je Kantenlänge der quadratischen Grundfläche in Rasterfeldern.
WIDTH_BY_CELLS = {1: 256, 2: 384, 3: 512}
TEXTURE_SIZE = 512
MAX_BYTES = 60 * 1024
QUALITIES = (86, 80, 74, 68, 60)
SHRINK_STEP = 0.9
COUNTER_SUFFIX = re.compile(r"_\d{5}_?$")

# Weißer Grund: hell und fast ohne Farbe. Eingeschlossene Flächen (Durchblicke)
# müssen noch weißer sein, sonst verschwänden helle Wände und Wäsche.
GROUND_MINIMUM = 232
GROUND_CHROMA = 12
HOLE_MINIMUM = 243
# So viele Pixel weit weicht der Sockelschnitt am Rand aus, damit keine Treppe entsteht.
PLINTH_RAMP = 8

# Streifen der Kachel (Anteil der Kante, von jedem Rand aus), in dem der Schnitt
# für die Nahtlosigkeit laufen darf, und wie weich seine Kante ist.
SEAM_BAND = (0.04, 0.30)
SEAM_FEATHER = 1.5

SHEET_COLUMNS = 6
SHEET_CELL = (360, 400)
SHEET_GROUND = (86, 122, 112)
SHEET_GUIDE = (255, 255, 255)


@dataclass(frozen=True)
class Settings:
    cells: int = 1
    # Höhe des Sockels unter dem Grundstück, in Pixeln des Rohbilds.
    plinth: int = 14
    # Ab dieser Größe gilt eine eingeschlossene weiße Fläche als Durchblick.
    hole: int = 150
    # Durchblicke nur unterhalb dieses Anteils der Bildhöhe suchen.
    holes_below: float = 0.0
    texture: bool = False


def sprite_name(path: Path) -> str:
    return COUNTER_SUFFIX.sub("", path.stem)


def collect_sources(inputs: list[Path]) -> dict[str, Path]:
    """Je Bildname die neueste Datei: ComfyUI zählt jeden Lauf hoch."""
    sources: dict[str, Path] = {}
    for given in inputs:
        if given.is_dir():
            candidates = sorted(given.glob("*.png"))
        else:
            candidates = [given]
        for candidate in candidates:
            name = sprite_name(candidate)
            known = sources.get(name)
            if known is None or candidate.stat().st_mtime >= known.stat().st_mtime:
                sources[name] = candidate
    return dict(sorted(sources.items()))


def load_settings(path: Path | None) -> dict[str, dict[str, object]]:
    if path is None:
        return {}
    entries: dict[str, dict[str, object]] = json.loads(path.read_text(encoding="utf-8"))
    known = {field.name for field in fields(Settings)}
    for name, entry in entries.items():
        unknown = set(entry) - known
        if unknown:
            raise SystemExit(f"{path.name}: {name} kennt {', '.join(sorted(unknown))} nicht")
    return entries


def background_mask(pixels: np.ndarray, settings: Settings) -> np.ndarray:
    chroma = pixels.max(axis=2) - pixels.min(axis=2)
    labels, _ = ndimage.label((pixels.min(axis=2) > GROUND_MINIMUM) & (chroma < GROUND_CHROMA))
    edges = np.r_[labels[0], labels[-1], labels[:, 0], labels[:, -1]]
    background = np.isin(labels, [label for label in np.unique(edges) if label != 0])

    holes, count = ndimage.label((pixels.min(axis=2) > HOLE_MINIMUM) & ~background)
    if count == 0:
        return background
    numbers = np.arange(1, count + 1)
    sizes = ndimage.sum_labels(np.ones_like(holes), holes, numbers)
    centers = ndimage.center_of_mass(np.ones_like(holes), holes, numbers)
    lowest_allowed = pixels.shape[0] * settings.holes_below
    open_holes = [
        number
        for number, size, center in zip(numbers, sizes, centers)
        if size > settings.hole and center[0] >= lowest_allowed
    ]
    return background | np.isin(holes, open_holes)


def largest_part(foreground: np.ndarray) -> np.ndarray:
    """Alles, was nicht am Gebäude hängt, ist ein Fleck im weißen Grund."""
    labels, count = ndimage.label(foreground)
    if count == 0:
        raise ValueError("Im Bild bleibt nach dem Freistellen nichts übrig")
    sizes = ndimage.sum_labels(np.ones_like(labels), labels, np.arange(1, count + 1))
    return labels == int(np.argmax(sizes)) + 1


def cut_plinth(foreground: np.ndarray, plinth: int) -> np.ndarray:
    alpha = foreground.astype(float)
    if plinth <= 0:
        return alpha
    height = alpha.shape[0]
    rows = np.arange(height)[:, None]
    lowest = np.where(foreground.any(axis=0), height - 1 - np.argmax(foreground[::-1], axis=0), -1)
    return alpha * np.clip((lowest[None, :] - plinth - rows) / PLINTH_RAMP, 0, 1)


def cut_out(image: Image.Image, settings: Settings) -> Image.Image:
    pixels = np.asarray(image).astype(int)
    background = ndimage.binary_dilation(background_mask(pixels, settings), iterations=2)
    alpha = cut_plinth(largest_part(~background), settings.plinth)
    mask = Image.fromarray((alpha * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8))
    result = image.copy()
    result.putalpha(mask)
    return result.crop(mask.point(lambda value: 255 if value > 30 else 0).getbbox())


def cheapest_closed_path(cost: np.ndarray) -> np.ndarray:
    """Spalte je Zeile für den günstigsten Weg von oben nach unten, der dort endet, wo er beginnt."""
    rows, columns = cost.shape
    # Eine Zeile je möglichem Startpunkt, so werden alle Starts gleichzeitig gerechnet.
    total = np.where(np.eye(columns, dtype=bool), cost[0], np.inf)
    steps = np.zeros((rows, columns, columns), dtype=np.int8)
    for row in range(1, rows):
        padded = np.pad(total, ((0, 0), (1, 1)), constant_values=np.inf)
        options = np.stack((padded[:, :-2], padded[:, 1:-1], padded[:, 2:]))
        choice = np.argmin(options, axis=0)
        steps[row] = choice - 1
        total = np.take_along_axis(options, choice[None], axis=0)[0] + cost[row]
    start = int(np.argmin(np.diagonal(total)))
    path = np.empty(rows, dtype=int)
    column = start
    for row in range(rows - 1, -1, -1):
        path[row] = column
        column += int(steps[row, start, column])
    return path


def seam_horizontally(pixels: np.ndarray) -> np.ndarray:
    """Links und rechts die um die halbe Breite versetzte Kopie einsetzen, deren Rand nahtlos ist.

    Der Schnitt läuft dort, wo sich beide am wenigsten unterscheiden. Ein weiches
    Überblenden ließe große Steine oder Blätter doppelt und durchscheinend stehen.
    """
    size = pixels.shape[1]
    shifted = np.roll(pixels, size // 2, axis=1)
    # Helle Flächen kosten zusätzlich: So läuft der Schnitt durch Fugen und Schatten statt durch Steine.
    difference = np.abs(pixels - shifted).sum(axis=2) + (pixels + shifted).sum(axis=2) / 2
    low, high = (round(size * share) for share in SEAM_BAND)
    columns = np.arange(size)[None, :]
    left = low + cheapest_closed_path(difference[:, low:high])
    right = size - 1 - low - cheapest_closed_path(difference[:, ::-1][:, low:high])
    weight = ((columns < left[:, None]) | (columns > right[:, None])).astype(float)
    weight = ndimage.gaussian_filter(weight, SEAM_FEATHER, mode="wrap")[..., None]
    return pixels * (1 - weight) + shifted * weight


def make_seamless(image: Image.Image) -> Image.Image:
    pixels = np.asarray(image.resize((TEXTURE_SIZE, TEXTURE_SIZE), Image.Resampling.LANCZOS)).astype(float)
    across = seam_horizontally(pixels)
    both = seam_horizontally(across.transpose(1, 0, 2)).transpose(1, 0, 2)
    return Image.fromarray(np.clip(both.round(), 0, 255).astype("uint8"))


def encode_within_limit(image: Image.Image) -> tuple[bytes, Image.Image]:
    """Erst die Qualität senken, dann das Bild verkleinern."""
    current = image
    while True:
        for quality in QUALITIES:
            buffer = io.BytesIO()
            current.save(buffer, "WEBP", quality=quality, method=6)
            if buffer.tell() <= MAX_BYTES:
                return buffer.getvalue(), current
        smaller = (round(current.width * SHRINK_STEP), round(current.height * SHRINK_STEP))
        current = current.resize(smaller, Image.Resampling.LANCZOS)


def build(source: Path, settings: Settings) -> tuple[bytes, Image.Image]:
    image = Image.open(source).convert("RGB")
    if settings.texture:
        return encode_within_limit(make_seamless(image))
    if settings.cells not in WIDTH_BY_CELLS:
        raise ValueError(f"cells muss {', '.join(str(cells) for cells in WIDTH_BY_CELLS)} sein")
    sprite = cut_out(image, settings)
    width = WIDTH_BY_CELLS[settings.cells]
    height = round(sprite.height * width / sprite.width)
    return encode_within_limit(sprite.resize((width, height), Image.Resampling.LANCZOS))


def draw_sheet(results: list[tuple[str, Image.Image, Settings]], target: Path) -> None:
    """Alle Bilder auf gemeinsamer Grundlinie, darunter die Raute, auf der sie stehen sollten."""
    cell_width, cell_height = SHEET_CELL
    rows = (len(results) + SHEET_COLUMNS - 1) // SHEET_COLUMNS
    sheet = Image.new("RGB", (cell_width * SHEET_COLUMNS, cell_height * rows), SHEET_GROUND)
    draw = ImageDraw.Draw(sheet)
    for index, (name, image, settings) in enumerate(results):
        left = (index % SHEET_COLUMNS) * cell_width
        top = (index // SHEET_COLUMNS) * cell_height
        room = (cell_width - 24, cell_height - 40)
        if settings.texture:
            # Zweimal nebeneinander und übereinander: eine Naht fiele in der Mitte auf.
            tiled = Image.new("RGB", (image.width * 2, image.height * 2))
            for offset in ((0, 0), (image.width, 0), (0, image.height), (image.width, image.height)):
                tiled.paste(image, offset)
            tiled.thumbnail(room)
            sheet.paste(tiled, (left + 12, top + 8))
        else:
            shown = image.copy()
            shown.thumbnail(room)
            x = left + (cell_width - shown.width) // 2
            bottom = top + cell_height - 30
            quarter = shown.width // 4
            diamond = [
                (x + shown.width // 2, bottom),
                (x, bottom - quarter),
                (x + shown.width // 2, bottom - 2 * quarter),
                (x + shown.width, bottom - quarter),
            ]
            draw.polygon(diamond, outline=SHEET_GUIDE)
            sheet.paste(shown, (x, bottom - shown.height), shown)
        draw.text((left + 12, top + cell_height - 22), f"{name}  {image.width}x{image.height}", fill=SHEET_GUIDE)
    target.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(target)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("inputs", nargs="+", type=Path, help="PNG-Dateien oder Ordner")
    parser.add_argument("--out", required=True, type=Path, help="Zielordner für die WebP-Dateien")
    parser.add_argument("--settings", type=Path, help="JSON mit Abweichungen je Bildname")
    parser.add_argument("--cells", type=int, default=1, choices=sorted(WIDTH_BY_CELLS), help="Grundfläche ohne eigene Angabe")
    parser.add_argument("--sheet", type=Path, help="Sichtblatt aller Bilder als PNG")
    arguments = parser.parse_args()

    sources = collect_sources(arguments.inputs)
    overrides = load_settings(arguments.settings)
    arguments.out.mkdir(parents=True, exist_ok=True)
    results: list[tuple[str, Image.Image, Settings]] = []
    failures = 0
    for index, (name, source) in enumerate(sources.items()):
        print(f"[{index}/{len(sources)}] {name}", flush=True)
        settings = Settings(**{"cells": arguments.cells, **overrides.get(name, {})})
        try:
            data, image = build(source, settings)
        except ValueError as error:
            print(f"  Fehler: {error}", file=sys.stderr)
            failures += 1
            continue
        (arguments.out / f"{name}.webp").write_bytes(data)
        print(f"  {image.width}×{image.height}, {len(data) // 1024} KB")
        results.append((name, image, settings))
    print(f"[{len(sources)}/{len(sources)}] fertig", flush=True)

    if arguments.sheet and results:
        draw_sheet(results, arguments.sheet)
        print(f"Sichtblatt: {arguments.sheet}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
