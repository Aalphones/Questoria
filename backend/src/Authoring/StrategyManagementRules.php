<?php

declare(strict_types=1);

namespace App\Authoring;

/** Semantic checks for optional service/visitor simulation on the same strategy clock/grid. */
final class StrategyManagementRules
{
    public static function check(array $config, string $path, array $resources, array $buildings): void
    {
        $management = $config['management'] ?? null;
        $goal = $config['goal'];
        if ($management === null) {
            if ($goal['kind'] === 'management') {
                throw new DraftError('missing_value', "$path/management");
            }
            return;
        }
        $where = "$path/management";
        if (!isset($resources[$management['currency']])) {
            throw new DraftError('unknown_reference', "$where/currency");
        }
        $sites = array_column($config['starting_buildings'], null, 'id');
        $profiles = VariantRules::unique($management['profiles'], 'id', "$where/profiles");
        $arrivals = VariantRules::unique($management['arrivals'], 'id', "$where/arrivals");
        $offers = VariantRules::unique($management['offers'], 'id', "$where/offers");
        StrategyMarketRules::check($config, "$where/market", $arrivals, $offers);
        $tickets = VariantRules::unique($management['tickets'] ?? [], 'id', "$where/tickets");
        $reservations = VariantRules::unique($management['reservations'] ?? [], 'id', "$where/reservations");
        $zones = VariantRules::unique($management['zones'] ?? [], 'id', "$where/zones");
        VariantRules::unique($management['contracts'] ?? [], 'id', "$where/contracts");
        $roles = array_column($config['operations']['roles'] ?? [], null, 'id');
        $interiors = array_column($config['operations']['interiors'] ?? [], null, 'building');
        $occupied = [];
        $bridges = [];
        $surfaces = [];
        foreach ($config['terrain']['tiles'] ?? [] as $tile) {
            $surfaces[$tile['x'] . ',' . $tile['y']] = $tile['surface'];
        }
        $forts = array_column($config['terrain']['fortifications'] ?? [], null, 'building');
        foreach ($config['blocked'] as $cell) {
            $occupied[$cell['x'] . ',' . $cell['y']] = true;
        }
        foreach ($sites as $site) {
            $b = $buildings[$site['type']];
            $rotated = in_array($site['rotation'] ?? 0, [90,270], true);
            $width = $rotated ? $b['height'] : $b['width'];
            $height = $rotated ? $b['width'] : $b['height'];
            for ($y = $site['y']; $y < $site['y'] + $height; ++$y) {
                for ($x = $site['x']; $x < $site['x'] + $width; ++$x) {
                    $fort = $forts[$site['type']]['kind'] ?? null;
                    if ($fort === 'bridge') {
                        $bridges["$x,$y"] = true;
                    } elseif ($fort !== 'ramp') {
                        $occupied["$x,$y"] = true;
                    }
                }
            }
        }
        $passable = static fn (array $p): bool => $p['x'] >= 0 && $p['x'] < $config['columns'] && $p['y'] >= 0 && $p['y'] < $config['rows'] && !isset($occupied[$p['x'] . ',' . $p['y']]) && (isset($bridges[$p['x'] . ',' . $p['y']]) || ($surfaces[$p['x'] . ',' . $p['y']] ?? 'land') === 'land');
        $point = static function (array $p, string $pointer) use ($passable): void {
            if (!$passable($p)) {
                throw new DraftError('invalid_terrain', $pointer, hint: 'Erreichbare freie Zelle verwenden.');
            }
        };
        $point($management['exit'], "$where/exit");
        if (isset($management['analytics'])) {
            $analytics = $management['analytics'];
            if (isset($analytics['active_cohort_groups']) && ($analytics['detail'] ?? '') !== 'statistical') {
                throw new DraftError('invalid_value', "$where/analytics/active_cohort_groups", hint: 'Einlassgruppen nur bei statistischer Detailstufe.');
            }
            VariantRules::unique($analytics['campaigns'] ?? [], 'id', "$where/analytics/campaigns");
            foreach ($analytics['windows'] ?? [] as $i => $window) {
                if ($window['end_tick'] < $window['start_tick'] || $window['end_tick'] > $config['duration_ticks'] || (isset($window['arrival']) && !isset($arrivals[$window['arrival']]))) {
                    throw new DraftError('invalid_definition', "$where/analytics/windows/$i");
                }
            }
            foreach ($analytics['campaigns'] ?? [] as $i => $campaign) {
                if (isset($campaign['arrival']) && !isset($arrivals[$campaign['arrival']])) {
                    throw new DraftError('unknown_reference', "$where/analytics/campaigns/$i/arrival");
                }
            }
        }
        $needKeys = [];
        foreach ($profiles as $key => $p) {
            $needs = VariantRules::unique($p['needs'], 'id', "$where/profiles/$key/needs");
            foreach ($needs as $id => $n) {
                $needKeys[$id] = true;
                if ($n['initial'] > $n['max']) {
                    throw new DraftError('out_of_bounds', "$where/profiles/$key/needs/$id/initial");
                }
            }
        }
        foreach ($arrivals as $key => $a) {
            if (!isset($profiles[$a['profile']]) || (isset($a['reservation']) && !isset($reservations[$a['reservation']]))) {
                throw new DraftError('unknown_reference', "$where/arrivals/$key");
            }
            if (isset($a['site']) && (!isset($management['analytics']) || !array_any($config['operations']['sites'] ?? [], static fn (array $site): bool => $site['id'] === $a['site']))) {
                throw new DraftError('unknown_reference', "$where/arrivals/$key/site");
            }
            if ($a['start_tick'] > $config['duration_ticks'] || $a['size'] > ($management['path_capacity'] ?? 100)) {
                throw new DraftError('out_of_bounds', "$where/arrivals/$key");
            }
            $point($a['entry'], "$where/arrivals/$key/entry");
        }
        foreach ($zones as $key => $zone) {
            $seen = [];
            foreach ($zone['cells'] as $i => $cell) {
                $point($cell, "$where/zones/$key/cells/$i");
                $id = $cell['x'] . ',' . $cell['y'];
                if (isset($seen[$id])) {
                    throw new DraftError('duplicate', "$where/zones/$key/cells/$i");
                }
                $seen[$id] = true;
            }
        }
        foreach ($offers as $key => $o) {
            $pointer = "$where/offers/$key";
            $site = $sites[$o['site']] ?? null;
            if ($site === null || $site['side'] !== 'player') {
                throw new DraftError('unknown_reference', "$pointer/site");
            }
            $point($o['entry'], "$pointer/entry");
            if (($o['min_batch'] ?? 1) > $o['capacity']) {
                throw new DraftError('out_of_bounds', "$pointer/min_batch");
            }
            if (isset($o['role']) && !isset($roles[$o['role']])) {
                throw new DraftError('unknown_reference', "$pointer/role");
            }
            if (isset($o['interior_object']) && !array_any($interiors[$o['site']]['initial'] ?? [], static fn (array $f): bool => $f['id'] === $o['interior_object'])) {
                throw new DraftError('unknown_reference', "$pointer/interior_object");
            }
            if (isset($o['ride'])) {
                $ride = $o['ride'];
                $routes = array_column($config['operations']['routes'] ?? [], null, 'id');
                $route = $routes[$ride['route']] ?? null;
                if ($route === null || $ride['from'] !== $o['site'] || $ride['from'] === $ride['to']
                    || !in_array($ride['from'], $route['stations'], true) || !in_array($ride['to'], $route['stations'], true)
                    || $o['capacity'] > 40 || !array_any($config['operations']['vehicles'] ?? [], static fn (array $v): bool => $v['route'] === $ride['route'] && $v['capacity'] >= $o['capacity'])) {
                    throw new DraftError('unknown_reference', "$pointer/ride", hint: 'Fahrt braucht passende Strecke, Haltestellen und Fahrzeugkapazität.');
                }
                $point($ride['exit'], "$pointer/ride/exit");
            }
            foreach (['ticket_sale', 'requires_ticket'] as $field) {
                if (isset($o[$field]) && !isset($tickets[$o[$field]])) {
                    throw new DraftError('unknown_reference', "$pointer/$field");
                }
            }
            if (isset($o['zone']) && !isset($zones[$o['zone']]) && !array_any($tickets, static fn (array $t): bool => ($t['zone'] ?? null) === $o['zone'])) {
                throw new DraftError('unknown_reference', "$pointer/zone");
            }
            $steps = VariantRules::unique($o['process'] ?? [], 'id', "$pointer/process");
            if (array_sum(array_column($steps, 'ticks')) > 6000) {
                throw new DraftError('out_of_bounds', "$pointer/process");
            }
            $materials = $o['materials'] ?? [];
            foreach ($steps as $step) {
                array_push($materials, ...($step['materials'] ?? []));
            }
            foreach ($materials as $i => $material) {
                if (!isset($resources[$material['resource_id']])) {
                    throw new DraftError('unknown_reference', "$pointer/materials/$i/resource_id");
                }
            }
            foreach ($o['fulfill'] ?? [] as $i => $f) {
                if (!isset($needKeys[$f['need']])) {
                    throw new DraftError('unknown_reference', "$pointer/fulfill/$i/need");
                }
            }
        }
        foreach ($reservations as $id => $r) {
            if (!isset($offers[$r['offer']])) {
                throw new DraftError('unknown_reference', "$where/reservations/$id/offer");
            }
            if ($r['end_tick'] < $r['start_tick'] || $r['end_tick'] > $config['duration_ticks']) {
                throw new DraftError('out_of_bounds', "$where/reservations/$id/end_tick");
            }
        }
        foreach ($management['contracts'] ?? [] as $i => $contract) {
            if ($contract['due_tick'] > $config['duration_ticks']) {
                throw new DraftError('out_of_bounds', "$where/contracts/$i/due_tick");
            }
        }
        // Shared raster's four-neighbour traversal; all arrivals must reach an offer and exit.
        $reachable = static function (array $start) use ($passable): array {
            $queue = [$start];
            $seen = [$start['x'] . ',' . $start['y'] => true];
            for ($i = 0; $i < count($queue); ++$i) {
                $p = $queue[$i];
                foreach ([[0, -1], [1, 0], [0, 1], [-1, 0]] as [$dx, $dy]) {
                    $next = ['x' => $p['x'] + $dx, 'y' => $p['y'] + $dy];
                    $key = $next['x'] . ',' . $next['y'];
                    if (!isset($seen[$key]) && $passable($next)) {
                        $seen[$key] = true;
                        $queue[] = $next;
                    }
                }
            }
            return $seen;
        };
        foreach ($arrivals as $key => $a) {
            $cells = $reachable($a['entry']);
            if (!isset($cells[$management['exit']['x'] . ',' . $management['exit']['y']])
                || !array_any($offers, static fn (array $offer): bool => isset($cells[$offer['entry']['x'] . ',' . $offer['entry']['y']]))) {
                throw new DraftError('invalid_terrain', "$where/arrivals/$key/entry", hint: 'Ankunft muss Station und Ausgang erreichen.');
            }
        }
        if ($goal['kind'] === 'management') {
            if (!isset($goal['metric'], $goal['amount']) || isset($goal['resource']) || isset($goal['destination'])
                || ($goal['metric'] === 'satisfaction' && $goal['amount'] > 100)) {
                throw new DraftError('invalid_definition', "$path/goal");
            }
        }
    }
}
