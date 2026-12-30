<?php

declare(strict_types=1);

namespace App\Authoring;

/** Semantic authoring checks for the first isolated realtime strategy scenario. */
final class StrategyRules
{
    public static function check(array $config, string $path): void
    {
        $resources = VariantRules::unique($config['resources'], 'id', "$path/resources");
        $units = VariantRules::unique($config['units'], 'id', "$path/units");
        $buildings = VariantRules::unique($config['buildings'], 'id', "$path/buildings");
        $inside = static fn (array $a): bool => CityGrid::contains(
            ['x' => 0, 'y' => 0, 'columns' => $config['columns'], 'rows' => $config['rows']],
            $a,
        );
        $area = static fn (array $cell, int $width = 1, int $height = 1): array => [
            'x' => $cell['x'], 'y' => $cell['y'], 'columns' => $width, 'rows' => $height,
        ];
        $id = static function (string $id, string $where): void {
            if (in_array($id, ['constructor', 'prototype'], true) || str_starts_with($id, 'spawn-')) {
                throw new DraftError('invalid_value', $where, hint: 'Kennung für die Engine reserviert.');
            }
        };
        foreach ($resources as $key => $r) {
            $id((string) $key, "$path/resources");
            if ($r['initial'] > $r['capacity']) {
                throw new DraftError('out_of_bounds', "$path/resources");
            }
        }
        $materials = static function (array $rows, string $where) use ($resources): void {
            foreach ($rows as $i => $row) {
                if (!isset($resources[$row['resource_id']])) {
                    throw new DraftError('unknown_reference', "$where/$i/resource_id");
                }
            }
        };
        foreach ($config['units'] as $i => $u) {
            $id($u['id'], "$path/units/$i/id");
            $materials($u['costs'], "$path/units/$i/costs");
        }
        foreach ($config['buildings'] as $i => $b) {
            $id($b['id'], "$path/buildings/$i/id");
            $materials($b['costs'], "$path/buildings/$i/costs");
            if (isset($b['produces']) !== isset($b['interval_ticks'])) {
                throw new DraftError('invalid_definition', "$path/buildings/$i/produces");
            }
            if (isset($b['produces'])) {
                $materials([$b['produces']], "$path/buildings/$i/produces");
            }
            $trains = $b['trains'] ?? [];
            if (count($trains) !== count(array_unique($trains))) {
                throw new DraftError('duplicate', "$path/buildings/$i/trains");
            }
            foreach ($trains as $j => $unit) {
                if (!isset($units[$unit])) {
                    throw new DraftError('unknown_reference', "$path/buildings/$i/trains/$j");
                }
            }
        }
        $occupied = [];
        foreach ($config['blocked'] as $i => $cell) {
            $rect = $area($cell);
            if (!$inside($rect) || array_any($occupied, static fn (array $r): bool => CityGrid::overlaps($rect, $r))) {
                throw new DraftError('invalid_terrain', "$path/blocked/$i");
            }
            $occupied[] = $rect;
        }
        $seen = [];
        $enemy = false;
        $protected = false;
        foreach (['starting_buildings' => $buildings, 'starting_units' => $units] as $kind => $catalog) {
            foreach ($config[$kind] as $i => $item) {
                $where = "$path/$kind/$i";
                $id($item['id'], "$where/id");
                if (isset($seen[$item['id']])) {
                    throw new DraftError('duplicate', "$where/id");
                }
                $seen[$item['id']] = true;
                $definition = $catalog[$item['type']] ?? null;
                if ($definition === null) {
                    throw new DraftError('unknown_reference', "$where/type");
                }
                $rect = $area($item, $definition['width'] ?? 1, $definition['height'] ?? 1);
                if (!$inside($rect) || array_any($occupied, static fn (array $r): bool => CityGrid::overlaps($rect, $r))) {
                    throw new DraftError('occupied', "$where/x", hint: 'Freie Grundfläche im Kartenraster wählen.');
                }
                $occupied[] = $rect;
                $enemy = $enemy || $item['side'] === 'enemy';
                $protected = $protected || ($kind === 'starting_buildings' && $item['id'] === $config['protect'] && $item['side'] === 'player');
            }
        }
        if (!$protected) {
            throw new DraftError('unknown_reference', "$path/protect", hint: 'Eigenes Startgebäude als Hauptziel benennen.');
        }
        $goal = $config['goal'];
        if ($goal['kind'] === 'defeat') {
            if (!$enemy || isset($goal['resource']) || isset($goal['amount'])
                || (!array_any($config['starting_units'], static fn (array $unit): bool => $unit['side'] === 'player')
                    && !array_any($config['buildings'], static fn (array $building): bool => !empty($building['trains'])))) {
                throw new DraftError('invalid_definition', "$path/goal");
            }
        } elseif (!isset($goal['resource'], $goal['amount']) || !isset($resources[$goal['resource']]) || $goal['amount'] > $resources[$goal['resource']]['capacity']) {
            throw new DraftError('invalid_definition', "$path/goal", hint: 'Erreichbare Zielmenge eines bekannten Rohstoffs setzen.');
        } elseif ($resources[$goal['resource']]['initial'] < $goal['amount']
            && !array_any($config['buildings'], static fn (array $building): bool => ($building['produces']['resource_id'] ?? null) === $goal['resource'])) {
            throw new DraftError('invalid_definition', "$path/goal", hint: 'Eine Quelle für den Zielrohstoff vorsehen.');
        }
    }
}
