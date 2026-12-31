"""Stellt Figuren und Icons frei — entfernt den Hintergrund, setzt Alphakanal.

Zwölf der Bilddateien einer Welt brauchen echte Transparenz: die Charakter-
Sprites und die Erfolgs-Icons. Die Bildmaschine liefert sie auf einer flachen
Hintergrundfarbe; dieses Werkzeug schneidet die Figur heraus.

Damit das sauber wird, muss die Hintergrundfarbe im Prompt eine Farbe sein, die
NICHT in der Figur vorkommt — sonst frisst das Freistellen Löcher hinein. Der
sichere Standard ist 'mid grey', siehe image-prompts/SPRITES.md.

rembg kann echte Aussparungen UND helle Figurdetails (Augen, Zähne, Glanz)
als Hintergrund einstufen. Nur kleine Innenflächen, deren ursprüngliche Farbe
klar von einer verlässlich einheitlichen Randfarbe abweicht, werden repariert.
Hintergrundähnliche oder mehrdeutige Bereiche bleiben unverändert und werden
gemeldet. Weiße Details auf weißem Grund lassen sich ohne Semantik nicht
sicher unterscheiden. Dafür einen neutralen, motivfremden Farbton wählen.

Beispiele:
    python cutout.py roh.png --out pikachu_neutral.png
    python cutout.py roh.png --out icon.png --trim --margin 4
    python cutout.py henkelkorb.png --out korb.png --keep-holes
"""

from __future__ import annotations

import argparse
import os
import sys
from collections import deque
from pathlib import Path
from statistics import median

from PIL import Image, ImageChops, ImageDraw, ImageOps

# Windows-Python schreibt sonst nach cp1252 und bricht beim ersten Umlaut ab.
sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")

# u2net ist das Allzweckmodell und trifft gezeichnete Figuren gut.
# isnet-anime ist auf Anime-Figuren trainiert und liefert dort sauberere Kanten.
DEFAULT_MODEL = "isnet-anime"
FALLBACK_MODEL = "u2net"

# Ab welcher Deckkraft ein Pixel beim Zuschneiden als "gehört zur Figur" gilt.
OPAQUE_THRESHOLD = 8

# Ab welcher Deckkraft ein Pixel als VOLL deckend gilt. Der Ausfall, gegen den
# dieses Werkzeug arbeitet, ist nicht "ganz weg", sondern "durchscheinend":
# gemessen an bisasam_neutral.png lag das ausgefressene Augenweiß bei Alpha
# 9-64 — für eine Suche nach ganz durchsichtigen Flächen unsichtbar, am
# Bildschirm aber deutlich. Deshalb wird gegen diese hohe Schwelle geprüft,
# nicht gegen OPAQUE_THRESHOLD.
SOLID_THRESHOLD = 200

# Kleine Innenflächen sind nur Reparaturkandidaten, kein Nachweis eines Fehlers.
MAX_PATCH_PERCENT = 2.0
KEY_TOLERANCE = 12
FOREGROUND_DISTANCE = 24
MIN_BORDER_AGREEMENT = 0.90
MIN_FOREGROUND_AGREEMENT = 0.95
MIN_BACKGROUND_AGREEMENT = 0.85

# Arbeitswerte der Suche: 0 = noch unbesucht und nicht voll deckend, 128 = vom
# Bildrand aus erreichbar, also echter Hintergrund.
UNVISITED_MARKER = 0
OUTSIDE_MARKER = 128


def trim_to_content(image: Image.Image, margin_percent: int) -> Image.Image:
    """Schneidet auf den sichtbaren Inhalt zu und legt einen Rand drumherum."""
    alpha = image.getchannel("A")
    bounds = alpha.point(lambda value: 255 if value > OPAQUE_THRESHOLD else 0).getbbox()

    if bounds is None:
        print("  WARNUNG: Bild ist vollständig transparent — nichts zum Zuschneiden.")
        return image

    left, top, right, bottom = bounds
    margin_x = round((right - left) * margin_percent / 100)
    margin_y = round((bottom - top) * margin_percent / 100)

    return image.crop(
        (
            max(0, left - margin_x),
            max(0, top - margin_y),
            min(image.width, right + margin_x),
            min(image.height, bottom + margin_y),
        )
    )


