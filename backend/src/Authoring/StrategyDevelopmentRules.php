<?php

declare(strict_types=1);

namespace App\Authoring;

/** Semantic cross-reference checks for optional technology, factions and exploration. */
final class StrategyDevelopmentRules
{
    public static function check(array $config, string $path, array $resources, array $units, array $buildings, array $tech): void
    {
        $d = $config['development'] ?? null;
        $reference = static function (array $catalog, mixed $id, string $where): void {
            if (!is_string($id) || !isset($catalog[$id])) {
                throw new DraftError('unknown_reference', $where);
            }
        };
        $references = static function (array $values, array $catalog, string $where) use ($reference): void {
            foreach ($values as $i => $id) {
                $reference($catalog, $id, "$where/$i");
            }
        };
        $materials = static function (array $rows, string $where) use ($reference, $resources): void {
            foreach ($rows as $i => $r) {
                $reference($resources, $r['resource_id'], "$where/$i/resource_id");
            }
        };
        if ($d === null) {
            foreach ([...$config['units'], ...$config['buildings'], ...($config['research'] ?? [])] as $entry) {
                if (isset($entry['requires_era']) || isset($entry['grants_era']) || isset($entry['requires_any']) || isset($entry['excludes']) || isset($entry['cancel_refund_percent'])) {
                    throw new DraftError('invalid_definition', "$path/development", hint: 'Erweiterte Forschung benötigt development.');
                }
            }

            return;
        }
        $where = "$path/development";
        $eras = VariantRules::unique($d['eras'] ?? [], 'id', "$where/eras");
        $order = array_flip(array_keys($eras));
        foreach ($d['factions'] ?? [] as $side => $faction) {
            $p = "$where/factions/$side";
            foreach (['start_era', 'end_era'] as $key) {
                if (isset($faction[$key])) {
                    $reference($eras, $faction[$key], "$p/$key");
                }
            }
            if (isset($faction['start_era'], $faction['end_era']) && $order[$faction['start_era']] > $order[$faction['end_era']]) {
                throw new DraftError('invalid_definition', "$p/end_era");
            }
            $references($faction['research'] ?? [], $tech, "$p/research");
            $references($faction['buildings'] ?? [], $buildings, "$p/buildings");
            $references($faction['units'] ?? [], $units, "$p/units");
        }
        foreach (['units', 'buildings', 'research'] as $kind) {
            foreach ($config[$kind] ?? [] as $i => $entry) {
                foreach (['requires_era', 'grants_era'] as $field) {
                    if (isset($entry[$field])) {
                        $reference($eras, $entry[$field], "$path/$kind/$i/$field");
                    }
                }
                if (isset($entry['requires_era'], $entry['grants_era']) && $order[$entry['requires_era']] >= $order[$entry['grants_era']]) {
                    throw new DraftError('invalid_definition', "$path/$kind/$i/grants_era");
                }
                foreach (['requires_any', 'excludes'] as $field) {
                    $references($entry[$field] ?? [], $tech, "$path/$kind/$i/$field");
                    if (in_array($entry['id'], $entry[$field] ?? [], true)) {
                        throw new DraftError('invalid_definition', "$path/$kind/$i/$field");
                    }
                }
            }
        }
        $visiting = $visited = [];
        $visit = static function (string $id) use (&$visit, &$visiting, &$visited, $tech, $path, $config, $buildings): void {
            if (isset($visiting[$id])) {
                throw new DraftError('invalid_definition', "$path/research", hint: 'Auch alternative Forschungszweige dürfen keinen Kreis bilden.');
            }
            if (isset($visited[$id])) {
                return;
            }
            $visiting[$id] = true;
            $facility = $tech[$id]['facility'];
            $startsReady = array_any($config['starting_buildings'], static fn (array $b): bool => $b['side'] === 'player' && $b['type'] === $facility);
            foreach ([...($tech[$id]['requires'] ?? []), ...($tech[$id]['requires_any'] ?? []), ...($startsReady ? [] : ($buildings[$facility]['requires_research'] ?? []))] as $key) {
                $visit($key);
            }
            unset($visiting[$id]);
            $visited[$id] = true;
        };
        foreach (array_keys($tech) as $key) {
            $visit((string) $key);
        }
        $modern = VariantRules::unique($d['modernizations'] ?? [], 'id', "$where/modernizations");
        $edges = [];
        foreach ($modern as $key => $m) {
            $p = "$where/modernizations/$key";
            $catalog = $m['kind'] === 'building' ? $buildings : $units;
            $reference($catalog, $m['from'], "$p/from");
            if ($m['mode'] === 'appearance') {
                if (!isset($m['sprite_asset_id']) || isset($m['to'])) {
                    throw new DraftError('invalid_definition', "$p/sprite_asset_id");
                }
            } else {
                $reference($catalog, $m['to'] ?? null, "$p/to");
                if ($m['to'] === $m['from']) {
                    throw new DraftError('invalid_definition', "$p/to");
                }
                $edges[$m['kind'] . '/' . $m['from']][] = $m['kind'] . '/' . $m['to'];
            }
            $references($m['requires_research'] ?? [], $tech, "$p/requires_research");
            if (isset($m['requires_era'])) {
                $reference($eras, $m['requires_era'], "$p/requires_era");
            }
            if ($m['mode'] !== 'paid' && !empty($m['costs'])) {
                throw new DraftError('invalid_definition', "$p/costs");
            }
            $materials($m['costs'] ?? [], "$p/costs");
        }
        $walk = static function (string $id, array $seen = []) use (&$walk, $where, $edges): void {
            if (isset($seen[$id])) {
                throw new DraftError('invalid_definition', "$where/modernizations", hint: 'Modernisierungen dürfen keinen Kreis bilden.');
            }
            $seen[$id] = true;
            foreach ($edges[$id] ?? [] as $next) {
                $walk($next, $seen);
            }
        };
        foreach (array_keys($edges) as $id) {
            $walk($id);
        }
        $abilities = VariantRules::unique($d['abilities'] ?? [], 'id', "$where/abilities");
        $heroes = VariantRules::unique($d['heroes'] ?? [], 'unit', "$where/heroes");
        foreach ($heroes as $unit => $h) {
            $p = "$where/heroes/$unit";
            $reference($units, (string) $unit, "$p/unit");
            $previous = 0;
            foreach ($h['thresholds'] as $i => $threshold) {
                if ($threshold <= $previous) {
                    throw new DraftError('invalid_definition', "$p/thresholds/$i");
                }
                $previous = $threshold;
            }
            VariantRules::unique($h['talents'], 'id', "$p/talents");
            foreach ($h['talents'] as $i => $talent) {
                if ($talent['level'] > count($h['thresholds']) + 1) {
                    throw new DraftError('out_of_bounds', "$p/talents/$i/level");
                }
                if (isset($talent['ability'])) {
                    $reference($abilities, $talent['ability'], "$p/talents/$i/ability");
                    if ($abilities[$talent['ability']]['unit'] !== $unit) {
                        throw new DraftError('unknown_reference', "$p/talents/$i/ability");
                    }
                }
            }
        }
        foreach ($abilities as $key => $a) {
            $p = "$where/abilities/$key";
            $reference($units, $a['unit'], "$p/unit");
            $references($a['requires_research'] ?? [], $tech, "$p/requires_research");
            $materials($a['costs'], "$p/costs");
            if (isset($a['visual']) && !isset($a['area_radius']) || isset($a['area_radius']) && ($a['target'] === 'self' || ($a['auto'] ?? false))) {
                throw new DraftError('invalid_definition', "$p/area_radius");
            }
            if (isset($a['windup_ticks'], $a['area_radius']) || isset($a['interrupt_on_damage']) && !isset($a['windup_ticks'])) {
                throw new DraftError('invalid_definition', "$p/windup_ticks");
            }
            if (in_array($a['effect'], ['shield', 'slow', 'stun'], true) !== isset($a['duration_ticks']) || ($a['effect'] === 'slow' && $a['amount'] > 90)) {
                throw new DraftError('invalid_definition', "$p/effect");
            }
            if ($a['effect'] === 'dash' && ($a['target'] !== 'ally' || ($a['area_radius'] ?? null) !== 1 || $a['amount'] > 6 || $a['range'] < 1 || $a['range'] > 6 || isset($a['windup_ticks']))
                || $a['effect'] === 'stun' && ($a['target'] !== 'enemy' || $a['amount'] !== 1 || ($a['duration_ticks'] ?? 0) > 120)) {
                throw new DraftError('invalid_definition', "$p/effect");
            }
            if (isset($a['talent']) && !array_any($heroes[$a['unit']]['talents'] ?? [], static fn (array $t): bool => $t['id'] === $a['talent'])) {
                throw new DraftError('unknown_reference', "$p/talent");
            }
        }
        $equipment = VariantRules::unique($d['equipment'] ?? [], 'id', "$where/equipment");
        foreach ($d['loot'] ?? [] as $i => $loot) {
            if (isset($loot['equipment'])) {
                $reference($equipment, $loot['equipment'], "$where/loot/$i/equipment");
            }
        }
        VariantRules::unique($d['encounters'] ?? [], 'id', "$where/encounters");
        foreach ($d['encounters'] ?? [] as $i => $npc) {
            if ($npc['x'] >= $config['columns'] || $npc['y'] >= $config['rows'] || array_any($config['blocked'], static fn (array $p): bool => $p['x'] === $npc['x'] && $p['y'] === $npc['y'])) {
                throw new DraftError('invalid_terrain', "$where/encounters/$i");
            }
            VariantRules::unique($npc['choices'], 'id', "$where/encounters/$i/choices");
            foreach ($npc['choices'] as $j => $choice) {
                $materials($choice['costs'], "$where/encounters/$i/choices/$j/costs");
                if (isset($choice['equipment'])) {
                    $reference($equipment, $choice['equipment'], "$where/encounters/$i/choices/$j/equipment");
                }
            }
        }
        if (isset($d['stealth']) && !isset($d['fog'])) {
            throw new DraftError('invalid_definition', "$where/stealth");
        }
        VariantRules::unique($d['stealth'] ?? [], 'unit', "$where/stealth");
        foreach ($d['stealth'] ?? [] as $i => $entry) {
            $reference($units, $entry['unit'], "$where/stealth/$i/unit");
        }
        if (isset($d['campaign'])) {
            $members = $d['campaign']['members'];
            VariantRules::unique($members, 'spawn', "$where/campaign/members");
            VariantRules::unique($members, 'hero_id', "$where/campaign/members");
            foreach ($members as $i => $member) {
                if (!array_any($config['starting_units'], static fn (array $u): bool => $u['id'] === $member['spawn'] && $u['side'] === 'player' && isset($heroes[$u['type']]))) {
                    throw new DraftError('unknown_reference', "$where/campaign/members/$i/spawn");
                }
            }
        }
        foreach ($abilities as $a) {
            if (isset($a['stacking']) && !in_array($a['effect'], ['shield','slow'], true)) {
                throw new DraftError('invalid_definition', "$where/abilities/stacking");
            }
        }
        VariantRules::unique($d['loot'] ?? [], 'id', "$where/loot");
        foreach ($d['loot'] ?? [] as $i => $loot) {
            if ($loot['x'] >= $config['columns'] || $loot['y'] >= $config['rows'] || array_any($config['blocked'], static fn (array $p): bool => $p['x'] === $loot['x'] && $p['y'] === $loot['y'])) {
                throw new DraftError('invalid_terrain', "$where/loot/$i");
            }
        }
    }
}
