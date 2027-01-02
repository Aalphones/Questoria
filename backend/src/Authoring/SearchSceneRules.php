<?php

declare(strict_types=1);

namespace App\Authoring;

/** A bounded authored search scene. All geometry is in registered image percent. */
final class SearchSceneRules
{
    private const EPSILON = 0.000001;
    private const GAP = 2.0;

    public static function check(array $config, string $path): void
    {
        if (!isset($config['wimmel'])) {
            return;
        }
        $scene = $config['wimmel'];
        $scenePath = "$path/wimmel";
        $viewport = ($scene['viewport'] ?? false) === true;
        $targets = $config['targets'] ?? null;
        if (!is_array($targets) || !array_is_list($targets) || count($targets) < 1 || count($targets) > 32) {
            throw new DraftError('invalid_count', "$path/targets", hint: 'Wimmelbilder benötigen 1–32 konkret registrierte Suchobjekte.');
        }
        $pool = [];
        $art = 0;
        foreach ($targets as $i => $target) {
            $targetPath = "$path/targets/$i";
            $id = $target['id'] ?? null;
            if (!is_string($id) || $id === '' || !isset($target['layer'])) {
                throw new DraftError('missing_value', "$targetPath/layer", hint: 'Suchobjekt-ID und freigestellte eigene Ebene angeben.');
            }
            if (isset($pool[$id])) {
                throw new DraftError('duplicate', "$targetPath/id");
            }
            $layer = $target['layer'];
            if (($target['shape'] ?? null) !== 'rectangle' || !isset($target['width'], $target['height']) || $target['width'] < 1 || $target['height'] < 1 || !self::raster($layer['sprite'] ?? null)
                || isset($target['motion']) || isset($target['polygon']) || abs($target['x'] - $layer['x']) > self::EPSILON || abs($target['y'] - $layer['y']) > self::EPSILON) {
                throw new DraftError('invalid_value', $targetPath, hint: 'Wimmelobjekt mit zentriertem Trefferrechteck und exakt registrierter Sprite-Mitte; Bewegung nur in Wimmel-Layouts.');
            }
            if ($viewport && ($target['width'] < 14 || $target['height'] < 22)) {
                throw new DraftError('invalid_value', $targetPath, hint: 'Mindestens 14×22 Bühnenprozent als berührbare Treffermitte – Bildmotiv darf kleiner sein.');
            }
            $art += 1 + count($layer['frames'] ?? []);
            $pool[$id] = ['w' => max($target['width'], $layer['width']), 'h' => max($target['height'], $layer['height']), 'required' => ($target['required'] ?? true) !== false];
        }
        $covers = [];
        $decorIds = [];
        $layers = $scene['layers'] ?? [];
        if (!is_array($layers) || !array_is_list($layers) || count($layers) > 24) {
            throw new DraftError('invalid_count', "$scenePath/layers");
        }
        foreach ($layers as $i => $layer) {
            $layerPath = "$scenePath/layers/$i";
            if (isset($decorIds[$layer['id']]) || isset($pool[$layer['id']])) {
                throw new DraftError('duplicate', "$layerPath/id");
            }
            $decorIds[$layer['id']] = true;
            $rect = self::rect($layer['x'], $layer['y'], $layer['width'], $layer['height']);
            SceneViewportRules::layer($layer, $viewport, false, $layerPath);
            $art += 1 + count($layer['frames'] ?? []);
            if (!self::raster($layer['sprite'] ?? null) || $layer['z'] === 0 || ($layer['z'] > 0 && isset($layer['motion_id']))) {
                throw new DraftError('invalid_value', "$layerPath/z", hint: 'Dekor vor oder hinter Suchobjekten; positiver Deckungspunkt bleibt geometrisch fest.');
            }
            if ($layer['z'] > 0) {
                $covers[$layer['id']] = $rect;
            }
        }
        if ($art > 144) {
            throw new DraftError('invalid_count', $scenePath, hint: 'Höchstens 144 referenzierte Sprite-Dateien einschließlich aller Einzelbilder.');
        }
        $layouts = $scene['layouts'] ?? [];
        if (!is_array($layouts) || !array_is_list($layouts) || count($layouts) < 2 || count($layouts) > 24) {
            throw new DraftError('invalid_count', "$scenePath/layouts", hint: 'Mindestens zwei tatsächlich unterschiedliche Layouts angeben.');
        }
        $aspect = $viewport ? 1.0 : (float) ($config['image_aspect'] ?? 1);
        $layoutIds = [];
        $signatures = [];
        foreach ($layouts as $i => $layout) {
            $layoutPath = "$scenePath/layouts/$i";
            if (isset($layoutIds[$layout['id']])) {
                throw new DraftError('duplicate', "$layoutPath/id");
            }
            $layoutIds[$layout['id']] = true;
            $placements = $layout['placements'];
            if (count($placements) < 1 || count($placements) > 12) {
                throw new DraftError('invalid_count', "$layoutPath/placements");
            }
            $placed = [];
            $sweeps = [];
            $signature = [];
            $required = 0;
            foreach ($placements as $j => $placement) {
                $placementPath = "$layoutPath/placements/$j";
                $id = $placement['target_id'];
                if (!isset($pool[$id])) {
                    throw new DraftError('missing_reference', "$placementPath/target_id");
                }
                if (isset($placed[$id])) {
                    throw new DraftError('duplicate', "$placementPath/target_id");
                }
                $placed[$id] = true;
                $target = $pool[$id];
                $required += (int) $target['required'];
                $signature[$id] = [round((float) $placement['x'], 6), round((float) $placement['y'], 6)];
                $visible = self::visibleSweeps($placement, $target, $covers, $aspect, $placementPath);
                foreach ($visible as $rect) {
                    if (!self::inside($rect)) {
                        throw new DraftError('out_of_bounds', $placementPath, hint: 'Sichtbares Suchobjekt einschließlich aller Bewegungswege vollständig im Bild halten.');
                    }
                    foreach ($covers as $cover) {
                        if (self::overlap($rect, $cover)) {
                            throw new DraftError('invalid_value', $placementPath, hint: 'Sichtbarer Bewegungsweg überdeckt Vordergrund; Deckungsphase ausdrücklich registrieren.');
                        }
                    }
                    foreach ($sweeps as $other) {
                        if (self::overlap($rect, $other, self::GAP)) {
                            throw new DraftError('invalid_value', $placementPath, hint: 'Sichtbare Suchobjekte und ihre Bewegungswege bleiben mindestens 2 Bildprozent auseinander.');
                        }
                    }
                }
                array_push($sweeps, ...$visible);
            }
            if ((($config['mode'] ?? 'search') !== 'explore' && $required < 1) || (isset($config['find_count']) && (!is_int($config['find_count']) || $config['find_count'] > $required))) {
                throw new DraftError('invalid_count', "$layoutPath/placements", hint: 'Jedes Layout enthält genügend Pflichtziele für den tatsächlichen Suchauftrag.');
            }
            ksort($signature);
            $key = json_encode($signature, JSON_THROW_ON_ERROR);
            if (isset($signatures[$key])) {
                throw new DraftError('duplicate', $layoutPath, hint: 'Layout-ID allein ändert keine tatsächlichen Positionen.');
            }
            $signatures[$key] = true;
        }
    }