def find_enclosed_patches(solid_mask: Image.Image) -> list[list[tuple[int, int]]]:
    """Sucht nicht voll deckende Flächen, die keine Verbindung zum Bildrand haben.

    Vom Rand erreichbare Bereiche werden nicht verändert. Eine eingeschlossene
    Fläche kann dagegen ein Figurdetail oder eine echte Aussparung sein.
    """
    width, height = solid_mask.size

    # Ein Pixel Luft ringsum, damit der Rand garantiert zusammenhängt — sonst
    # zählt eine Figur, die den Bildrand berührt, ihren Hintergrund als Ausfall.
    padded = Image.new("L", (width + 2, height + 2), UNVISITED_MARKER)
    padded.paste(solid_mask, (1, 1))
    ImageDraw.floodfill(padded, (0, 0), OUTSIDE_MARKER)

    padded_pixels = padded.load()
    patches: list[list[tuple[int, int]]] = []

    for start_y in range(1, height + 1):
        for start_x in range(1, width + 1):
            if padded_pixels[start_x, start_y] != UNVISITED_MARKER:
                continue

            patch: list[tuple[int, int]] = []
            queue: deque[tuple[int, int]] = deque([(start_x, start_y)])
            padded_pixels[start_x, start_y] = OUTSIDE_MARKER

            while queue:
                current_x, current_y = queue.popleft()
                patch.append((current_x - 1, current_y - 1))

                neighbours = (
                    (current_x - 1, current_y),
                    (current_x + 1, current_y),
                    (current_x, current_y - 1),
                    (current_x, current_y + 1),
                )
                for neighbour_x, neighbour_y in neighbours:
                    # Der Rahmen ist nach dem Füllen nie mehr UNVISITED_MARKER,
                    # deshalb läuft die Suche nie aus dem Bild heraus.
                    if padded_pixels[neighbour_x, neighbour_y] == UNVISITED_MARKER:
                        padded_pixels[neighbour_x, neighbour_y] = OUTSIDE_MARKER
                        queue.append((neighbour_x, neighbour_y))

            patches.append(patch)

    return patches


def verified_border_key(source_image: Image.Image) -> tuple[int, int, int] | None:
    """Nur bei konsistenter, deckender Hintergrundfarbe an allen vier Rändern."""
    width, height = source_image.size
    pixels = source_image.load()
    edges = (
        [pixels[x, 0] for x in range(width)],
        [pixels[x, height - 1] for x in range(width)],
        [pixels[0, y] for y in range(height)],
        [pixels[width - 1, y] for y in range(height)],
    )
    samples = [pixel for edge in edges for pixel in edge]
    key = tuple(round(median(pixel[channel] for pixel in samples)) for channel in range(3))
    def matches(pixel: tuple[int, int, int, int]) -> bool:
        return pixel[3] >= 250 and color_distance(pixel, key) <= KEY_TOLERANCE
    if not all(sum(matches(pixel) for pixel in edge) / len(edge) >= MIN_BORDER_AGREEMENT
               for edge in edges):
        return None
    return key


def color_distance(pixel: tuple[int, ...], key: tuple[int, int, int]) -> int:
    return max(abs(pixel[channel] - key[channel]) for channel in range(3))


