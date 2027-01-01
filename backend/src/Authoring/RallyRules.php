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
        if (array_key_exists('physics_profile', $config) && ($config['physics_profile'] !== 'rc-rigid-v1' || $config['time_limit'] > 540)) {
            throw new DraftError('invalid_value', "$path/physics_profile", hint: 'RC rigid v1: maximal 540 Sekunden für den vollständigen Eingabe-Replay.');
        }
        if (array_key_exists('background_mode', $config) && ($config['background_mode'] !== 'course' || !is_string($config['background'] ?? null) || trim($config['background']) === '')
            || array_key_exists('background_mirror_x', $config) && (($config['background_mode'] ?? null) !== 'course' || !is_bool($config['background_mirror_x']))) {
            throw new DraftError('invalid_value', "$path/background_mode", hint: 'course verlangt ein vollständiges geometrisch passendes Raster-Hintergrundbild; Spiegelung nur dafür.');
        }
        foreach (['background_base_tiles', 'background_detail_tiles'] as $field) {
            if (!array_key_exists($field, $config)) {
                continue;
            }
            $tiles = $config[$field];
            $invalid = static function () use ($path, $field): never {
                throw new DraftError('invalid_value', "$path/$field", hint: '1–16 geschützte Rasterkacheln partitionieren die vollständige course-Karte lückenlos und überlappungsfrei.');
            };
            if (($config['background_mode'] ?? null) !== 'course' || !is_array($tiles) || !array_is_list($tiles) || count($tiles) < 1 || count($tiles) > 16) {
                $invalid();
            }
            $rects = $ids = [];
            $area = 0.0;
            foreach ($tiles as $tile) {
                if (!is_array($tile) || count($tile) !== 2 || !is_string($tile['asset_id'] ?? null) || strlen($tile['asset_id']) > 255
                    || !preg_match('/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|webp|jpe?g)$/D', $tile['asset_id'])
                    || isset($ids[$tile['asset_id']]) || $tile['asset_id'] === $config['background']
                    || !is_array($tile['rect'] ?? null) || !array_is_list($tile['rect']) || count($tile['rect']) !== 4) {
                    $invalid();
                }
                foreach ($tile['rect'] as $n) {
                    if ((!is_int($n) && !is_float($n)) || !is_finite((float) $n) || $n < 0 || $n > 1) {
                        $invalid();
                    }
                }
                [$x,$y,$w,$h] = $tile['rect'];
                if ($w <= 0 || $h <= 0 || $x + $w > 1 + 1e-8 || $y + $h > 1 + 1e-8) {
                    $invalid();
                }
                foreach ($rects as [$a,$b,$c,$d]) {
                    if (min($x + $w, $a + $c) - max($x, $a) > 1e-8 && min($y + $h, $b + $d) - max($y, $b) > 1e-8) {
                        $invalid();
                    }
                }
                $ids[$tile['asset_id']] = true;
                $rects[] = $tile['rect'];
                $area += $w * $h;
            }
            if (abs($area - 1) > 1e-8) {
                $invalid();
            }
        }
        foreach (['ground_texture', 'road_texture', 'edge_texture', 'ramp_texture'] as $name) {
            if (!array_key_exists($name, $config)) {
                continue;
            }
            $material = $config[$name];
            if (!is_array($material) || array_diff(array_keys($material), ['texture_asset_id', 'meters', 'role']) !== []
                || (array_key_exists('role', $material) && !in_array($material['role'], ['texture', 'background'], true)) || !is_string($material['texture_asset_id'] ?? null)
                || !preg_match('/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\\.(?:png|webp|jpe?g)$/D', $material['texture_asset_id'])
                || strlen($material['texture_asset_id']) > 255 || (!is_int($material['meters'] ?? null) && !is_float($material['meters'] ?? null))
                || !is_finite((float) $material['meters']) || $material['meters'] < .25 || $material['meters'] > 24) {
                throw new DraftError('invalid_value', "$path/$name", hint: 'Geschützte Rastertextur und Wiederholbreite 0,25–24 m.');
            }
        }
        if (array_key_exists('edge_style', $config) && !in_array($config['edge_style'], ['curbs', 'natural'], true)
            || array_key_exists('lane_markings', $config) && !in_array($config['lane_markings'], ['classic', 'subtle', 'none'], true)) {
            throw new DraftError('invalid_value', "$path/lane_markings");
        }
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
            if (isset($vehicle['rally_body_sprite']) !== isset($vehicle['rally_tire_sprite'])) {
                throw new DraftError('invalid_value', "$path/vehicles/$i/rally_body_sprite", hint: 'Karosserie und Reifen gemeinsam registrieren.');
            }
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
            $soft = ($obstacle['soft'] ?? false) === true;
            if (array_key_exists('soft', $obstacle) && !is_bool($obstacle['soft'])
                || $soft && ($radius > 1.4 || $obstacle['height'] > 1.5 || isset($obstacle['period'])
                    || !is_string($obstacle['sprite'] ?? null) || trim($obstacle['sprite']) === '')) {
                throw new DraftError('invalid_value', "$base/soft", hint: 'Umfahrbares Hindernis: kleiner Sprite-Gegenstand, kein Zyklus.');
            }
            if (!self::fits($config, $obstacle) || trim($obstacle['label']) === '' || $radius > min($road / 2 - 1.6, 3)
                || ($soft ? self::trackDistance($points, $obstacle) > $road / 2 : self::trackDistance($points, $obstacle) < $radius + 1.1)
                || array_any($gates, static fn (array $g): bool => self::distance($g, $obstacle) < $radius + 3.8)) {
                throw new DraftError('invalid_position', $base, hint: 'Tore, Mittellinie und sichere Route freihalten.');
            }
            if (!isset($obstacle['period']) && (isset($obstacle['active']) || isset($obstacle['phase']))
                || isset($obstacle['period']) && (!isset($obstacle['active']) || $obstacle['active'] > $obstacle['period'] - 30
                    || ($obstacle['phase'] ?? 0) >= $obstacle['period'])) {
                throw new DraftError('invalid_value', "$base/period", hint: 'Bei zyklischem Hindernis Aktivzeit und Phase im Periodenfenster halten.');
            }
        }
        if (array_key_exists('suspension_profile', $config) && (($config['physics_profile'] ?? null) !== 'rc-rigid-v1' || $config['suspension_profile'] !== 'trail-v1')) {
            throw new DraftError('invalid_value', "$path/suspension_profile", hint: 'Trail-Federung nur mit RC rigid v1.');
        }
        if (array_key_exists('terrain_patches', $config)) {
            $patches = $config['terrain_patches'];
            if (($config['physics_profile'] ?? null) !== 'rc-rigid-v1' || !is_array($patches) || !array_is_list($patches) || count($patches) < 1 || count($patches) > 16) {
                throw new DraftError('invalid_value', "$path/terrain_patches", hint: '1–16 Höhenstellen nur mit echtem RC-Physikprofil.');
            }
            $seen = [];
            foreach ($patches as $i => $p) {
                $base = "$path/terrain_patches/$i";
                if (!is_array($p) || count($p) !== 5 || array_diff(array_keys($p), ['x', 'y', 'radius', 'height', 'sprite']) !== []
                    || !is_string($p['sprite'] ?? null) || strlen($p['sprite']) > 255 || !preg_match('/^[-A-Za-z0-9_][-A-Za-z0-9_.]*\.(?:png|webp)$/Di', $p['sprite'])
                    || array_any(['x', 'y', 'radius', 'height'], static fn (string $k): bool => (!is_int($p[$k] ?? null) && !is_float($p[$k] ?? null)) || !is_finite((float) $p[$k]))
                    || $p['radius'] < 1.2 || $p['radius'] > 3 || $p['height'] < -.12 || $p['height'] > .24 || abs($p['height']) < .05) {
                    throw new DraftError('invalid_value', $base, hint: 'Begrenzte abgerundete Höhe/Tiefe mit registriertem Raster.');
                }
                $r = $p['radius'];
                if (!self::fits($config, $p) || self::trackDistance($points, $p) + $r > $road / 2 - .15
                    || array_any(array_merge($seen, $config['ramps'] ?? []), static fn (array $o): bool => self::distance($o, $p) < $o['radius'] + $r)
                    || array_any($config['obstacles'] ?? [], static fn (array $o): bool => self::distance($o, $p) < $o['radius'] + $r + .5)) {
                    throw new DraftError('invalid_position', $base, hint: 'Höhenfläche vollständig auf Fahrbahn, ohne Rampen oder Gegenstände.');
                }
                $seen[] = $p;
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
        if (array_key_exists('solid_edges', $config) && !is_bool($config['solid_edges'])) {
            throw new DraftError('invalid_value', "$path/solid_edges");
        }
        $pickups = [];
        foreach ($config['pickups'] ?? [] as $i => $pickup) {
            $base = "$path/pickups/$i";
            $radius = $pickup['radius'];
            if (!self::fits($config, $pickup) || self::trackDistance($points, $pickup) > $road / 2 - 1
                || array_any($gates, static fn (array $g): bool => self::distance($g, $pickup) < 2 + $radius)
                || array_any($pickups, static fn (array $p): bool => self::distance($p, $pickup) < $p['radius'] + $radius)
                || array_any($config['obstacles'] ?? [], static fn (array $o): bool => self::distance($o, $pickup) < $o['radius'] + $radius + .62)) {
                throw new DraftError('invalid_position', $base, hint: 'Arcadebonus innerhalb der Fahrbahn, Tore und Hindernisse freihalten.');
            }
            $pickups[] = $pickup;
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
