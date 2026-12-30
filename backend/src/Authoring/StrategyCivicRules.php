<?php

declare(strict_types=1);

namespace App\Authoring;

final class StrategyCivicRules
{
    public static function check(array $config, string $path, array $resources, array $buildings): void
    {
        $civic = $config['civic'] ?? null;
        $goal = $config['goal'];
        if ($civic === null) {
            if ($goal['kind'] === 'population') {
                throw new DraftError('invalid_definition', "$path/goal");
            }
            return;
        }
        if (!isset($config['logistics'], $resources[$civic['currency']]) || (!$civic['housing'] && !$civic['offers'])) {
            throw new DraftError('invalid_definition', "$path/civic");
        }
        $housing = [];
        $capacityFor = static function (array $def, string $resource): int {
            foreach ($def['storage'] ?? [] as $row) {
                if ($row['resource_id'] === $resource) {
                    return $row['capacity'];
                }
            }
            return 0;
        };
        foreach ($civic['housing'] as $i => $home) {
            $where = "$path/civic/housing/$i";
            $key = $home['building'];
            if (!isset($buildings[$key]) || isset($housing[$key]) || $home['initial'] > $home['capacity']) {
                throw new DraftError('invalid_definition', $where);
            }
            $housing[$key] = $home['capacity'];
            $totals = [];
            foreach ($home['needs'] as $need) {
                $resource = $need['resource_id'];
                $totals[$resource] = ($totals[$resource] ?? 0) + $need['amount'];
                if (!isset($resources[$resource]) || $totals[$resource] * $home['capacity'] > $capacityFor($buildings[$key], $resource)) {
                    throw new DraftError('invalid_definition', "$where/needs", hint: 'Bedarf muss für alle Einwohner im lokalen Lager Platz finden.');
                }
            }
        }
        $seen = [];
        foreach ($civic['offers'] as $i => $offer) {
            $where = "$path/civic/offers/$i";
            if (isset($seen[$offer['id']]) || !isset($buildings[$offer['market']], $resources[$offer['resource_id']])
                || $offer['resource_id'] === $civic['currency'] || $offer['amount'] > $capacityFor($buildings[$offer['market']], $offer['resource_id'])
                || $offer['price'] > $resources[$civic['currency']]['capacity']) {
                throw new DraftError('invalid_definition', $where);
            }
            $seen[$offer['id']] = true;
        }
        if ($goal['kind'] === 'population' && (!$housing || isset($goal['resource']) || isset($goal['destination']) || !isset($goal['amount']) || $goal['amount'] > (($config['scale'] ?? null) === 'large' ? 100 : 40) * max($housing))) {
            throw new DraftError('invalid_definition', "$path/goal");
        }
    }
}