def fill_translucent_patches(
    cut_image: Image.Image, source_image: Image.Image, max_patch_percent: float,
    *, diagnostics: dict[str, int] | None = None,
) -> tuple[int, int]:
    """Repariert nur kleine, eindeutig von der Hintergrundfarbe abweichende Details.

    Die Alpha-Maske allein unterscheidet keine Augen von Arm-/Henkelöffnungen.
    Ein identischer Farbwert ist auch kein Nachweis von Hintergrund (z. B.
    weiße Kleidung), deshalb unklare Masken weder löschen noch deckend machen.
    """
    alpha = cut_image.getchannel("A")
    solid_mask = alpha.point(lambda value: 255 if value >= SOLID_THRESHOLD else 0)
    figure_area = solid_mask.histogram()[255]
    area_limit = figure_area * max_patch_percent / 100
    key = verified_border_key(source_image)
    cut_pixels = cut_image.load()
    source_pixels = source_image.load()
    stats = {"background_like": 0, "ambiguous": 0}
    filled_count = 0
    filled_area = 0

    for patch in find_enclosed_patches(solid_mask):
        if len(patch) > area_limit:
            continue
        original = [source_pixels[x, y] for x, y in patch]
        if key is None or any(pixel[3] < 250 for pixel in original):
            # Keine sichere Farbgrundlage bzw. bereits echte Originaltransparenz.
            stats["ambiguous"] += 1
            continue
        distances = [color_distance(pixel, key) for pixel in original]
        background_share = sum(distance <= KEY_TOLERANCE for distance in distances) / len(patch)
        foreground_share = sum(distance > FOREGROUND_DISTANCE for distance in distances) / len(patch)
        clear_share = sum(cut_pixels[x, y][3] <= OPAQUE_THRESHOLD for x, y in patch) / len(patch)
        if background_share >= MIN_BACKGROUND_AGREEMENT and clear_share >= MIN_BACKGROUND_AGREEMENT:
            # Echte Lücke ist plausibel: der Hintergrund und die Maske stimmen überein.
            # Unverändert lassen, nicht blind auf Alpha 255 setzen.
            stats["background_like"] += 1
            continue
        if foreground_share < MIN_FOREGROUND_AGREEMENT:
            stats["ambiguous"] += 1
            continue

        # Nur die nachweislich abweichenden Pixel restaurieren; ein kleiner
        # Hintergrundrand der Komponente darf nicht mit aufgefüllt werden.
        restored_area = 0
        for (x, y), pixel, distance in zip(patch, original, distances):
            if distance > FOREGROUND_DISTANCE:
                red, green, blue, original_alpha = pixel
                cut_pixels[x, y] = (red, green, blue, original_alpha)
                restored_area += 1
        filled_count += 1
        filled_area += restored_area

    if diagnostics is not None:
        diagnostics.update(stats)
    return filled_count, filled_area


def count_opaque_key_patches(cut_image: Image.Image, source_image: Image.Image) -> int:
    """Nur QA: key-farbige, bereits deckende Innenflächen nicht automatisch löschen."""
    key = verified_border_key(source_image)
    if key is None:
        return 0
    masks = [
        channel.point(lambda value, expected=expected: 255 if abs(value - expected) <= KEY_TOLERANCE else 0)
        for channel, expected in zip(source_image.convert("RGB").split(), key)
    ]
    key_mask = ImageChops.multiply(ImageChops.multiply(masks[0], masks[1]), masks[2])
    alpha = cut_image.getchannel("A")
    pixels = alpha.load()
    solid_area = sum(alpha.histogram()[SOLID_THRESHOLD:])
    minimum_area = max(16, round(solid_area * 0.0003))
    return sum(
        1 for patch in find_enclosed_patches(ImageOps.invert(key_mask))
        if len(patch) >= minimum_area
        and sum(pixels[x, y] >= SOLID_THRESHOLD for x, y in patch) / len(patch) >= MIN_BORDER_AGREEMENT
    )

def cached_cpu_session():
    """Only reuse the installed u2net ONNX model. Never invoke a downloader."""
    home = Path(os.environ.get("U2NET_HOME") or Path.home() / ".u2net").expanduser()
    model = home / "u2net.onnx"
    if not model.is_file() or model.stat().st_size == 0:
        raise FileNotFoundError("cached u2net.onnx is unavailable")
    # Override the session's downloader itself, not just its download URL or
    # checksum preferences: a corrupt cache must fail locally in ONNX Runtime.
    from rembg.sessions.u2net import U2netSession
    from onnxruntime import SessionOptions

    class CachedU2netSession(U2netSession):
        @classmethod
        def download_models(cls, *args, **kwargs):
            return str(model)

    return CachedU2netSession(FALLBACK_MODEL, SessionOptions(), providers=["CPUExecutionProvider"])


