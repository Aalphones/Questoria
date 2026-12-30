<?php

declare(strict_types=1);

namespace App\Authoring;

/** Solo AI profile constraints only, no game simulation or network participant. */
final class StrategyOpponentRules
{
    public static function check(array $config, string $path, array $resources, array $buildings, array $units): void
    {
        $ai = $config['opponent'] ?? null;
        if ($ai === null) {
            return;
        }
        if (!array_any($config['starting_buildings'], static fn (array $b): bool => $b['side'] === 'enemy')) {
            throw new DraftError('invalid_definition', "$path/opponent", hint: 'Ein eigenes Startgebäude für den autonomen Gegner ist nötig.');
        }
        foreach (['initial', 'reserve'] as $part) {
            $sum = [];
            foreach ($ai[$part] as $i => $m) {
                $key = $m['resource_id'];
                $sum[$key] = ($sum[$key] ?? 0) + $m['amount'];
                if (!isset($resources[$key]) || $sum[$key] > $resources[$key]['capacity']) {
                    throw new DraftError('invalid_definition', "$path/opponent/$part/$i");
                }
            }
        }
        if (isset($ai['local'])) {
            if (!isset($config['logistics'])) {
                throw new DraftError('invalid_definition', "$path/opponent/local");
            }
            $projected = $config;
            unset($projected['opponent']);
            $projected['goal'] = ['kind' => 'defeat'];
            foreach ($projected['starting_buildings'] as &$site) {
                if ($site['side'] === 'player') {
                    $site['side'] = 'enemy';
                    unset($site['stock']);
                } else {
                    $site['side'] = 'player';
                }
            }
            unset($site);
            $projected['logistics']['starting_routes'] = $ai['local']['starting_routes'] ?? [];
            $projected['logistics']['max_carriers'] = $ai['local']['max_carriers'] ?? $projected['logistics']['max_carriers'];
            if (isset($ai['local']['plans'])) {
                $projected['logistics']['plans'] = $ai['local']['plans'];
            } else {
                unset($projected['logistics']['plans']);
            }
            StrategyLogisticsRules::check($projected, "$path/opponent/local", $resources, $buildings);
            StrategyEconomyRules::check($projected, "$path/opponent/local", $resources, $buildings);
        }
        $faction = $config['development']['factions']['enemy'] ?? [];
        foreach (['building_targets' => [$buildings, 'buildings', 'max_buildings'], 'unit_targets' => [$units, 'units', 'max_units']] as $group => [$types, $allow, $limit]) {
            $seen = [];
            foreach ($ai[$group] ?? [] as $i => $row) {
                $type = $row['type'];
                if (!isset($types[$type]) || isset($seen[$type]) || $row['count'] > $ai[$limit] || isset($faction[$allow]) && !in_array($type, $faction[$allow], true)) {
                    throw new DraftError('invalid_definition', "$path/opponent/$group/$i");
                }
                $seen[$type] = true;
            }
        }
        $techs = array_column($config['research'] ?? [], 'id');
        $seen = [];
        foreach ($ai['research_priority'] ?? [] as $i => $key) {
            if (!isset($config['development']) || !in_array($key, $techs, true) || isset($seen[$key]) || isset($faction['research']) && !in_array($key, $faction['research'], true)) {
                throw new DraftError('invalid_definition', "$path/opponent/research_priority/$i");
            }
            $seen[$key] = true;
        }
        $offers = array_column($config['civic']['offers'] ?? [], 'id');
        $prices = array_column($config['economy']['prices'] ?? [], 'offer');
        $seen = [];
        foreach ($ai['trade_offers'] ?? [] as $i => $key) {
            if (!in_array($key, $offers, true) || !in_array($key, $prices, true) || isset($seen[$key])) {
                throw new DraftError('invalid_definition', "$path/opponent/trade_offers/$i");
            }
            $seen[$key] = true;
        }
    }
}
