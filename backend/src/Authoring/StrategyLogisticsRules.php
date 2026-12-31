<?php

declare(strict_types=1);

namespace App\Authoring;

/** Semantic, data-only checks for optional local economy; no gameplay on server. */
final class StrategyLogisticsRules
{
    public static function check(array $config, string $path, array $resources, array $buildings): void
    {
        $hasLogistics = isset($config['logistics']);
        if (isset($config['logistics']['automation']) && !in_array($config['logistics']['automation'], ['automatic', 'manual'], true)) {
            throw new DraftError('invalid_definition', "$path/logistics/automation");
        }
        if (isset($config['logistics']['trade_automation']) && !in_array($config['logistics']['trade_automation'], ['automatic', 'manual'], true)) {
            throw new DraftError('invalid_definition', "$path/logistics/trade_automation");
        }
        if (isset($config['logistics']['trade_reserve']) && (!isset($config['civic']['currency'], $resources[$config['civic']['currency']]) || $config['logistics']['trade_reserve'] > $resources[$config['civic']['currency']]['capacity'])) {
            throw new DraftError('out_of_bounds', "$path/logistics/trade_reserve");
        }
        $goal = $config['goal'];
        $capacities = [];
        $sum = static function (array $rows, string $where) use ($resources): array {
            $result = [];
            foreach ($rows as $i => $row) {
                if (!isset($resources[$row['resource_id']])) {
                    throw new DraftError('unknown_reference', "$where/$i/resource_id");
                }
                $result[$row['resource_id']] = ($result[$row['resource_id']] ?? 0) + $row['amount'];
            }
            return $result;
        };
        $fits = static function (array $amounts, array $capacity, string $where): void {
            foreach ($amounts as $key => $amount) {
                if ($amount > ($capacity[$key] ?? 0)) {
                    throw new DraftError('out_of_bounds', $where, hint: 'Lokales Lager muss sämtliche Zutaten und Erzeugnisse aufnehmen können.');
                }
            }
        };
        foreach ($config['buildings'] as $i => $d) {
            $where = "$path/buildings/$i";
            $cap = [];
            if (isset($d['storage']) || isset($d['recipe'])) {
                if (!$hasLogistics) {
                    throw new DraftError('invalid_definition', "$where/storage", hint: 'Logistics-Modul konfigurieren.');
                }
                foreach ($d['storage'] ?? [] as $n => $row) {
                    $key = $row['resource_id'];
                    if (!isset($resources[$key])) {
                        throw new DraftError('unknown_reference', "$where/storage/$n/resource_id");
                    }
                    if (isset($cap[$key])) {
                        throw new DraftError('duplicate', "$where/storage/$n/resource_id");
                    }
                    $cap[$key] = $row['capacity'];
                }
                if (isset($d['recipe'])) {
                    $fits($sum($d['recipe']['inputs'], "$where/recipe/inputs"), $cap, "$where/recipe/inputs");
                    $fits($sum($d['recipe']['outputs'], "$where/recipe/outputs"), $cap, "$where/recipe/outputs");
                }
            }
            $capacities[$d['id']] = $cap;
        }
        $starts = [];
        foreach ($config['starting_buildings'] as $i => $site) {
            if ($site['side'] === 'player') {
                $starts[$site['id']] = $site['type'];
            }
            if (isset($site['stock'])) {
                if (!$hasLogistics || ($site['side'] !== 'player' && !isset($config['opponent']['local']) && !array_any($config['factions']['parties'] ?? [], static fn (array $p): bool => $p['side'] === $site['side'] && isset($p['profile']['local'])))) {
                    throw new DraftError('invalid_definition', "$path/starting_buildings/$i/stock");
                }
                $fits($sum($site['stock'], "$path/starting_buildings/$i/stock"), $capacities[$site['type']], "$path/starting_buildings/$i/stock");
            }
        }
        $seen = [];
        foreach ($config['logistics']['starting_routes'] ?? [] as $i => $r) {
            $where = "$path/logistics/starting_routes/$i";
            if (!isset($starts[$r['source']], $starts[$r['target']]) || $r['source'] === $r['target'] || !isset($resources[$r['resource_id']])) {
                throw new DraftError('unknown_reference', $where);
            }
            $key = implode(':', [$r['source'], $r['target'], $r['resource_id']]);
            if (isset($seen[$key])) {
                throw new DraftError('duplicate', $where);
            }
            $seen[$key] = true;
            if ($r['amount'] + ($r['reserve'] ?? 0) > ($capacities[$starts[$r['source']]][$r['resource_id']] ?? 0) || $r['amount'] > ($capacities[$starts[$r['target']]][$r['resource_id']] ?? 0)) {
                throw new DraftError('out_of_bounds', "$where/amount");
            }
            $fallbacks = $r['fallbacks'] ?? [];
            if (count(array_unique($fallbacks)) !== count($fallbacks)) {
                throw new DraftError('duplicate', "$where/fallbacks");
            }
            foreach ($fallbacks as $key) {
                if (!isset($starts[$key]) || $key === $r['source'] || $key === $r['target'] || ($capacities[$starts[$key]][$r['resource_id']] ?? 0) < $r['amount']) {
                    throw new DraftError('invalid_definition', "$where/fallbacks");
                }
            }
        }
        if ($goal['kind'] === 'delivery') {
            if (!$hasLogistics || !isset($goal['destination'], $goal['resource'], $goal['amount']) || !isset($starts[$goal['destination']], $resources[$goal['resource']])
                || !isset($capacities[$starts[$goal['destination']]][$goal['resource']])) {
                throw new DraftError('invalid_definition', "$path/goal", hint: 'Eigenes Startlager mit Kapazität für die Zielware wählen.');
            }
        } elseif (isset($goal['destination'])) {
            throw new DraftError('invalid_definition', "$path/goal/destination");
        }
    }
}