def cut_out(
    source_path: Path,
    target_path: Path,
    model_name: str,
    trim: bool,
    margin_percent: int,
    keep_holes: bool,
    session=None,
) -> None:
    # Nur die eigentliche Freistellung braucht rembg. Die CPU-Qualitätsprüfung
    # bleibt unabhängig von installierten Modellen testbar.
    from rembg import new_session, remove
    if session is None:
        session = new_session(model_name)

    with Image.open(source_path) as opened:
        source_image = opened.convert("RGBA")
        cut_image = remove(source_image, session=session)

    # Muss vor dem Zuschneiden laufen: danach passen die Koordinaten des
    # Originalbilds nicht mehr auf das freigestellte.
    diagnostics: dict[str, int] = {}
    if keep_holes:
        filled_count = 0
        filled_area = 0
    else:
        filled_count, filled_area = fill_translucent_patches(
            cut_image, source_image, MAX_PATCH_PERCENT, diagnostics=diagnostics,
        )
    opaque_key_patches = count_opaque_key_patches(cut_image, source_image)
    # Detektieren, niemals Streifen oder frei stehende Motive automatisch abschneiden.
    alpha_before_trim = cut_image.getchannel("A")
    width, height = cut_image.size
    touches_edge = any(
        alpha_before_trim.crop(box).getextrema()[1] >= SOLID_THRESHOLD
        for box in ((0, 0, width, 1), (0, height-1, width, height),
                    (0, 0, 1, height), (width-1, 0, width, height))
    )

    if trim:
        cut_image = trim_to_content(cut_image, margin_percent)

    target_path.parent.mkdir(parents=True, exist_ok=True)
    cut_image.save(target_path, "PNG", optimize=True)

    alpha_histogram = cut_image.getchannel("A").histogram()
    opaque_pixels = sum(alpha_histogram[OPAQUE_THRESHOLD + 1 :])
    coverage = opaque_pixels / (cut_image.width * cut_image.height) * 100

    if keep_holes:
        patch_report = "Ausfälle unangetastet"
    elif filled_count == 0:
        patch_report = "keine eindeutig reparierbaren Ausfälle"
    else:
        patch_share = filled_area / opaque_pixels * 100 if opaque_pixels > 0 else 0
        patch_report = f"{filled_count} Ausfälle gefüllt ({filled_area} px, {patch_share:.2f}% der Figur)"

    print(
        f"  {source_path.name} -> {target_path} "
        f"({cut_image.width}x{cut_image.height}, {coverage:.0f}% Figur, {patch_report})"
    )

    if diagnostics.get("background_like"):
        print(f"  QA: {diagnostics['background_like']} hintergrundähnliche Innenlücken unangetastet.")
    if diagnostics.get("ambiguous"):
        print(f"  WARNUNG: {diagnostics['ambiguous']} mehrdeutige Innenflächen nicht verändert — Sichtprüfung.")
    if opaque_key_patches:
        print(f"  WARNUNG: {opaque_key_patches} deckende, hintergrundfarbige Innenflächen — "
              "helle Figurdetails oder Freistellungsreste? Sichtprüfung, keine automatische Löschung.")
    if touches_edge:
        print("  WARNUNG: deckende Pixel am Bildrand — Motiv oder Streifen vollständig prüfen.")
    if coverage < 5:
        print("  WARNUNG: fast nichts übrig — Hintergrundfarbe zu nah an der Figur?")
    if coverage > 95:
        print("  WARNUNG: fast nichts entfernt — hatte das Bild überhaupt einen flachen Hintergrund?")
    # Runde, glänzende Dinge macht das Anime-Modell als Ganzes durchscheinend; die Flächenzahl oben bleibt dabei unauffällig.
    if sum(alpha_histogram[SOLID_THRESHOLD:]) < opaque_pixels / 2:
        print(f"  WARNUNG: Figur ist größtenteils durchscheinend — mit --model {FALLBACK_MODEL} wiederholen.")


