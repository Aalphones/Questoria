"""Macht aus Rohbildern der Bildmaschine fertige Stadt-Sprites und ein Sichtblatt.

Ein Gebäude steht im Spiel mit den Ecken seiner Grundfläche auf den Ecken der
Kacheln. Dafür nimmt das Werkzeug den weißen Grund weg, auch in Durchblicken (ein
vorhandener Alphakanal bleibt), bestimmt die drei vorderen Bodenpunkte, prüft sie,
legt das Bild als WebP bis 60 Kilobyte ab und daneben `<name>.json` mit dem
`sprite_base` für den Content. Boden- und Straßentexturen werden nahtlos gemacht.

Beispiele:
    python city_sprite.py roh --out fertig --sheet sichtblatt.png
    python city_sprite.py roh/turm.png --out fertig --cells 2
    python city_sprite.py roh --out fertig --settings stadtbilder.json

Die Einstellungsdatei nennt je Bildname nur, was abweicht:
    {"turm": {"cells": 2},
     "halle": {"columns": 4, "rows": 1, "base": {"left": [80, 1210], "front": [760, 1550], "right": [930, 1465]}},
     "laterne": {"share": 0.4}, "alt_mit_sockel": {"plinth": 14}, "boden": {"texture": true}}

`base` sind die linke, vordere und rechte Bodenecke in Pixeln des Rohbilds; ohne
Angabe schlägt das Werkzeug sie aus der Unterkante vor. `share` (0.2 bis 1) sagt,
welchen Anteil der Grundfläche ein schmales Motiv füllt.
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

from city_base import Corners, check_corners, propose_corners, sprite_base, widen

# Windows-Python schreibt sonst nach cp1252 und bricht beim ersten Umlaut ab.
sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")

# Weltmaße der Stadt, wie in frontend/src/app/features/city/canvas/city-projection.ts.
TILE_WIDTH = 64
TILE_HEIGHT = 32
# Zielbreite der Grundfläche in Bildpunkten: je Feld der Umfangseite eine Kachelbreite, plus Reserve.
PIXELS_PER_CELL = 64
PIXELS_RESERVE = 128
MAX_WIDTH = 1024
MAX_CELLS = 8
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
# Ab hier zählt ein Pixel zum Motiv.
SOLID_ALPHA = 128
# Weniger durchsichtige Fläche als das heißt: Der Grund wurde nicht entfernt.
MINIMUM_CLEAR_SHARE = 0.01

# Streifen der Kachel (Anteil der Kante, von jedem Rand aus), in dem der Schnitt
# für die Nahtlosigkeit laufen darf, und wie weich seine Kante ist.
SEAM_BAND = (0.04, 0.30)
SEAM_FEATHER = 1.5

SHEET_COLUMNS = 6
SHEET_CELL = (360, 400)
SHEET_GROUND = (86, 122, 112)
SHEET_GUIDE = (255, 255, 255)
SHEET_DOOR = (255, 214, 90)
# Gemeinsame Vergleichshöhe einer Tür über der vorderen Ecke, in Weltpunkten.
DOOR_HEIGHT = 20


@dataclass(frozen=True)
class Settings:
    # Kurzform für eine quadratische Grundfläche; columns und rows gehen vor.
    cells: int = 1
    columns: int | None = None
    rows: int | None = None
    base: dict[str, list[float]] | None = None
    share: float = 1.0
    # Höhe eines mitgemalten Sockels unter dem Grundstück, in Pixeln des Rohbilds.
    plinth: int = 0
    # Ab dieser Größe gilt eine eingeschlossene weiße Fläche als Durchblick.
    hole: int = 150
    # Durchblicke nur unterhalb dieses Anteils der Bildhöhe suchen.
    holes_below: float = 0.0
    texture: bool = False

    def footprint(self) -> tuple[int, int]:
        columns = self.columns or self.cells
        rows = self.rows or self.cells
        if not (1 <= columns <= MAX_CELLS and 1 <= rows <= MAX_CELLS):
            raise ValueError(f"Grundfläche {columns}×{rows} liegt nicht zwischen 1 und {MAX_CELLS} Feldern je Seite")
        return columns, rows


@dataclass(frozen=True)
class Result:
    name: str
    image: Image.Image
    settings: Settings
    # Fehlt bei Texturen.
    base: dict[str, float] | None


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


def plinth_factor(foreground: np.ndarray, plinth: int) -> np.ndarray:
    """Womit das Alpha malgenommen wird, damit unten ein Sockel der Höhe `plinth` verschwindet."""
    height = foreground.shape[0]
    rows = np.arange(height)[:, None]
    lowest = np.where(foreground.any(axis=0), height - 1 - np.argmax(foreground[::-1], axis=0), -1)
    return np.clip((lowest[None, :] - plinth - rows) / PLINTH_RAMP, 0, 1)


def alpha_of(source: Image.Image, settings: Settings) -> np.ndarray:
    """Das Alpha des Motivs von 0 bis 255: aus dem Bild selbst, sonst durch Entfernen des weißen Grunds."""
    given = np.asarray(source.convert("RGBA"))[..., 3].astype(float)
    if (given < SOLID_ALPHA).mean() >= MINIMUM_CLEAR_SHARE:
        near = ndimage.binary_dilation(largest_part(given >= SOLID_ALPHA), iterations=4)
        return given * near
    pixels = np.asarray(source.convert("RGB")).astype(int)
    background = ndimage.binary_dilation(background_mask(pixels, settings), iterations=2)
    if background.mean() < MINIMUM_CLEAR_SHARE:
        raise ValueError("Kein Alpha: weder durchsichtiger noch weißer Grund")
    return largest_part(~background) * 255.0


def cut_out(source: Image.Image, settings: Settings) -> tuple[Image.Image, tuple[int, int, int, int], np.ndarray]:
    """Freigestelltes Bild in Rohgröße, sein sichtbarer Ausschnitt und die Fläche des Motivs."""
    alpha = alpha_of(source, settings)
    solid = alpha >= SOLID_ALPHA
    if solid[0].any() or solid[-1].any() or solid[:, 0].any() or solid[:, -1].any():
        raise ValueError("Motiv ist am Bildrand abgeschnitten")
    if settings.plinth > 0:
        alpha = alpha * plinth_factor(solid, settings.plinth)
    mask = Image.fromarray(alpha.astype("uint8"))
    if source.mode != "RGBA":
        mask = mask.filter(ImageFilter.GaussianBlur(0.8))
    result = source.convert("RGB")
    result.putalpha(mask)
    box = mask.point(lambda value: 255 if value > 30 else 0).getbbox()
    return result, box, np.asarray(mask) >= SOLID_ALPHA


def ground_corners(motif: np.ndarray, settings: Settings) -> Corners:
    columns, rows = settings.footprint()
    if not 0.2 <= settings.share <= 1:
        raise ValueError("share muss zwischen 0.2 und 1 liegen")
    if settings.base is None:
        corners = propose_corners(motif)
    else:
        missing = {"left", "front", "right"} - set(settings.base)
        if missing:
            raise ValueError(f"base fehlt {', '.join(sorted(missing))}")
        corners = tuple((float(settings.base[key][0]), float(settings.base[key][1])) for key in ("left", "front", "right"))
    check_corners(corners, columns, rows)
    return widen(corners, settings.share)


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


def build(source: Path, settings: Settings) -> tuple[bytes, Image.Image, dict[str, float] | None]:
    image = Image.open(source)
    if settings.texture:
        data, texture = encode_within_limit(make_seamless(image.convert("RGB")))
        return data, texture, None
    columns, rows = settings.footprint()
    cut, box, motif = cut_out(image, settings)
    base = sprite_base(ground_corners(motif, settings), box)
    sprite = cut.crop(box)
    diamond = PIXELS_PER_CELL * (columns + rows) + PIXELS_RESERVE
    width = min(MAX_WIDTH, round(diamond / (base["right"] - base["left"])))
    height = round(sprite.height * width / sprite.width)
    data, encoded = encode_within_limit(sprite.resize((width, height), Image.Resampling.LANCZOS))
    return data, encoded, base


def placed_in_world(result: Result) -> tuple[float, float, float, float]:
    """Kasten des Bilds in Weltpunkten, die vordere Ecke der Grundfläche liegt bei 0,0."""
    columns, rows = result.settings.footprint()
    base = result.base
    width = (columns + rows) * TILE_WIDTH / 2 / (base["right"] - base["left"])
    height = width * result.image.height / result.image.width
    return -columns * TILE_WIDTH / 2 - base["left"] * width, -base["front"] * height, width, height


def draw_sheet(results: list[Result], target: Path) -> None:
    """Alle Bilder im selben Maßstab wie im Spiel, mit Zielraute und gemeinsamer Türhöhe."""
    cell_width, cell_height = SHEET_CELL
    lines = (len(results) + SHEET_COLUMNS - 1) // SHEET_COLUMNS
    sheet = Image.new("RGB", (cell_width * SHEET_COLUMNS, cell_height * lines), SHEET_GROUND)
    draw = ImageDraw.Draw(sheet)
    room = (cell_width - 24, cell_height - 40)

    # Ein Maßstab für alle, sonst ließen sich Größen nicht vergleichen.
    scale = 4.0
    bounds: dict[str, tuple[float, float, float, float]] = {}
    for result in (entry for entry in results if entry.base is not None):
        columns, rows = result.settings.footprint()
        x, y, width, height = placed_in_world(result)
        low_x = min(x, -columns * TILE_WIDTH / 2)
        high_x = max(x + width, rows * TILE_WIDTH / 2)
        low_y = min(y, -(columns + rows) * TILE_HEIGHT / 2)
        high_y = max(y + height, 0)
        bounds[result.name] = (low_x, low_y, high_x, high_y)
        scale = min(scale, room[0] / (high_x - low_x), room[1] / (high_y - low_y))

    for index, result in enumerate(results):
        left = (index % SHEET_COLUMNS) * cell_width
        top = (index // SHEET_COLUMNS) * cell_height
        label = f"{result.name}  {result.image.width}x{result.image.height}"
        if result.base is None:
            # Zweimal nebeneinander und übereinander: eine Naht fiele in der Mitte auf.
            image = result.image
            tiled = Image.new("RGB", (image.width * 2, image.height * 2))
            for offset in ((0, 0), (image.width, 0), (0, image.height), (image.width, image.height)):
                tiled.paste(image, offset)
            tiled.thumbnail(room)
            sheet.paste(tiled, (left + 12, top + 8))
        else:
            columns, rows = result.settings.footprint()
            low_x, _, high_x, high_y = bounds[result.name]
            origin_x = left + cell_width / 2 - (low_x + high_x) / 2 * scale
            origin_y = top + cell_height - 30 - high_y * scale

            def on_sheet(x: float, y: float) -> tuple[int, int]:
                return round(origin_x + x * scale), round(origin_y + y * scale)

            x, y, width, height = placed_in_world(result)
            shown = result.image.resize((max(1, round(width * scale)), max(1, round(height * scale))), Image.Resampling.LANCZOS)
            sheet.paste(shown, on_sheet(x, y), shown)
            corners = [
                (0, 0),
                (-columns * TILE_WIDTH / 2, -columns * TILE_HEIGHT / 2),
                ((rows - columns) * TILE_WIDTH / 2, -(columns + rows) * TILE_HEIGHT / 2),
                (rows * TILE_WIDTH / 2, -rows * TILE_HEIGHT / 2),
            ]
            draw.polygon([on_sheet(*corner) for corner in corners], outline=SHEET_GUIDE)
            draw.line([on_sheet(-20, -DOOR_HEIGHT), on_sheet(20, -DOOR_HEIGHT)], fill=SHEET_DOOR, width=2)
            # Die Standardschrift von Pillow kennt kein Malzeichen.
            label += f"  {columns}x{rows}"
        draw.text((left + 12, top + cell_height - 22), label, fill=SHEET_GUIDE)
    target.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(target)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("inputs", nargs="+", type=Path, help="PNG-Dateien oder Ordner")
    parser.add_argument("--out", required=True, type=Path, help="Zielordner für die WebP-Dateien")
    parser.add_argument("--settings", type=Path, help="JSON mit Abweichungen je Bildname")
    parser.add_argument("--cells", type=int, default=1, help="Quadratische Grundfläche ohne eigene Angabe")
    parser.add_argument("--sheet", type=Path, help="Sichtblatt aller Bilder als PNG")
    arguments = parser.parse_args()

    sources = collect_sources(arguments.inputs)
    overrides = load_settings(arguments.settings)
    arguments.out.mkdir(parents=True, exist_ok=True)
    results: list[Result] = []
    failures = 0
    for index, (name, source) in enumerate(sources.items()):
        print(f"[{index}/{len(sources)}] {name}", flush=True)
        settings = Settings(**{"cells": arguments.cells, **overrides.get(name, {})})
        try:
            data, image, base = build(source, settings)
        except ValueError as error:
            print(f"  Fehler {name}: {error}", file=sys.stderr, flush=True)
            failures += 1
            continue
        (arguments.out / f"{name}.webp").write_bytes(data)
        if base is not None:
            (arguments.out / f"{name}.json").write_text(json.dumps(base) + "\n", encoding="utf-8")
        print(f"  {image.width}×{image.height}, {len(data) // 1024} KB{'' if base is None else f', sprite_base {json.dumps(base)}'}")
        results.append(Result(name, image, settings, base))
    print(f"[{len(sources)}/{len(sources)}] fertig", flush=True)

    if arguments.sheet and results:
        draw_sheet(results, arguments.sheet)
        print(f"Sichtblatt: {arguments.sheet}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
