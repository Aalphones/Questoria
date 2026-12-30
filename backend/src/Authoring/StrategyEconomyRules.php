<?php

declare(strict_types=1);

namespace App\Authoring;

/** Authored references and bounds only; authoritative game timing remains client-side. */
final class StrategyEconomyRules
{
    public static function check(array $config, string $path, array $resources, array $buildings): void
    {
        $cap = static function (array $def, string $key): int {
            foreach ($def['storage'] ?? [] as $row) {
                if ($row['resource_id'] === $key) {
                    return $row['capacity'];
                }
            }
            return 0;
        };
        $starts = [];
        foreach ($config['starting_buildings'] as $s) {
            if ($s['side'] === 'player') {
                $starts[$s['id']] = $buildings[$s['type']];
            }
        }
        $seen = [];
        $active = count($config['logistics']['starting_routes'] ?? []);
        foreach ($config['logistics']['plans'] ?? [] as $i => $plan) {
            $where = "$path/logistics/plans/$i";
            if (isset($seen[$plan['id']])) {
                throw new DraftError('duplicate', "$where/id");
            }
            $seen[$plan['id']] = true;
            if ($plan['active']) {
                $active++;
            }
            foreach ($plan['stops'] as $j => $stop) {
                $next = $plan['stops'][($j + 1) % count($plan['stops'])]['site'];
                $site = $stop['site'];
                $key = $stop['resource_id'];
                if (!isset($starts[$site], $starts[$next], $resources[$key]) || $site === $next || $stop['amount'] + $stop['reserve'] > $cap($starts[$site], $key) || $stop['amount'] > $cap($starts[$next], $key)) {
                    throw new DraftError('invalid_definition', "$where/stops/$j");
                }
            }
        }
        if ($active > 12) {
            throw new DraftError('out_of_bounds', "$path/logistics/plans");
        }
        $e = $config['economy'] ?? null;
        if ($e === null) {
            return;
        }
        if (!isset($config['civic'], $config['logistics'])) {
            throw new DraftError('invalid_definition', "$path/economy");
        }
        $housing = array_column($config['civic']['housing'], null, 'building');
        $offers = array_column($config['civic']['offers'], null, 'id');
        $currency = $config['civic']['currency'];
        $validateMaterial = static function (array $rows, string $where) use ($resources): array {
            $sums = [];
            foreach ($rows as $m) {
                if (!isset($resources[$m['resource_id']])) {
                    throw new DraftError('unknown_reference', $where);
                }
                $sums[$m['resource_id']] = ($sums[$m['resource_id']] ?? 0) + $m['amount'];
            }
            return $sums;
        };
        foreach (['jobs', 'maintenance', 'tiers'] as $group) {
            $seen = [];
            foreach ($e[$group] ?? [] as $i => $row) {
                $where = "$path/economy/$group/$i";
                $b = $row['building'];
                if (!isset($buildings[$b]) || isset($seen[$b])) {
                    throw new DraftError('invalid_definition', "$where/building");
                }
                $seen[$b] = true;
                if ($group === 'jobs' && ($row['minimum'] > $row['slots'] || $row['initial'] > $row['slots'] || count(array_unique($row['roles'])) !== count($row['roles']))) {
                    throw new DraftError('invalid_definition', $where);
                }
                if ($group === 'maintenance') {
                    $validateMaterial($row['costs'], "$where/costs");
                }
                if ($group === 'tiers') {
                    if (!isset($housing[$b]) || $row['levels'][0]['capacity'] < $housing[$b]['initial']) {
                        throw new DraftError('invalid_definition', "$where/levels");
                    }
                    foreach ($row['levels'] as $j => $level) {
                        if ($level['capacity'] > $housing[$b]['capacity']) {
                            throw new DraftError('out_of_bounds', "$where/levels/$j/capacity");
                        }
                        foreach ($validateMaterial($level['needs'], "$where/levels/$j/needs") as $key => $n) {
                            if ($n * $level['capacity'] > $cap($buildings[$b], $key)) {
                                throw new DraftError('out_of_bounds', "$where/levels/$j/needs");
                            }
                        }
                        foreach ($level['services'] ?? [] as $service) {
                            if (!in_array($service, array_column($e['services'] ?? [], 'id'), true)) {
                                throw new DraftError('unknown_reference', "$where/levels/$j/services");
                            }
                        }
                        if (count(array_unique($level['services'] ?? [])) !== count($level['services'] ?? [])) {
                            throw new DraftError('duplicate', "$where/levels/$j/services");
                        }
                    }
                }
            }
        }
        $seen = [];
        foreach ($e['services'] ?? [] as $i => $service) {
            if (isset($seen[$service['id']]) || !isset($buildings[$service['building']])) {
                throw new DraftError('invalid_definition', "$path/economy/services/$i");
            }
            $seen[$service['id']] = true;
        }
        $suppliers = [];
        foreach ($e['suppliers'] ?? [] as $i => $supplier) {
            if (isset($suppliers[$supplier['id']]) || $supplier['cash'] > $supplier['cash_capacity']) {
                throw new DraftError('invalid_definition', "$path/economy/suppliers/$i");
            }
            $stock = [];
            foreach ($supplier['stock'] as $row) {
                $key = $row['resource_id'];
                if (!isset($resources[$key]) || isset($stock[$key]) || $key === $currency || $row['amount'] > $row['capacity']) {
                    throw new DraftError('invalid_definition', "$path/economy/suppliers/$i/stock");
                }
                $stock[$key] = $row['capacity'];
            }
            $suppliers[$supplier['id']] = $stock;
        }
        $seen = [];
        foreach ($e['prices'] ?? [] as $i => $price) {
            $offer = $offers[$price['offer']] ?? null;
            if (!$offer || isset($seen[$price['offer']]) || ($suppliers[$price['supplier']][$offer['resource_id']] ?? 0) < $offer['amount'] || $price['min_price'] > $offer['price'] || $price['max_price'] < $offer['price'] || $price['max_price'] > $resources[$currency]['capacity']) {
                throw new DraftError('invalid_definition', "$path/economy/prices/$i");
            }
            $seen[$price['offer']] = true;
        }
    }
}