def opaque_interior_problem(image: Image.Image) -> str | None:
    """Opt-in quality gate for a deliberately opaque object, never glass/fog.

    No pixels are modified. A thin object can have no eroded interior; in
    that case require a genuinely solid pixel but don't judge its edges.
    """
    import numpy as np
    from scipy.ndimage import distance_transform_edt

    if "A" not in image.getbands():
        return "missing alpha channel"
    alpha = np.asarray(image.getchannel("A"))
    peak = int(alpha.max())
    if peak < 230:
        return f"no solid pixels (max alpha {peak}/255)"
    # Exclude feathered contours and true holes from the interior statistic.
    support = alpha >= 32
    solid_share = np.count_nonzero(alpha >= 230) / np.count_nonzero(support)
    if solid_share < 0.02:
        return f"too few solid pixels ({100*solid_share:.1f}% of visible motif)"
    radius = max(2, round(min(image.size) * 0.01))
    distance = distance_transform_edt(np.pad(support, 1, constant_values=False))[1:-1, 1:-1]
    core = alpha[distance > radius]
    if core.size < max(64, round(np.count_nonzero(support) * 0.005)):
        return None
    median_alpha = float(np.median(core))
    low_share = float(np.mean(core < 230))
    if median_alpha < 245 or low_share > 0.05:
        return f"opaque interior: median alpha {median_alpha:.0f}/255, {100*low_share:.1f}% below 230"
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("sources", nargs="+", type=Path, help="Rohbilder mit flachem Hintergrund")
    parser.add_argument("--out", type=Path, help="Zieldatei (nur bei genau einer Quelle)")
    parser.add_argument("--out-dir", type=Path, help="Zielordner, Dateiname bleibt")
    parser.add_argument("--model", default=None, help=f"rembg-Modell (Standard: {DEFAULT_MODEL})")
    parser.add_argument("--trim", action="store_true", help="auf den sichtbaren Inhalt zuschneiden")
    parser.add_argument("--margin", type=int, default=4, help="Rand beim Zuschneiden in %% (Standard: 4)")
    parser.add_argument(
        "--keep-holes",
        action="store_true",
        help="durchscheinende Innenflächen so lassen, wie rembg sie liefert (z. B. bei einem Henkel)",
    )
    parser.add_argument("--check-opaque", action="store_true",
        help="Nur Deckkraftprüfung eines fertig freigestellten, bewusst opaken Motivs; kein Render/Freistellen")
    parser.add_argument("--cached-cpu", action="store_true",
        help="Nur bereits lokal vorhandenes u2net.onnx auf CPU nutzen; kein Download")
    arguments = parser.parse_args()
    if arguments.cached_cpu and (arguments.check_opaque or arguments.model not in (None, FALLBACK_MODEL)):
        parser.error("--cached-cpu ist ausschließlich eine lokale u2net-Freistellung")
    arguments.model = arguments.model or (FALLBACK_MODEL if arguments.cached_cpu else DEFAULT_MODEL)

    if arguments.check_opaque:
        if len(arguments.sources) != 1 or arguments.out is not None or arguments.out_dir is not None:
            parser.error("--check-opaque braucht genau ein Bild ohne Ausgabeoptionen")
        with Image.open(arguments.sources[0]) as image:
            problem = opaque_interior_problem(image)
        if problem:
            print(problem)
            return 3
        print("opaque interior: OK")
        return 0

    if arguments.out is None and arguments.out_dir is None:
        parser.error("--out oder --out-dir angeben")
    if arguments.out is not None and len(arguments.sources) > 1:
        parser.error("--out geht nur mit genau einer Quelle, sonst --out-dir nutzen")

    session = None
    if arguments.cached_cpu:
        try:
            session = cached_cpu_session()
        except Exception:
            print("  Cached CPU u2net konnte nicht geladen werden; kein Download.", file=sys.stderr)
            return 1
    print(f"Modell: {arguments.model}")

    for source_path in arguments.sources:
        if not source_path.is_file():
            print(f"  FEHLT: {source_path}", file=sys.stderr)
            return 1

        if arguments.out is not None:
            target_path = arguments.out
        else:
            target_path = arguments.out_dir / f"{source_path.stem}.png"

        cut_out(
            source_path,
            target_path,
            arguments.model,
            arguments.trim,
            arguments.margin,
            arguments.keep_holes,
            session=session,
        )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