    /** @return list<array{0:float,1:float,2:float,3:float}> */
    private static function visibleSweeps(array $placement, array $target, array $covers, float $aspect, string $path): array
    {
        $start = self::rect($placement['x'], $placement['y'], $target['w'], $target['h']);
        $visible = [$start];
        if (!isset($placement['cycle'])) {
            return $visible;
        }
        $cycle = $placement['cycle'];
        $last = count($cycle) - 1;
        if ($last < 2 || $last > 11) {
            throw new DraftError('invalid_count', "$path/cycle");
        }
        $previous = $placement;
        $before = $start;
        $previousHidden = false;
        $duration = 0;
        $visibleDuration = 0;
        foreach ($cycle as $i => $phase) {
            $phasePath = "$path/cycle/$i";
            $ms = $phase['duration_ms'];
            $hidden = ($phase['hidden'] ?? false) === true;
            if ($ms < 1400 || $ms > 6000 || ($hidden && ($ms > 3000 || $i === 0 || $i === $last || $previousHidden))) {
                throw new DraftError('invalid_value', $phasePath, hint: 'Ruhige Suchphasen 1,4–6 Sekunden; einzelne Deckungsphase höchstens 3 Sekunden, nicht am Anfang/Ende.');
            }
            $duration += $ms;
            $after = self::rect($phase['x'], $phase['y'], $target['w'], $target['h']);
            if ($hidden) {
                $cover = $covers[$phase['cover_id'] ?? ''] ?? null;
                if ($cover === null || !self::oppositeSides($before, $after, $cover)) {
                    throw new DraftError('invalid_value', "$phasePath/cover_id", hint: 'Verbergen beginnt und endet neben gegenüberliegenden realen Vordergrundkanten.');
                }
            } else {
                if (isset($phase['cover_id']) || hypot($phase['x'] - $previous['x'], ($phase['y'] - $previous['y']) / $aspect) > 18 * $ms / 1000 + self::EPSILON) {
                    throw new DraftError('invalid_value', $phasePath, hint: 'Sichtbarer Weg ohne Deckungs-ID, höchstens 18 Prozent Bildbreite pro Sekunde.');
                }
                $visibleDuration += $ms;
                $visible[] = [min($before[0], $after[0]), min($before[1], $after[1]), max($before[2], $after[2]), max($before[3], $after[3])];
            }
            $before = $after;
            $previous = $phase;
            $previousHidden = $hidden;
        }
        if ($duration > 30000 || $visibleDuration < 3000 || $visibleDuration / $duration < .55
            || abs($previous['x'] - $placement['x']) > self::EPSILON || abs($previous['y'] - $placement['y']) > self::EPSILON) {
            throw new DraftError('invalid_value', "$path/cycle", hint: 'Geschlossener Loop bis 30 Sekunden, mindestens 3 Sekunden und 55 Prozent sichtbar.');
        }
        return $visible;
    }

