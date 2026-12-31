<?php

declare(strict_types=1);

namespace App\Authoring;

/** Semantic authoring checks for the first isolated realtime strategy scenario. */
final class StrategyRules
{
    public static function check(array $config, string $path): void
    {
        $large = ($config['scale'] ?? null) === 'large';
        if (!isset($config['moba']) && (count($config['units']) > 12 || count($config['development']['heroes'] ?? []) > 12 || count($config['development']['abilities'] ?? []) > 24)) {
            throw new DraftError('invalid_value', "$path/units", hint: 'Erweiterter Heldenkatalog ausschließlich im MOBA-Profil.');
        }
        if (($large && array_intersect(['management','operations'], array_keys($config)) !== [])
            || $config['duration_ticks'] > ($large ? 12000 : 6000) || $config['columns'] > ($large ? 128 : 20) || $config['rows'] > ($large ? 128 : 20)
            || count($config['blocked']) > ($large ? 4096 : 200) || count($config['starting_buildings']) > ($large ? 100 : 20)
            || count($config['starting_units']) > ($large ? 200 : 20)) {
            throw new DraftError('invalid_value', "$path/scale", hint: 'Großschlacht erlaubt 128×128, 100 Gebäude und 200 Einheiten, Gelände, Logistik und Szenario; nicht freigegebene Module nicht kombinieren.');
        }
        $resources = VariantRules::unique($config['resources'], 'id', "$path/resources");
        $units = VariantRules::unique($config['units'], 'id', "$path/units");
        $buildings = VariantRules::unique($config['buildings'], 'id', "$path/buildings");
        StrategyFactionRules::check($config, $path, $resources, $buildings, $units);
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
        StrategyConstructionRules::check($config, $path, $buildings, $resources);
        StrategyTerrainRules::check($config, $path, $units, $buildings, $resources);
        $occupied = [];
        $cellOccupied = static function (array $r) use (&$occupied): bool {
            for ($y = $r['y']; $y < $r['y'] + $r['rows']; ++$y) {
                for ($x = $r['x']; $x < $r['x'] + $r['columns']; ++$x) {
                    if (isset($occupied["$x,$y"])) {
                        return true;
                    }
                }
            }
            return false;
        };
        $markOccupied = static function (array $r) use (&$occupied): void {
            for ($y = $r['y']; $y < $r['y'] + $r['rows']; ++$y) {
                for ($x = $r['x']; $x < $r['x'] + $r['columns']; ++$x) {
                    $occupied["$x,$y"] = true;
                }
            }
        };
        foreach ($config['blocked'] as $i => $cell) {
            $rect = $area($cell);
            if (!$inside($rect) || $cellOccupied($rect)) {
                throw new DraftError('invalid_terrain', "$path/blocked/$i");
            }
            $markOccupied($rect);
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
                $width = $kind === 'starting_units' ? StrategyTerrainRules::unitWidth($config, $item['type']) : ($definition['width'] ?? 1);
                $height = $kind === 'starting_units' ? $width : ($definition['height'] ?? 1);
                if ($kind === 'starting_buildings' && in_array($item['rotation'] ?? 0, [90, 270], true)) {
                    [$width, $height] = [$height, $width];
                }
                $rect = $area($item, $width, $height);
                if (!$inside($rect) || $cellOccupied($rect)) {
                    throw new DraftError('occupied', "$where/x", hint: 'Freie Grundfläche im Kartenraster wählen.');
                }
                if ($kind === 'starting_buildings') {
                    for ($y = $rect['y']; $y < $rect['y'] + $rect['rows']; ++$y) {
                        for ($x = $rect['x']; $x < $rect['x'] + $rect['columns']; ++$x) {
                            if (!StrategyTerrainRules::buildGround($config, $item['type'], ['x' => $x, 'y' => $y], $item['side'])) {
                                throw new DraftError('invalid_terrain', "$where/x");
                            }
                        }
                    }
                } else {
                    for ($y = $rect['y']; $y < $rect['y'] + $rect['rows']; ++$y) {
                        for ($x = $rect['x']; $x < $rect['x'] + $rect['columns']; ++$x) {
                            if (!StrategyTerrainRules::unitGround($config, $item['type'], ['x' => $x, 'y' => $y])) {
                                throw new DraftError('invalid_terrain', "$where/x");
                            }
                        }
                    }
                }
                $markOccupied($rect);
                $enemy = $enemy || $item['side'] !== 'player';
                $protected = $protected || ($kind === 'starting_buildings' && $item['id'] === $config['protect'] && $item['side'] === 'player');
            }
        }
        if (!$protected) {
            throw new DraftError('unknown_reference', "$path/protect", hint: 'Eigenes Startgebäude als Hauptziel benennen.');
        }
        $technologies = VariantRules::unique($config['research'] ?? [], 'id', "$path/research");
        $requirement = static function (array $requirements, string $where) use ($technologies): void {
            if (count($requirements) !== count(array_unique($requirements))) {
                throw new DraftError('duplicate', $where);
            }
            foreach ($requirements as $index => $key) {
                if (!isset($technologies[$key])) {
                    throw new DraftError('unknown_reference', "$where/$index");
                }
            }
        };
        foreach (['buildings', 'units'] as $kind) {
            foreach ($config[$kind] as $i => $definition) {
                $requirement($definition['requires_research'] ?? [], "$path/$kind/$i/requires_research");
            }
        }
        $damage = array_column($config['units'], 'damage', 'id');
        foreach ($config['research'] ?? [] as $i => $tech) {
            $where = "$path/research/$i";
            $id($tech['id'], "$where/id");
            if (!isset($buildings[$tech['facility']])) {
                throw new DraftError('unknown_reference', "$where/facility");
            }
            $materials($tech['costs'], "$where/costs");
            $requirement($tech['requires'] ?? [], "$where/requires");
            if (isset($tech['unit_damage_bonus'])) {
                $bonus = $tech['unit_damage_bonus'];
                if (!isset($units[$bonus['unit']])) {
                    throw new DraftError('unknown_reference', "$where/unit_damage_bonus/unit");
                }
                $damage[$bonus['unit']] += $bonus['amount'];
                if ($damage[$bonus['unit']] > 1000) {
                    throw new DraftError('out_of_bounds', "$where/unit_damage_bonus/amount");
                }
            }
        }
        // Explicit dependencies AND unlocks on the required research facility
        // must be acyclic unless the facility is a ready owned start building.
        $visiting = [];
        $visited = [];
        $visit = static function (string $key) use (&$visit, &$visiting, &$visited, $technologies, $buildings, $config, $path): void {
            if (isset($visiting[$key])) {
                throw new DraftError('invalid_definition', "$path/research", hint: 'Forschungsabhängigkeiten dürfen keinen Kreis bilden.');
            }
            if (isset($visited[$key])) {
                return;
            }
            $visiting[$key] = true;
            $tech = $technologies[$key];
            $facility = $buildings[$tech['facility']];
            $startsReady = array_any($config['starting_buildings'], static fn (array $b): bool => $b['side'] === 'player' && $b['type'] === $facility['id']);
            foreach ([...($tech['requires'] ?? []), ...($startsReady ? [] : ($facility['requires_research'] ?? []))] as $dependency) {
                $visit($dependency);
            }
            unset($visiting[$key]);
            $visited[$key] = true;
        };
        foreach (array_keys($technologies) as $key) {
            $visit((string) $key);
        }
        StrategyDevelopmentRules::check($config, $path, $resources, $units, $buildings, $technologies);
        StrategyLogisticsRules::check($config, $path, $resources, $buildings);
        StrategyCivicRules::check($config, $path, $resources, $buildings);
        StrategyEconomyRules::check($config, $path, $resources, $buildings);
        StrategyScenarioRules::check($config, $path);
        StrategyOpponentRules::check($config, $path, $resources, $buildings, $units);
        StrategyOperationsRules::check($config, $path, $resources, $buildings);
        StrategyManagementRules::check($config, $path, $resources, $buildings);
        StrategyTacticsRules::check($config, $path);
        StrategyMobaRules::check($config, $path, $resources, $buildings, $units);
        if (isset($config['scenario'])) {
            return; // Composite goals have independent semantic validation.
        }
        $goal = $config['goal'];
        if (in_array($goal['kind'], ['delivery', 'population', 'management', 'operations'], true)) {
            return; // Local delivery target validated by StrategyLogisticsRules.
        }
        if ($goal['kind'] === 'defeat') {
            if (!$enemy || isset($goal['resource']) || isset($goal['amount'])
                || (!array_any($config['starting_units'], static fn (array $unit): bool => $unit['side'] === 'player')
                    && !array_any($config['buildings'], static fn (array $building): bool => !empty($building['trains'])))) {
                throw new DraftError('invalid_definition', "$path/goal");
            }
        } elseif (!isset($goal['resource'], $goal['amount']) || !isset($resources[$goal['resource']]) || $goal['amount'] > $resources[$goal['resource']]['capacity']) {
            throw new DraftError('invalid_definition', "$path/goal", hint: 'Erreichbare Zielmenge eines bekannten Rohstoffs setzen.');
        } elseif ($resources[$goal['resource']]['initial'] < $goal['amount']
            && !array_any($config['buildings'], static fn (array $building): bool => ($building['produces']['resource_id'] ?? null) === $goal['resource'])
            && ($config['management']['currency'] ?? null) !== $goal['resource']
            && !(($config['civic']['currency'] ?? null) === $goal['resource'] && array_any($config['civic']['offers'] ?? [], static fn (array $offer): bool => $offer['direction'] === 'export'))) {
            throw new DraftError('invalid_definition', "$path/goal", hint: 'Eine Quelle für den Zielrohstoff vorsehen.');
        }
    }
}
