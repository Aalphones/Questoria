<?php

declare(strict_types=1);

namespace App\Authoring;

/** Only authoring validation. The browser owns all driving physics. */
final class RallyRules
{
    private static function sub(array $a, array $b): array
    {
        return ['x' => $a['x'] - $b['x'], 'y' => $a['y'] - $b['y']];
    }

    private static function dot(array $a, array $b): float
    {
        return $a['x'] * $b['x'] + $a['y'] * $b['y'];
    }

    private static function cross(array $a, array $b): float
    {
        return $a['x'] * $b['y'] - $a['y'] * $b['x'];
    }

    private static function distance(array $a, array $b): float
    {
        return hypot($a['x'] - $b['x'], $a['y'] - $b['y']);
    }

    private static function segmentDistance(array $p, array $a, array $b): float
    {
        $d = self::sub($b, $a);
        $t = max(0, min(1, self::dot(self::sub($p, $a), $d) / self::dot($d, $d)));

        return self::distance($p, ['x' => $a['x'] + $d['x'] * $t, 'y' => $a['y'] + $d['y'] * $t]);
    }

    private static function intersects(array $a, array $b, array $c, array $d): bool
    {
        $ab = self::sub($b, $a);
        $cd = self::sub($d, $c);
        $ac = self::sub($c, $a);
        $den = self::cross($ab, $cd);
        if (abs($den) < 1e-8) {
            return false;
        }
        $t = self::cross($ac, $cd) / $den;
        $u = self::cross($ac, $ab) / $den;

        return $t >= 0 && $t <= 1 && $u >= 0 && $u <= 1;
    }

    private static function fits(array $c, array $p, float $margin = 0): bool
    {
        return $p['x'] >= $margin && $p['x'] <= $c['width'] - $margin
            && $p['y'] >= $margin && $p['y'] <= $c['height'] - $margin;
    }

    private static function trackDistance(array $points, array $p): float
    {
        $distances = [];
        foreach ($points as $i => $a) {
            $distances[] = self::segmentDistance($p, $a, $points[($i + 1) % count($points)]);
        }

        return min($distances);
    }

    public static function check(array $config, string $path): void
    {
        $road = $config['road_width'];
        $points = $config['waypoints'];
        $n = count($points);
        $total = 0;
        $gates = [];
        if (($config['mode'] === 'race') !== ($config['opponents'] > 0) || trim($config['title']) === '') {
            throw new DraftError('invalid_value', "$path/mode", hint: 'Nur Rennen mit Gegnern; Titel nicht leer.');
        }
        VariantRules::unique($config['vehicles'], 'id', "$path/vehicles");
        foreach ($config['vehicles'] as $i => $vehicle) {
            if (trim($vehicle['name']) === '') {
                throw new DraftError('invalid_value', "$path/vehicles/$i/name");
            }
        }
        foreach ($points as $i => $a) {
            $b = $points[($i + 1) % $n];
            $c = $points[($i + 2) % $n];
            $length = self::distance($a, $b);
            if (!self::fits($config, $a, $road / 2 + 3) || $length < max(14, $road + 6)) {
                throw new DraftError('invalid_position', "$path/waypoints/$i", hint: 'Spurbreite und Rand freihalten, Segmente mindestens 14 m lang.');
            }
            $turn = self::distance($b, $c);
            if ($turn === 0.0 || self::dot(self::sub($b, $a), self::sub($c, $b)) / ($length * $turn) < -.68) {
                throw new DraftError('invalid_position', "$path/waypoints/$i", hint: 'Keine scharfe Kehrtwende oder doppelten Punkte.');
            }
            $total += $length;
            $gates[] = ['x' => ($a['x'] + $b['x']) / 2, 'y' => ($a['y'] + $b['y']) / 2];
            for ($j = $i + 2; $j < $n; ++$j) {
                if ($i === 0 && $j === $n - 1) {
                    continue;
                }
                $d = $points[$j];
                $e = $points[($j + 1) % $n];
                if (self::distance($d, $e) === 0.0 || self::intersects($a, $b, $d, $e) || min(
                    self::segmentDistance($a, $d, $e),
                    self::segmentDistance($b, $d, $e),
                    self::segmentDistance($d, $a, $b),
                    self::segmentDistance($e, $a, $b),
                ) < $road + 2) {
                    throw new DraftError('invalid_position', "$path/waypoints/$j", hint: 'Keine sich kreuzenden/überlappenden Spuren; seitlich Platz lassen.');
                }
            }
        }
        $slowest = min(array_column($config['vehicles'], 'speed'));
        if ($total * $config['laps'] / $slowest > $config['time_limit'] - 3
            || ($config['target_ms'] ?? 0) > $config['time_limit'] * 1000) {
            throw new DraftError('unreachable_goal', "$path/time_limit", hint: 'Zeitlimit muss mindestens für das langsamste Auto reichen.');
        }
        foreach ($config['obstacles'] ?? [] as $i => $obstacle) {
            $base = "$path/obstacles/$i";
            $radius = $obstacle['radius'];
            if (!self::fits($config, $obstacle) || trim($obstacle['label']) === '' || $radius > min($road / 2 - 1.6, 3)
                || self::trackDistance($points, $obstacle) < $radius + 1.1
                || array_any($gates, static fn (array $g): bool => self::distance($g, $obstacle) < $radius + 3.8)) {
                throw new DraftError('invalid_position', $base, hint: 'Tore, Mittellinie und sichere Route freihalten.');
            }
            if (!isset($obstacle['period']) && (isset($obstacle['active']) || isset($obstacle['phase']))
                || isset($obstacle['period']) && (!isset($obstacle['active']) || $obstacle['active'] > $obstacle['period'] - 30
                    || ($obstacle['phase'] ?? 0) >= $obstacle['period'])) {
                throw new DraftError('invalid_value', "$base/period", hint: 'Bei zyklischem Hindernis Aktivzeit und Phase im Periodenfenster halten.');
            }
        }
        $zones = [];
        foreach ($config['surface_zones'] ?? [] as $i => $zone) {
            $base = "$path/surface_zones/$i";
            if (!self::fits($config, $zone) || $zone['radius'] > min(5, $road / 2)
                || self::trackDistance($points, $zone) > $road / 2 - 1
                || array_any($zones, static fn (array $previous): bool => self::distance($previous, $zone) < $previous['radius'] + $zone['radius'])) {
                throw new DraftError('invalid_position', $base, hint: 'Untergrundzone innerhalb der Fahrbahn platzieren und nicht überlappen lassen.');
            }
            $zones[] = $zone;
        }
        foreach ($config['ramps'] ?? [] as $i => $ramp) {
            if (!self::fits($config, $ramp) || self::trackDistance($points, $ramp) > $road / 2 - 1) {
                throw new DraftError('invalid_position', "$path/ramps/$i", hint: 'Rampe innerhalb der Fahrbahn.');
            }
        }
        foreach ($config['scenery'] ?? [] as $i => $scenery) {
            if (!self::fits($config, $scenery)) {
                throw new DraftError('invalid_position', "$path/scenery/$i");
            }
        }
    }
}
