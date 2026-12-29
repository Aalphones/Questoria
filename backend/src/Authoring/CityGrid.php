<?php

declare(strict_types=1);

namespace App\Authoring;

/**
 * Geometrie der Stadt in Rasterfeldern, wie `frontend/src/app/services/city.rules.ts`. Eine Fläche ist
 * `{x, y, columns, rows}`. Gerechnet wird über Kanten statt über einzelne Felder, damit große Flächen nichts kosten.
 */
final class CityGrid
{
    public static function overlaps(array $first, array $second): bool
    {
        return $first['x'] < $second['x'] + $second['columns'] && $second['x'] < $first['x'] + $first['columns']
            && $first['y'] < $second['y'] + $second['rows'] && $second['y'] < $first['y'] + $first['rows'];
    }

    public static function contains(array $outer, array $inner): bool
    {
        return $inner['x'] >= $outer['x'] && $inner['x'] + $inner['columns'] <= $outer['x'] + $outer['columns']
            && $inner['y'] >= $outer['y'] && $inner['y'] + $inner['rows'] <= $outer['y'] + $outer['rows'];
    }

    /** Mindestens eine Kante gemeinsam, eine Ecke genügt nicht. */
    public static function touches(array $first, array $second): bool
    {
        $wide = ['x' => $first['x'] - 1, 'columns' => $first['columns'] + 2] + $first;
        $tall = ['y' => $first['y'] - 1, 'rows' => $first['rows'] + 2] + $first;

        return self::overlaps($wide, $second) || self::overlaps($tall, $second);
    }

    /**
     * Warum auf der Fläche nichts entstehen darf, am ersten Feld zeilenweise. Den Rand des Rasters prüft der Aufrufer.
     *
     * @param list<array> $water
     * @param list<array> $districts Viertel, `isOpen` ergänzt
     * @return array{reason: string, x: int, y: int, district: ?string}|null
     */
    public static function ground(array $area, array $water, array $districts, array $rocks = []): ?array
    {
        $rock = array_find($rocks, static fn (array $rock): bool => self::overlaps($area, $rock));
        if ($rock !== null) {
            return ['reason' => 'rock', 'x' => max($area['x'], $rock['x']), 'y' => max($area['y'], $rock['y']), 'district' => null];
        }
        $near = static fn (array $other): bool => self::overlaps($area, $other);
        $water = array_filter($water, $near);
        $districts = array_filter($districts, $near);
        foreach (self::cuts([...$water, ...$districts, $area], 'y', 'rows') as $y) {
            if ($y < $area['y'] || $y >= $area['y'] + $area['rows']) {
                continue;
            }
            foreach (self::cuts([...$water, ...$districts, $area], 'x', 'columns') as $x) {
                if ($x < $area['x'] || $x >= $area['x'] + $area['columns']) {
                    continue;
                }
                $cell = ['x' => $x, 'y' => $y, 'columns' => 1, 'rows' => 1];
                $isHere = static fn (array $other): bool => self::overlaps($cell, $other);
                $district = array_find($districts, $isHere);
                $reason = match (true) {
                    array_any($water, $isHere) => 'water',
                    $district === null => 'outside',
                    !$district['isOpen'] => 'closed_district',
                    default => null,
                };
                if ($reason !== null) {
                    return ['reason' => $reason, 'x' => $x, 'y' => $y, 'district' => $district['name'] ?? null];
                }
            }
        }
        return null;
    }

    /**
     * Erstes Feld, an dem die Flächen auseinanderfallen oder ein Loch lassen.
     *
     * @param non-empty-list<array> $areas
     * @return array{x: int, y: int, isHole: bool}|null
     */
    public static function gap(array $areas): ?array
    {
        $columns = self::cuts($areas, 'x', 'columns');
        $rows = self::cuts($areas, 'y', 'rows');
        $columnAt = array_flip($columns);
        $rowAt = array_flip($rows);
        // Ein freier Rand ringsum verbindet alles, was außen liegt. Das Raster zählt deshalb ab 1.
        $width = count($columns) + 1;
        $height = count($rows) + 1;
        $isFilled = array_fill(0, $width * $height, false);
        foreach ($areas as $area) {
            for ($row = $rowAt[$area['y']]; $row < $rowAt[$area['y'] + $area['rows']]; $row++) {
                for ($column = $columnAt[$area['x']]; $column < $columnAt[$area['x'] + $area['columns']]; $column++) {
                    $isFilled[($row + 1) * $width + $column + 1] = true;
                }
            }
        }
        $seen = [];
        foreach ([0, array_search(true, $isFilled, true)] as $start) {
            $seen[$start] = true;
            $open = [$start];
            while ($open) {
                $cell = array_pop($open);
                $column = $cell % $width;
                foreach ([[$cell - 1, $column > 0], [$cell + 1, $column < $width - 1], [$cell - $width, true], [$cell + $width, true]] as [$next, $isInRow]) {
                    if ($isInRow && !isset($seen[$next]) && ($isFilled[$next] ?? null) === $isFilled[$start]) {
                        $seen[$next] = true;
                        $open[] = $next;
                    }
                }
            }
        }
        foreach ($isFilled as $cell => $isArea) {
            if (!isset($seen[$cell])) {
                return ['x' => $columns[$cell % $width - 1], 'y' => $rows[intdiv($cell, $width) - 1], 'isHole' => !$isArea];
            }
        }
        return null;
    }

    /** @return list<int> Alle Kanten einer Richtung, aufsteigend und je einmal */
    private static function cuts(array $areas, string $start, string $length): array
    {
        $cuts = [];
        foreach ($areas as $area) {
            $cuts[$area[$start]] = true;
            $cuts[$area[$start] + $area[$length]] = true;
        }
        ksort($cuts);

        return array_keys($cuts);
    }
}
