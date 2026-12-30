<?php

declare(strict_types=1);

namespace App\Authoring;

final class StrategyFactionRules
{
    public static function check(array $config, string $path, array $resources, array $buildings, array $units): void
    {
        $configurations = $config['factions'] ?? null;
        $allowed = ['player','enemy'];
        if ($configurations !== null) {
            if (array_intersect(['opponent','management','operations'], array_keys($config)) !== [] || (!empty($config['research']) && !isset($config['development'])) || array_intersect(['diplomacy','fog','stealth','campaign'], array_keys($config['development'] ?? [])) !== []) {
                throw new DraftError('invalid_definition', "$path/factions", hint:'Mehrparteienprofil erfordert die ausdrücklich unterstützten Grundmodule.');
            }
            $parties = VariantRules::unique($configurations['parties'], 'side', "$path/factions/parties");
            $allowed = array_keys($parties);
            if (array_diff(array_keys($config['development']['factions'] ?? []), $allowed) !== []) {
                throw new DraftError('unknown_reference', "$path/development/factions");
            }
            if (!isset($parties['player'])) {
                throw new DraftError('unknown_reference', "$path/factions/parties");
            }
            foreach ($parties as $side => $party) {
                if ($side === 'player') {
                    if (isset($party['profile']) || isset($party['accepts'])) {
                        throw new DraftError('invalid_definition', "$path/factions/parties");
                    }
                    continue;
                }
                $profile = $party['profile'] ?? null;
                if ($profile === null || isset($profile['local']) !== isset($config['logistics']) || (!empty($profile['trade_offers']) && !isset($profile['local'])) || !array_any($config['starting_buildings'], static fn (array $b): bool => $b['side'] === $side)) {
                    throw new DraftError('invalid_definition', "$path/factions/parties");
                }
                if (count($party['accepts'] ?? []) !== count(array_unique($party['accepts'] ?? []))) {
                    throw new DraftError('duplicate', "$path/factions/parties");
                }
                // Validate the identical existing AI profile schema by its actual own starting region.
                $projected = $config;
                $projected['opponent'] = $profile;
                if (isset($config['development'])) {
                    $projected['development']['factions'] = ['enemy' => $config['development']['factions'][$side] ?? []];
                }
                $projected['starting_buildings'] = array_map(static fn (array $b): array => array_replace($b, ['side' => $b['side'] === $side ? 'enemy' : 'player']), $config['starting_buildings']);
                StrategyOpponentRules::check($projected, "$path/factions/$side", $resources, $buildings, $units);
            }
            $relations = [];
            foreach ($configurations['relations'] ?? [] as $r) {
                if ($r['a'] === $r['b'] || !isset($parties[$r['a']],$parties[$r['b']])) {
                    throw new DraftError('unknown_reference', "$path/factions/relations");
                }
                $key = [$r['a'],$r['b']];
                sort($key);
                $key = implode(':', $key);
                if (isset($relations[$key])) {
                    throw new DraftError('duplicate', "$path/factions/relations");
                }
                $relations[$key] = $r['relation'];
            }
            if (($config['goal']['kind'] ?? '') === 'defeat' && !($config['sandbox'] ?? false) && !isset($config['scenario'])) {
                $opponent = false;
                foreach ($parties as $side => $party) {
                    if ($side === 'player') {
                        continue;
                    }$key = [$side,'player'];
                    sort($key);
                    $opponent = $opponent || ($relations[implode(':', $key)] ?? ($party['team'] === $parties['player']['team'] ? 'allied' : 'hostile')) === 'hostile';
                }
                if (!$opponent) {
                    throw new DraftError('invalid_definition', "$path/factions/relations");
                }
            }
        }
        if ($configurations === null && array_diff(array_keys($config['development']['factions'] ?? []), $allowed) !== []) {
            throw new DraftError('unknown_reference', "$path/development/factions");
        }
        foreach ([...($config['terrain']['tiles'] ?? []),...array_column($config['terrain']['operations'] ?? [], 'change')] as $tile) {
            if (isset($tile['owner']) && !in_array($tile['owner'], [...$allowed,'neutral'], true)) {
                throw new DraftError('unknown_reference', "$path/terrain");
            }
        }
        foreach ($config['scenario']['goals'] ?? [] as $goal) {
            if (isset($goal['side']) && !in_array($goal['side'], $allowed, true)) {
                throw new DraftError('unknown_reference', "$path/scenario/goals");
            }
        }
        foreach ($config['scenario']['triggers'] ?? [] as $trigger) {
            if (isset($trigger['action']['side']) && !in_array($trigger['action']['side'], $allowed, true)) {
                throw new DraftError('unknown_reference', "$path/scenario/triggers");
            }
        }
        foreach ($config['tactics']['safe_points'] ?? [] as $point) {
            if (!in_array($point['side'], $allowed, true)) {
                throw new DraftError('unknown_reference', "$path/tactics/safe_points");
            }
        }
        foreach ([...$config['starting_buildings'],...$config['starting_units']] as $spawn) {
            if (!in_array($spawn['side'], $allowed, true)) {
                throw new DraftError('unknown_reference', "$path/factions/parties");
            }
        }
    }
}
