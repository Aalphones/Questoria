<?php

declare(strict_types=1);

namespace App\Authoring;

/** A bounded geometric possibility check, deliberately not a simulation or a proof of a physical puzzle. */
final class PhysicalRouteWitness
{
    private const TILE = 0.5;

    /** @return list<array<string, array{int,int}>> Potential walkable tops of independent collision bodies. */
    public static function surfaces(array $config): array
    {
        $p = $config['physics_profile'] ?? [];
        if (($p['version'] ?? null) !== 2) {
            return [];
        }
        $width = strlen($config['level'][0]);
        $height = count($config['level']);
        $bodies = array_column($p['world']['bodies'], null, 'id');
        $paths = array_column($p['paths'], null, 'body');
        $carriers = [...($p['one_way_bodies'] ?? []), ...($p['rotating_rider_bodies'] ?? []), ...array_column($p['fluid']['floaters'] ?? [], 'body')];
        $surfaces = [];
        foreach ($bodies as $id => $body) {
            if (!empty($body['sensor']) || ($body['shape']['kind'] ?? '') !== 'box' || $body['shape']['half']['x'] < 0.2
                || (!in_array($id, $carriers, true) && !isset($paths[$id]) && $body['kind'] !== 'static' && $body['kind'] !== 'dynamic')) {
                continue;
            }
            // Tall moving gates are barriers, not pretend platforms. Explicit rider bodies may rotate.
            if ($body['shape']['half']['x'] < $body['shape']['half']['y'] && !in_array($id, $carriers, true)) {
                continue;
            }
            $positions = [[$body['position'], $body['rotation']]];
            if (isset($paths[$id])) {
                $points = $paths[$id]['points'];
                for ($i = 1; $i < count($points); ++$i) {
                    self::segment($positions, $points[$i - 1], $points[$i], 0);
                }
            }
            foreach ($p['world']['joints'] as $joint) {
                if (!in_array($id, [$joint['a'], $joint['b']], true) || !isset($joint['limits'])) {
                    continue;
                }
                $isB = $joint['b'] === $id;
                $fixed = $bodies[$isB ? $joint['a'] : $joint['b']] ?? [];
                if (($fixed['kind'] ?? '') !== 'static') {
                    continue;
                }
                $fixedAnchor = self::rotate($isB ? $joint['anchorA'] : $joint['anchorB'], $fixed['rotation']);
                $movingAnchor = $isB ? $joint['anchorB'] : $joint['anchorA'];
                $pivot = ['x' => $fixed['position']['x'] + $fixedAnchor['x'], 'y' => $fixed['position']['y'] + $fixedAnchor['y']];
                if ($joint['kind'] === 'slider') {
                    $axis = self::rotate($joint['axis'], $isB ? $fixed['rotation'] : $body['rotation']);
                    $local = self::rotate($movingAnchor, $body['rotation']);
                    $ends = array_map(static fn (int|float $limit): array => ['x' => $pivot['x'] + ($isB ? 1 : -1) * $axis['x'] * $limit - $local['x'], 'y' => $pivot['y'] + ($isB ? 1 : -1) * $axis['y'] * $limit - $local['y']], $joint['limits']);
                    self::segment($positions, $ends[0], $ends[1], $body['rotation']);
                } elseif ($joint['kind'] === 'hinge' && in_array($id, $carriers, true)) {
                    for ($i = 0; $i <= 8; ++$i) {
                        $angle = $fixed['rotation'] + ($isB ? 1 : -1) * ($joint['limits'][0] + ($joint['limits'][1] - $joint['limits'][0]) * $i / 8);
                        $local = self::rotate($movingAnchor, $angle);
                        $positions[] = [['x' => $pivot['x'] - $local['x'], 'y' => $pivot['y'] - $local['y']], $angle];
                    }
                }
            }
            $cells = [];
            foreach ($positions as [$position, $angle]) {
                if (abs(cos($angle)) < 0.5) {
                    continue; // An upright wall is not a walkable surface.
                }
                $half = $body['shape']['half'];
                $steps = max(1, (int) ceil(2 * $half['x'] / self::TILE));
                for ($i = 0; $i <= $steps; ++$i) {
                    $point = self::rotate(['x' => -$half['x'] + 2 * $half['x'] * $i / $steps, 'y' => -$half['y']], $angle);
                    $x = (int) floor(($position['x'] + $point['x']) / self::TILE);
                    $y = (int) floor(($position['y'] + $point['y'] - 0.02) / self::TILE);
                    if ($x >= 0 && $x < $width && $y >= 0 && $y < $height) {
                        $cells["$x,$y"] = [$x, $y];
                    }
                }
            }
            if ($cells) {
                $surfaces[] = $cells;
            }
        }

        return $surfaces;
    }

    private static function rotate(array $point, float $angle): array
    {
        return ['x' => cos($angle) * $point['x'] - sin($angle) * $point['y'], 'y' => sin($angle) * $point['x'] + cos($angle) * $point['y']];
    }

    private static function segment(array &$positions, array $a, array $b, float $angle): void
    {
        $n = min(160, max(1, (int) ceil(hypot($b['x'] - $a['x'], $b['y'] - $a['y']) / self::TILE)));
        for ($i = 0; $i <= $n; ++$i) {
            $positions[] = [['x' => $a['x'] + ($b['x'] - $a['x']) * $i / $n, 'y' => $a['y'] + ($b['y'] - $a['y']) * $i / $n], $angle];
        }
    }

    /** Potential route through actual sampled support envelopes. Jump reach is only a geometric bound. */
    public static function from(LevelGraph $graph, int $start, array $surfaces): array
    {
        $starts = [$start => $start];
        $reachable = $graph->touched($graph->reach($starts, LevelReach::SAFE), LevelReach::SAFE);
        $claimed = [];
        do {
            $changed = false;
            foreach ($surfaces as $i => $surface) {
                if (isset($claimed[$i]) || !array_intersect_key($reachable, $surface)) {
                    continue;
                }
                $claimed[$i] = $surface;
                $changed = true;
                foreach ($surface as [$x, $y]) {
                    for ($dy = -3; $dy <= 3; ++$dy) {
                        $gap = LevelReach::gap(LevelReach::JUMP, LevelReach::MAX_FREE, -$dy, LevelReach::SAFE);
                        if ($gap < 0) {
                            continue;
                        }
                        for ($dx = -$gap - 1; $dx <= $gap + 1; ++$dx) {
                            $column = $x + $dx;
                            $row = $y + $dy;
                            if ($graph->freeAt($column, $row) < 1) {
                                continue;
                            }
                            $reachable["$column,$row"] = true;
                            $node = $graph->standing($column, $row);
                            if ($node !== null) {
                                $starts[$node] = $node;
                            }
                        }
                    }
                }
            }
            if ($changed) {
                $reachable += $graph->touched($graph->reach(array_values($starts), LevelReach::SAFE), LevelReach::SAFE);
            }
        } while ($changed);

        return ['touched' => $reachable, 'claimed' => $claimed];
    }
}
