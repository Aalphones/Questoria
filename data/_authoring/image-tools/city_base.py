"""Bodenanker eines Stadt-Sprites: wo die Grundfläche im Bild liegt.

Die Stadt ist eine 2:1-Projektion. Von der vorderen Ecke F läuft die linke Kante
über `columns` Felder nach links oben zur Ecke L, die rechte über `rows` Felder
nach rechts oben zur Ecke R. Die drei Punkte kommen in Pixeln des Rohbilds aus den
Einstellungen oder werden aus der Unterkante vorgeschlagen. Beide durchlaufen
dieselbe Vorprüfung: Ein Vorschlag, der sie nicht besteht, wird nie benutzt.
"""

from __future__ import annotations

import math

import numpy as np

Point = tuple[float, float]
Corners = tuple[Point, Point, Point]

# Neigung jeder Bodenkante gegen die Waagerechte, und wie weit sie abweichen darf.
EDGE_ANGLE = math.degrees(math.atan(0.5))
ANGLE_TOLERANCE = 3.0
# So weit darf das Längenverhältnis der beiden Kanten von Spalten zu Zeilen abweichen.
RATIO_TOLERANCE = 0.12
# Vorschlag: Abstand der Unterkante zur erwarteten Linie und kleinste überbrückte Lücke, als Anteil der Motivbreite.
FIT_TOLERANCE = 0.015
FIT_MINIMUM_PIXELS = 4.0
GAP_SHARE = 0.06
# Ein Vorschlag, der schmaler ist als dieser Anteil des Motivs, hat nur eine Spitze gefunden.
PROPOSAL_MINIMUM_WIDTH = 0.5
# Grenzen, die auch das Content-Schema kennt.
BASE_RANGE = (-2.0, 3.0)


def propose_corners(foreground: np.ndarray) -> Corners:
    """Vordere Ecke ist der tiefste Punkt; von dort folgt jede Seite der Unterkante, solange sie 1:2 steigt."""
    height, width = foreground.shape
    present = foreground.any(axis=0)
    lowest = np.where(present, height - 1 - np.argmax(foreground[::-1], axis=0), -1)
    columns = np.flatnonzero(present)
    motif_width = int(columns[-1] - columns[0] + 1)
    bottom = int(lowest.max())
    front_x = int(np.median(np.flatnonzero(lowest >= bottom - 1)))
    tolerance = max(FIT_MINIMUM_PIXELS, FIT_TOLERANCE * motif_width)
    gap = GAP_SHARE * motif_width

    def walk(step: int) -> Point:
        end = front_x
        column = front_x + step
        while 0 <= column < width and abs(column - end) <= gap:
            expected = bottom - abs(column - front_x) * 0.5
            if present[column] and abs(lowest[column] - expected) <= tolerance:
                end = column
            column += step
        return float(end), float(lowest[end])

    left, right = walk(-1), walk(1)
    if right[0] - left[0] < PROPOSAL_MINIMUM_WIDTH * motif_width:
        raise ValueError(
            "Unterkante zeigt keine Grundfläche in 2:1-Projektion. Die drei Bodenpunkte unter \"base\" angeben."
        )
    return left, (float(front_x), float(bottom)), right


def check_corners(corners: Corners, columns: int, rows: int) -> None:
    left, front, right = corners
    if not left[0] < front[0] < right[0]:
        raise ValueError("Bodenpunkte vertauscht: erwartet links, vorn, rechts mit steigendem x")
    for side, corner in (("linke", left), ("rechte", right)):
        angle = math.degrees(math.atan2(front[1] - corner[1], abs(front[0] - corner[0])))
        if abs(angle - EDGE_ANGLE) > ANGLE_TOLERANCE:
            raise ValueError(
                f"{side} Bodenkante hat {angle:.1f}° statt {EDGE_ANGLE:.1f}° ± {ANGLE_TOLERANCE:.0f}° der 2:1-Projektion"
            )
    ratio = (front[0] - left[0]) / (right[0] - front[0])
    if abs(ratio / (columns / rows) - 1) > RATIO_TOLERANCE:
        raise ValueError(
            f"Seitenverhältnis passt nicht zu {columns}×{rows} Feldern: Kanten stehen {ratio:.2f} zu 1"
        )


def widen(corners: Corners, share: float) -> Corners:
    """Füllt das Motiv nur den Anteil `share` der Grundfläche, wächst die Raute um ihre Mitte."""
    left, front, right = corners
    center = ((left[0] + right[0]) / 2, (left[1] + right[1]) / 2)

    def scaled(point: Point) -> Point:
        return center[0] + (point[0] - center[0]) / share, center[1] + (point[1] - center[1]) / share

    return scaled(left), scaled(front), scaled(right)


def sprite_base(corners: Corners, box: tuple[int, int, int, int]) -> dict[str, float]:
    """Die Werte für den Content: Anteile des beschnittenen Bilds `box`."""
    left, front, right = corners
    width = box[2] - box[0]
    height = box[3] - box[1]
    base = {
        "left": round((left[0] - box[0]) / width, 4),
        "right": round((right[0] - box[0]) / width, 4),
        "front": round((front[1] - box[1]) / height, 4),
    }
    if not all(BASE_RANGE[0] <= value <= BASE_RANGE[1] for value in base.values()):
        raise ValueError(f"Bodenanker liegt außerhalb von {BASE_RANGE[0]:.0f} bis {BASE_RANGE[1]:.0f}: {base}")
    return base