    private static function rect(float $x, float $y, float $w, float $h): array
    {
        return [$x - $w / 2, $y - $h / 2, $x + $w / 2, $y + $h / 2];
    }

    private static function inside(array $r): bool
    {
        return $r[0] >= 0 && $r[1] >= 0 && $r[2] <= 100 && $r[3] <= 100;
    }

    private static function overlap(array $a, array $b, float $gap = 0): bool
    {
        return $a[0] < $b[2] + $gap && $b[0] < $a[2] + $gap
            && $a[1] < $b[3] + $gap && $b[1] < $a[3] + $gap;
    }

    /** True when both hidden endpoints are beside opposing edges of one actual cover. */
    private static function oppositeSides(array $a, array $b, array $c): bool
    {
        return (self::beside($a, $c, 'left') && self::beside($b, $c, 'right'))
            || (self::beside($a, $c, 'right') && self::beside($b, $c, 'left'))
            || (self::beside($a, $c, 'top') && self::beside($b, $c, 'bottom'))
            || (self::beside($a, $c, 'bottom') && self::beside($b, $c, 'top'));
    }

    private static function beside(array $r, array $c, string $side): bool
    {
        $vertical = min($r[3], $c[3]) - max($r[1], $c[1]) > 0;
        $horizontal = min($r[2], $c[2]) - max($r[0], $c[0]) > 0;
        [$distance, $projected] = match ($side) {
            'left' => [$c[0] - $r[2], $vertical],
            'right' => [$r[0] - $c[2], $vertical],
            'top' => [$c[1] - $r[3], $horizontal],
            'bottom' => [$r[1] - $c[3], $horizontal],
        };
        return $projected && $distance >= 0 && $distance <= self::GAP;
    }

    private static function raster(mixed $value): bool
    {
        return is_string($value) && !str_contains($value, '..') && preg_match('/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(png|webp|jpe?g|avif)$/iD', $value) === 1;
    }

    private static function percentage(mixed $n): bool
    {
        return (is_int($n) || is_float($n)) && is_finite((float) $n) && $n >= 0 && $n <= 100;
    }

    public static function validReplay(mixed $value): bool
    {
        // The browser stores searchSceneState as a JSON string (including in
        // queued old journals). Decode only its bounded wire format; preserve
        // the previously accepted decoded shape and all geometric checks.
        if (is_string($value)) {
            if (strlen($value) > 8192) {
                return false;
            }
            $decoded = json_decode($value, false, 8);
            if (!is_object($decoded) || !is_object($decoded->caught ?? null)) {
                return false;
            }
            $value = (array) $decoded;
            $value['caught'] = array_map(static fn (mixed $point): mixed => is_object($point) ? (array) $point : $point, (array) $decoded->caught);
        }
        if (!is_array($value) || count($value) !== 3 || !is_int($value['clock_ms'] ?? null) || $value['clock_ms'] < 0 || $value['clock_ms'] > 86400000
            || !is_bool($value['calm'] ?? null) || !is_array($value['caught'] ?? null) || count($value['caught']) > 32) {
            return false;
        }
        foreach ($value['caught'] as $index => $point) {
            if (!is_int($index) || $index < 0 || $index > 31 || !is_array($point) || count($point) !== 2
                || !self::percentage($point['x'] ?? null) || !self::percentage($point['y'] ?? null)) {
                return false;
            }
        }
        return true;
    }
}
