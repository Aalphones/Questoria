<?php

declare(strict_types=1);

namespace App\Authoring;

final class StrategyTerrainRules
{
    private static function inside(array $c, array $p): bool
    {
        return $p['x'] >= 0 && $p['x'] < $c['columns'] && $p['y'] >= 0 && $p['y'] < $c['rows'];
    }

    private static function key(array $p): string
    {
        return $p['x'] . ':' . $p['y'] . ':' . ($p['level'] ?? 0);
    }

    private static function tile(array $c, array $p): array
    {
        foreach ($c['terrain']['tiles'] ?? [] as $tile) {
            if ($tile['x'] === $p['x'] && $tile['y'] === $p['y']) {
                return $tile;
            }
        }
        return ['surface' => 'land', 'height' => 0];
    }

    public static function buildGround(array $c, string $type, array $p, string $side = 'player'): bool
    {
        if (!isset($c['terrain'])) {
            return true;
        }
        $tile = self::tile($c, $p);
        if (isset($tile['owner']) && !in_array($tile['owner'], ['neutral', $side], true)) {
            return false;
        }
        foreach ($c['terrain']['fortifications'] as $fort) {
            if ($fort['building'] === $type) {
                return ($tile['buildable'] ?? true) && in_array($tile['surface'], $fort['build_on'] ?? ($fort['kind'] === 'bridge' ? ['water'] : ['land']), true);
            }
        }
        return ($tile['buildable'] ?? true) && $tile['surface'] === 'land';
    }

    public static function unitWidth(array $c, string $type): int
    {
        foreach ($c['terrain']['movement'] ?? [] as $movement) {
            if ($movement['unit'] === $type) {
                return $movement['width'] ?? 1;
            }
        }
        return 1;
    }

    public static function unitGround(array $c, string $type, array $p): bool
    {
        if (!isset($c['terrain'])) {
            return true;
        }
        $tile = self::tile($c, $p);
        $kind = 'land';
        foreach ($c['terrain']['movement'] as $movement) {
            if ($movement['unit'] === $type) {
                $kind = $movement['kind'];
            }
        }
        return match ($kind) {
            'air' => true,
            'water' => $tile['surface'] === 'water',
            'underground' => $tile['tunnel'] ?? false,
            default => $tile['surface'] === 'land',
        };
    }

    public static function check(array $c, string $path, array $units, array $buildings, array $resources): void
    {
        $terrain = $c['terrain'] ?? null;
        if ($terrain === null) {
            return;
        }
        $tiles = [];
        foreach ($terrain['tiles'] as $i => $p) {
            if (!self::inside($c, $p)) {
                throw new DraftError('out_of_bounds', "$path/terrain/tiles/$i");
            }
            if (isset($tiles[self::key($p)])) {
                throw new DraftError('duplicate', "$path/terrain/tiles/$i");
            }
            $tiles[self::key($p)] = true;
            if (isset($p['biome']) && (trim($p['biome']) === '' || mb_strlen($p['biome']) > 80)) {
                throw new DraftError('invalid_value', "$path/terrain/tiles/$i/biome");
            }
        }
        $movement = VariantRules::unique($terrain['movement'], 'unit', "$path/terrain/movement");
        foreach ($movement as $key => $m) {
            if (!isset($units[$key])) {
                throw new DraftError('unknown_reference', "$path/terrain/movement");
            }
            if (isset($m['transport']) && count($m['transport']['profiles']) !== count(array_unique($m['transport']['profiles']))) {
                throw new DraftError('duplicate', "$path/terrain/movement/transport/profiles");
            }
        }
        if (isset($terrain['formations']) && count($terrain['formations']) !== count(array_unique($terrain['formations']))) {
            throw new DraftError('duplicate', "$path/terrain/formations");
        }
        $forts = VariantRules::unique($terrain['fortifications'], 'building', "$path/terrain/fortifications");
        foreach ($forts as $key => $fort) {
            $b = $buildings[$key] ?? null;
            if (!$b || $b['width'] !== 1 || $b['height'] !== 1) {
                throw new DraftError('invalid_definition', "$path/terrain/fortifications", hint: 'Befestigungen belegen je ein Feld.');
            }
            if (isset($fort['build_on']) && count($fort['build_on']) !== count(array_unique($fort['build_on']))) {
                throw new DraftError('duplicate', "$path/terrain/fortifications/build_on");
            }
            if (isset($fort['weapon']) && $fort['kind'] !== 'tower') {
                throw new DraftError('invalid_definition', "$path/terrain/fortifications/weapon");
            }
            foreach ($fort['repair']['costs'] ?? [] as $m) {
                if (!isset($resources[$m['resource_id']])) {
                    throw new DraftError('unknown_reference', "$path/terrain/fortifications/repair/costs");
                }
            }
        }
        $combatProfiles = VariantRules::unique($terrain['combat']['profiles'] ?? [], 'unit', "$path/terrain/combat/profiles");
        foreach ($combatProfiles as $key => $profile) {
            $where = "$path/terrain/combat/profiles";
            if (!isset($units[$key])) {
                throw new DraftError('unknown_reference', "$where/unit");
            }
            if (isset($profile['targets']) && count($profile['targets']) !== count(array_unique($profile['targets']))) {
                throw new DraftError('duplicate', "$where/targets");
            }
            if (isset($profile['magazine'])) {
                $m = $profile['magazine'];
                if ($m['shot_cost'] > $m['capacity']) {
                    throw new DraftError('out_of_bounds', "$where/magazine/shot_cost");
                }
                $supply = $m['supply'] ?? [];
                if (count($supply) !== count(array_unique($supply))) {
                    throw new DraftError('duplicate', "$where/magazine/supply");
                }
                foreach ($supply as $building) {
                    if (!isset($buildings[$building])) {
                        throw new DraftError('unknown_reference', "$where/magazine/supply");
                    }
                }
            }
        }
        $operations = VariantRules::unique($terrain['operations'] ?? [], 'id', "$path/terrain/operations");
        foreach ($operations as $operation) {
            $where = "$path/terrain/operations";
            if (in_array($operation['id'], ['constructor', 'prototype'], true) || trim($operation['label']) === '' || mb_strlen($operation['label']) > 160 || empty($operation['change'])) {
                throw new DraftError('invalid_value', $where);
            }
            if (count($operation['units']) !== count(array_unique($operation['units'])) || count($operation['from']) !== count(array_unique($operation['from']))) {
                throw new DraftError('duplicate', $where);
            }
            foreach ($operation['units'] as $unit) {
                if (!isset($units[$unit])) {
                    throw new DraftError('unknown_reference', "$where/units");
                }
            }
            foreach ($operation['costs'] as $cost) {
                if (!isset($resources[$cost['resource_id']])) {
                    throw new DraftError('unknown_reference', "$where/costs");
                }
            }
        }
        foreach ($terrain['passages'] ?? [] as $i => $link) {
            if (!self::inside($c, $link['from']) || !self::inside($c, $link['to']) || self::key($link['from']) === self::key($link['to'])) {
                throw new DraftError('invalid_definition', "$path/terrain/passages/$i");
            }
            if (count($link['profiles']) !== count(array_unique($link['profiles']))) {
                throw new DraftError('duplicate', "$path/terrain/passages/$i/profiles");
            }
        }
    }
}
