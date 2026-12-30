<?php

declare(strict_types=1);

namespace App\Authoring;

/** Semantic MCP validation for the optional operating/business simulation. */
final class StrategyOperationsRules
{
    private static function fail(string $path, string $hint): never
    {
        throw new DraftError('invalid_definition', $path, hint: $hint);
    }

    private static function key(mixed $id): bool
    {
        return is_string($id) && preg_match('/^[a-zA-Z_][a-zA-Z0-9_-]{0,47}$/D', $id) === 1
            && !in_array($id, ['constructor', 'prototype', '__proto__'], true);
    }

    private static function raster(mixed $value, string $where): void
    {
        if ($value !== null && (!is_string($value) || preg_match('/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|jpe?g|avif)$/iD', $value) !== 1)) {
            self::fail($where, 'Freigegebenes Rastermotiv erforderlich.');
        }
    }

    private static function map(array $rows, string $path): array
    {
        $out = [];
        foreach ($rows as $i => $row) {
            $id = $row['id'] ?? null;
            if (!self::key($id) || isset($out[$id])) {
                self::fail("$path/$i/id", 'Eindeutige, sichere Kennung erforderlich.');
            }
            $out[$id] = $row;
        }
        return $out;
    }

    private static function dag(array $rows, string $path): void
    {
        $done = $active = [];
        $visit = static function (string $id) use (&$visit, &$done, &$active, $rows, $path): void {
            if (isset($active[$id]) || !isset($rows[$id])) {
                self::fail($path, 'Unbekannte oder zyklische Abhängigkeit: '.$id);
            }
            if (isset($done[$id])) {
                return;
            }
            $active[$id] = true;
            foreach ($rows[$id]['requires'] ?? [] as $dep) {
                $visit($dep);
            }
            unset($active[$id]);
            $done[$id] = true;
        };
        foreach (array_keys($rows) as $id) {
            $visit((string) $id);
        }
    }

    public static function check(array $config, string $path, array $resources, array $buildings): void
    {
        $o = $config['operations'] ?? null;
        $goal = $config['goal'];
        if ($o === null) {
            if ($goal['kind'] === 'operations') {
                self::fail("$path/goal", 'Betriebsmodul fehlt.');
            }
            return;
        }
        $base = "$path/operations";
        $sites = [];
        foreach ($config['starting_buildings'] as $s) {
            if ($s['side'] === 'player' && self::key($s['id'])) {
                $sites[$s['id']] = $s;
            }
        }
        $site = static function (string $id, string $where) use ($sites): void {
            if (!isset($sites[$id])) {
                self::fail($where, 'Eigene vorhandene Gebäudekennung erforderlich.');
            }
        };
        $currency = $o['currency'] ?? null;
        if ($currency !== null && !isset($resources[$currency])) {
            self::fail("$base/currency", 'Unbekannte Währung.');
        }
        $materials = static function (array $rows, ?string $at, string $where) use ($resources, $sites, $buildings, $config): void {
            $total = [];
            foreach ($rows as $i => $r) {
                if (!isset($resources[$r['resource_id']])) {
                    self::fail("$where/$i", 'Unbekannter Rohstoff.');
                }
                $total[$r['resource_id']] = ($total[$r['resource_id']] ?? 0) + $r['amount'];
            }
            if ($at === null) {
                return;
            }
            $storage = [];
            foreach ($buildings[$sites[$at]['type']]['storage'] ?? [] as $r) {
                $storage[$r['resource_id']] = $r['capacity'];
            }
            foreach ($total as $id => $n) {
                if (!isset($config['logistics']) || ($storage[$id] ?? 0) < $n) {
                    self::fail($where, 'Lokales Lager und ausreichende Kapazität erforderlich.');
                }
            }
        };
        $roles = self::map($o['roles'] ?? [], "$base/roles");
        $qualifications = $o['qualifications'] ?? [];
        if (count($qualifications) !== count(array_unique($qualifications))) {
            self::fail("$base/qualifications", 'Doppelte Qualifikation.');
        }
        foreach ($qualifications as $q) {
            if (!self::key($q)) {
                self::fail("$base/qualifications", 'Ungültige Qualifikation.');
            }
        }
        $needs = static function (array $rows, string $where) use ($roles, $qualifications): void {
            foreach ($rows as $i => $r) {
                if (!isset($roles[$r['role']]) || (isset($r['qualification']) && !in_array($r['qualification'], $qualifications, true))) {
                    self::fail("$where/$i", 'Unbekannte Rolle oder Qualifikation.');
                }
            }
        };
        $courses = [];
        foreach ($o['training'] ?? [] as $i => $course) {
            if (!in_array($course['qualification'], $qualifications, true) || isset($courses[$course['qualification']])) {
                self::fail("$base/training/$i", 'Eindeutige bekannte Qualifikation erforderlich.');
            }
            if ($course['cost'] > 0 && $currency === null) {
                self::fail("$base/training/$i/cost", 'Währung fehlt.');
            }
            foreach ($course['roles'] ?? [] as $r) {
                if (!isset($roles[$r])) {
                    self::fail("$base/training/$i/roles", 'Unbekannte Rolle.');
                }
            }
            $courses[$course['qualification']] = true;
        }
        $staff = self::map($o['staff'] ?? [], "$base/staff");
        $day = $o['day_ticks'] ?? 1200;
        foreach ($staff as $id => $w) {
            $where = "$base/staff/$id";
            $site($w['home'], "$where/home");
            self::raster($w['sprite_asset_id'] ?? null, "$where/sprite_asset_id");
            $needs([['role' => $w['role']]], "$where/role");
            foreach ($w['qualifications'] ?? [] as $q) {
                if (!in_array($q, $qualifications, true)) {
                    self::fail("$where/qualifications", 'Unbekannte Qualifikation.');
                }
            }
            if (($w['wage'] ?? 0) > 0 && $currency === null) {
                self::fail("$where/wage", 'Währung fehlt.');
            }
            foreach ($w['shifts'] as $i => $shift) {
                if ($shift['start'] >= $shift['end'] || $shift['end'] > $day) {
                    self::fail("$where/shifts/$i", 'Ungültiger Schichtzeitraum.');
                }
                foreach ($w['shifts'] as $j => $other) {
                    if ($i !== $j && $shift['start'] < $other['end'] && $other['start'] < $shift['end']) {
                        self::fail("$where/shifts/$i", 'Überlappende Schichten.');
                    }
                }
                foreach ($shift['breaks'] ?? [] as $b) {
                    if ($b['start'] < $shift['start'] || $b['end'] > $shift['end'] || $b['start'] >= $b['end']) {
                        self::fail("$where/shifts/$i/breaks", 'Pause außerhalb der Schicht.');
                    }
                }
            }
        }
        $vehicles = self::map($o['vehicles'] ?? [], "$base/vehicles");
        $tasks = self::map($o['tasks'] ?? [], "$base/tasks");
        self::dag($tasks, "$base/tasks");
        foreach ($tasks as $id => $t) {
            $where = "$base/tasks/$id";
            $site($t['site'], "$where/site");
            $source = $t['source'] ?? $t['site'];
            $site($source, "$where/source");
            $needs($t['staff'], "$where/staff");
            if (isset($t['escalated_priority']) && (!isset($t['escalate_after_ticks']) || $t['escalated_priority'] < $t['priority'])) {
                self::fail("$where/escalated_priority", 'Eskalationspriorität muss mindestens der Ausgangspriorität entsprechen.');
            }
            $materials($t['materials'] ?? [], $source, "$where/materials");
            if ($t['release_tick'] > $config['duration_ticks'] || (isset($t['deadline_tick']) && ($t['deadline_tick'] <= $t['release_tick'] || $t['deadline_tick'] > $config['duration_ticks']))) {
                self::fail("$where/deadline_tick", 'Ungültige Frist.');
            }
            if (isset($t['vehicle'])) {
                $v = $vehicles[$t['vehicle']] ?? null;
                if (!$v || isset($v['route']) || $v['capacity'] < array_sum(array_column($t['staff'], 'count'))) {
                    self::fail("$where/vehicle", 'Freies Fahrzeug mit ausreichenden Plätzen erforderlich.');
                }
            }
        }
        $calendar = self::map($o['calendar'] ?? [], "$base/calendar");
        self::dag($calendar, "$base/calendar");
        foreach ($calendar as $id => $e) {
            $where = "$base/calendar/$id";
            $site($e['site'], "$where/site");
            $needs($e['staff'] ?? [], "$where/staff");
            if (isset($e['lead_ticks']) && empty($o['calendar_plan'])) {
                self::fail("$where/lead_ticks", 'Vorlauf benötigt Kalenderplanung.');
            }
            $materials($e['materials'] ?? [], $e['site'], "$where/materials");
            if ($e['start_tick'] > $config['duration_ticks'] || (($e['occurrences'] ?? 1) > 1 && !isset($e['repeat_ticks']))) {
                self::fail($where, 'Ungültiger Kalendertermin.');
            }
            if (($e['budget'] ?? 0) > 0 && $currency === null) {
                self::fail("$where/budget", 'Währung fehlt.');
            }
        }
        $utility = $o['utilities'] ?? null;
        if ($utility !== null) {
            $nodes = self::map($utility['nodes'], "$base/utilities/nodes");
            foreach ($nodes as $id => $n) {
                $site($n['building'], "$base/utilities/nodes/$id/building");
                if (!self::key($n['medium']) || ($n['initial'] ?? 0) > ($n['storage'] ?? 0) || (($n['production'] ?? 0) + ($n['demand'] ?? 0) + ($n['storage'] ?? 0) <= 0)) {
                    self::fail("$base/utilities/nodes/$id", 'Ungültiger Netzanschluss.');
                }
            }
            foreach (self::map($utility['links'], "$base/utilities/links") as $id => $l) {
                if ($l['from'] === $l['to'] || !isset($nodes[$l['from']], $nodes[$l['to']]) || $nodes[$l['from']]['medium'] !== $nodes[$l['to']]['medium']) {
                    self::fail("$base/utilities/links/$id", 'Leitung braucht zwei unterschiedliche Anschlüsse desselben Mediums.');
                }
            }
        }
        $assigned = [];
        foreach (self::map($o['sites'] ?? [], "$base/sites") as $id => $branch) {
            foreach ($branch['buildings'] as $building) {
                $site($building, "$base/sites/$id/buildings");
                if (isset($assigned[$building])) {
                    self::fail("$base/sites/$id/buildings", 'Gebäude bereits einer Filiale zugeordnet.');
                }
                $assigned[$building] = true;
            }
            if (($branch['rent'] ?? 0) > 0 && (!$currency || !isset($branch['rent_ticks']))) {
                self::fail("$base/sites/$id/rent", 'Mietintervall und Währung erforderlich.');
            }
        }
        $branches = self::map($o['sites'] ?? [], "$base/sites");
        $seenBranches = [];
        $staffRules = [];
        $inventoryRules = [];
        $purchaseRules = [];
        foreach (self::map($o['branches'] ?? [], "$base/branches") as $id => $manager) {
            $where = "$base/branches/$id";
            $branch = $branches[$manager['site']] ?? null;
            if (!$currency || !$branch || isset($seenBranches[$manager['site']])) {
                self::fail($where, 'Eindeutige Filiale und Währung erforderlich.');
            }
            $seenBranches[$manager['site']] = true;
            foreach ($manager['staff'] ?? [] as $r) {
                $key = $r['building'].':'.$r['role'].':'.($r['qualification'] ?? '');
                if (!in_array($r['building'], $branch['buildings'], true) || isset($staffRules[$key])) {
                    self::fail("$where/staff", 'Personalziel muss zur Filiale gehören.');
                }
                $needs([array_intersect_key($r, array_flip(['role','count','qualification']))], "$where/staff");
                $staffRules[$key] = true;
            }
            foreach ($manager['inventory'] ?? [] as $r) {
                $key = $r['target'].':'.$r['resource_id'];
                $site($r['source'], "$where/inventory/source");
                $site($r['target'], "$where/inventory/target");
                if (!isset($config['logistics']) || $r['source'] === $r['target'] || !in_array($r['target'], $branch['buildings'], true) || isset($inventoryRules[$key])) {
                    self::fail("$where/inventory", 'Eindeutiges Filiallager und externe Quelle erforderlich.');
                }
                $materials([['resource_id' => $r['resource_id'],'amount' => $r['batch'] + $r['reserve']]], $r['source'], "$where/inventory/source");
                $materials([['resource_id' => $r['resource_id'],'amount' => max($r['minimum'], $r['batch'])]], $r['target'], "$where/inventory/target");
                $inventoryRules[$key] = true;
            }
            $offers = array_column($config['civic']['offers'] ?? [], null, 'id');
            foreach ($manager['purchases'] ?? [] as $r) {
                $key = $r['building'].':'.$r['offer'];
                $offer = $offers[$r['offer']] ?? null;
                if (($config['civic']['currency'] ?? null) !== $currency || !$offer || $offer['direction'] !== 'import' || !in_array($r['building'], $branch['buildings'], true) || ($sites[$r['building']]['type'] ?? null) !== $offer['market'] || isset($purchaseRules[$key])) {
                    self::fail("$where/purchases", 'Gültiges Importangebot am eigenen Standort erforderlich.');
                }
                $materials([['resource_id' => $offer['resource_id'],'amount' => $r['minimum']]], $r['building'], "$where/purchases");
                $purchaseRules[$key] = true;
            }
        }
        $routes = self::map($o['routes'] ?? [], "$base/routes");
        foreach ($routes as $id => $r) {
            $where = "$base/routes/$id";
            foreach ($r['stations'] as $station) {
                $site($station, "$where/stations");
            }
            if (count($r['stations']) !== count(array_unique($r['stations']))) {
                self::fail("$where/stations", 'Doppelte Station.');
            }
            if (isset($r['waypoints']) && count($r['waypoints']) !== count($r['stations']) - (empty($r['circular']) ? 1 : 0)) {
                self::fail("$where/waypoints", 'Wegabschnitte müssen zur Stationsfolge passen.');
            }
            if (isset($r['segments']) && count($r['segments']) !== count($r['stations']) - (empty($r['circular']) ? 1 : 0)) {
                self::fail("$where/segments", 'Ein Profil je Streckenabschnitt erforderlich.');
            }
            foreach ($r['segments'] ?? [] as $index => $segment) {
                if (!empty($segment['rail'])) {
                    $points = $r['waypoints'][$index] ?? [];
                    if (!$points) {
                        self::fail("$where/segments/$index", 'Schienen benötigen feste Zellen.');
                    }
                    foreach ($points as $j => $p) {
                        if ($j && abs($p['x'] - $points[$j - 1]['x']) + abs($p['y'] - $points[$j - 1]['y']) !== 1) {
                            self::fail("$where/segments/$index", 'Schienenpunkte müssen aneinandergrenzen.');
                        }
                    }
                }
            }
            foreach ($r['waypoints'] ?? [] as $leg) {
                foreach ($leg as $p) {
                    if ($p['x'] >= $config['columns'] || $p['y'] >= $config['rows']) {
                        self::fail("$where/waypoints", 'Weg außerhalb der Karte.');
                    }
                }
            }
            foreach ($r['cargo'] ?? [] as $i => $cargo) {
                if ($cargo['source'] === $cargo['target'] || !in_array($cargo['source'], $r['stations'], true) || !in_array($cargo['target'], $r['stations'], true)) {
                    self::fail("$where/cargo/$i", 'Quelle und Ziel müssen verschiedene Stationen sein.');
                }
                $material = ['resource_id' => $cargo['resource_id'], 'amount' => $cargo['amount']];
                $materials([$material], $cargo['source'], "$where/cargo/$i");
                $materials([$material], $cargo['target'], "$where/cargo/$i");
            }
        }
        foreach ($vehicles as $id => $v) {
            $site($v['home'], "$base/vehicles/$id/home");
            self::raster($v['sprite_asset_id'] ?? null, "$base/vehicles/$id/sprite_asset_id");
            if (isset($v['departure_offset_ticks']) && empty($routes[$v['route'] ?? '']['scheduled'])) {
                self::fail("$base/vehicles/$id/departure_offset_ticks", 'Nur bei Fahrplan.');
            }
            if (isset($v['carriages']) && (!isset($v['route']) || $v['capacity'] + array_sum(array_column($v['carriages'], 'capacity')) > 100000)) {
                self::fail("$base/vehicles/$id/carriages", 'Verband benötigt eine Route und begrenzte Kapazität.');
            }
            foreach ($v['carriages'] ?? [] as $i => $car) {
                self::raster($car['sprite_asset_id'] ?? null, "$base/vehicles/$id/carriages/$i/sprite_asset_id");
            }
            if (isset($v['route']) && (!isset($routes[$v['route']]) || !in_array($v['home'], $routes[$v['route']]['stations'], true))) {
                self::fail("$base/vehicles/$id/route", 'Startstation liegt nicht an der Route.');
            }
        }
        $seen = [];
        foreach ($o['interiors'] ?? [] as $i => $interior) {
            $where = "$base/interiors/$i";
            $site($interior['building'], "$where/building");
            if (isset($seen[$interior['building']])) {
                self::fail($where, 'Doppelter Grundriss.');
            }
            $seen[$interior['building']] = true;
            foreach ($interior['furniture'] as $d) {
                $materials($d['costs'] ?? [], null, "$where/furniture");
                self::raster($d['sprite_asset_id'] ?? null, "$where/furniture/sprite_asset_id");
            }
            foreach ($interior['floors'] as $f) {
                self::raster($f['surface_asset_id'] ?? null, "$where/floors/surface_asset_id");
            }
            self::interior($interior, $where);
        }
        $products = self::map($o['products'] ?? [], "$base/products");
        foreach ($products as $id => $p) {
            $where = "$base/products/$id";
            $site($p['site'], "$where/site");
            $needs($p['staff'] ?? [], "$where/staff");
            if (!isset($resources[$p['currency'] ?? $currency ?? '']) || ($p['price_limit'] ?? $p['price']) < $p['price']) {
                self::fail("$where/price", 'Preisgrenze oder Währung ungültig.');
            }
            $materials([$p['output']], $p['site'], "$where/output");
            if (isset($p['project_slot']) && in_array($p['project_slot'], ['__proto__', 'constructor', 'prototype'], true)) {
                self::fail("$where/project_slot", 'Ungültiger Projektplatz.');
            }
            $board = $p['board'];
            if (!isset($board['definition_id'], $board['definition_revision']) || isset($board['store_slot']) || isset($board['restore_slot']) || !in_array($board['mode'], ['free_design', 'assembly', 'configuration', 'guided_assembly'], true)) {
                self::fail("$where/board", 'Versionierte eigenständige Montage-Definition erforderlich.');
            }
            AssemblyRules::check('assembly_composer', $board, "$where/board");
            $parts = self::map($board['parts'], "$where/board/parts");
            $used = [];
            foreach ($p['ingredients'] as $i => $r) {
                if (!isset($parts[$r['part']])) {
                    self::fail("$where/ingredients/$i", 'Unbekanntes Montageteil.');
                }
                $used[$r['part']] = true;
                $materials([['resource_id' => $r['resource_id'], 'amount' => $r['amount']]], $p['site'], "$where/ingredients/$i");
            }
            if (array_diff_key($parts, $used) !== []) {
                self::fail("$where/ingredients", 'Materialliste für jedes Montageteil erforderlich.');
            }
        }
        if ($goal['kind'] === 'operations') {
            $selectors = array_intersect(['task', 'event', 'product'], array_keys($goal));
            if (count($selectors) > 1 || isset($goal['resource']) || isset($goal['destination'])) {
                self::fail("$path/goal", 'Ein Betriebsziel wählen.');
            }
            if (!$selectors && !$tasks) {
                self::fail("$path/goal", 'Mindestens eine Aufgabe erforderlich.');
            }
            if (isset($goal['task']) && !isset($tasks[$goal['task']]) || isset($goal['event']) && !isset($calendar[$goal['event']]) ||
                isset($goal['product']) && (!isset($products[$goal['product']]) || !isset($goal['amount']) || $goal['amount'] > 48)) {
                self::fail("$path/goal", 'Unbekanntes Betriebsziel.');
            }
        }
    }

    /** Floor geometry and connected walkable interaction positions. */
    private static function interior(array $i, string $path): void
    {
        $floors = self::map($i['floors'], "$path/floors");
        $catalog = self::map($i['furniture'], "$path/furniture");
        $placed = self::map($i['initial'], "$path/initial");
        $occupied = $reserved = $walls = $doors = $entries = $stairs = [];
        $key = static fn (string $floor, array $p): string => $floor.':'.$p['x'].','.$p['y'];
        $inside = static fn (string $floor, array $p): bool => isset($floors[$floor]) && $p['x'] >= 0 && $p['y'] >= 0 && $p['x'] < $floors[$floor]['columns'] && $p['y'] < $floors[$floor]['rows'];
        foreach ($floors as $floor => $f) {
            foreach (['entry','walls','doors'] as $kind) {
                foreach ($f[$kind] ?? [] as $p) {
                    if (!$inside($floor, $p)) {
                        self::fail("$path/floors/$floor/$kind", 'Feld außerhalb des Grundrisses.');
                    }
                    $k = $key($floor, $p);
                    if ($kind === 'entry') {
                        $entries[$k] = [$floor,$p];
                        $reserved[$k] = true;
                    }
                    if ($kind === 'walls') {
                        $walls[$k] = true;
                    }
                    if ($kind === 'doors') {
                        $doors[$k] = [$floor,$p];
                        $reserved[$k] = true;
                    }
                }
            }
        }
        foreach ($i['stairs'] ?? [] as $stair) {
            $a = $stair['from'];
            $b = $stair['to'];
            if ($a['floor'] === $b['floor'] || !$inside($a['floor'], $a['cell']) || !$inside($b['floor'], $b['cell'])) {
                self::fail("$path/stairs", 'Ungültige Treppe.');
            }
            $ka = $key($a['floor'], $a['cell']);
            $kb = $key($b['floor'], $b['cell']);
            $reserved[$ka] = $reserved[$kb] = true;
            $stairs[$ka][] = [$b['floor'],$b['cell']];
            $stairs[$kb][] = [$a['floor'],$a['cell']];
        }
        $access = [];
        $directions = ['north','east','south','west'];
        foreach ($placed as $id => $p) {
            $d = $catalog[$p['type']] ?? null;
            $floor = $p['floor'];
            if (isset($p['group']) && !self::key($p['group'])) {
                self::fail("$path/initial/$id/group", 'Ungültige Sitzgruppe.');
            }
            if (!$d || !isset($floors[$floor])) {
                self::fail("$path/initial/$id", 'Unbekanntes Möbel oder Ebene.');
            }
            $rotate = ($p['rotation'] % 180) !== 0;
            $w = $rotate ? $d['height'] : $d['width'];
            $h = $rotate ? $d['width'] : $d['height'];
            for ($x = $p['x'];$x < $p['x'] + $w;$x++) {
                for ($y = $p['y'];$y < $p['y'] + $h;$y++) {
                    $cell = ['x' => $x,'y' => $y];
                    $k = $key($floor, $cell);
                    if (!$inside($floor, $cell) || isset($walls[$k]) || isset($reserved[$k]) || isset($occupied[$k])) {
                        self::fail("$path/initial/$id", 'Möbel kollidiert mit Wand, Tür oder Möbel.');
                    }
                    $occupied[$k] = true;
                }
            }
            $side = $directions[(array_search($d['access'], $directions, true) + intdiv($p['rotation'], 90)) % 4];
            $access[$id] = [];
            if ($side === 'north' || $side === 'south') {
                for ($x = $p['x'];$x < $p['x'] + $w;$x++) {
                    $access[$id][] = $key($floor, ['x' => $x,'y' => $side === 'north' ? $p['y'] - 1 : $p['y'] + $h]);
                }
            } else {
                for ($y = $p['y'];$y < $p['y'] + $h;$y++) {
                    $access[$id][] = $key($floor, ['x' => $side === 'west' ? $p['x'] - 1 : $p['x'] + $w,'y' => $y]);
                }
            }
        }
        $seen = [];
        $queue = [];
        $push = static function (string $floor, array $p) use (&$seen, &$queue, $inside, $key, $walls, $doors, $occupied): void {
            $k = $key($floor, $p);
            if (!$inside($floor, $p) || isset($seen[$k]) || isset($occupied[$k]) || (isset($walls[$k]) && !isset($doors[$k]))) {
                return;
            }
            $seen[$k] = true;
            $queue[] = [$floor,$p];
        };
        foreach ($entries as [$floor,$p]) {
            $push($floor, $p);
        }
        if (!$queue) {
            self::fail("$path/floors", 'Erreichbarer Eingang fehlt.');
        }
        for ($j = 0;$j < count($queue);$j++) {
            [$floor,$p] = $queue[$j];
            foreach ([[0,-1],[1,0],[0,1],[-1,0]] as [$dx,$dy]) {
                $push($floor, ['x' => $p['x'] + $dx,'y' => $p['y'] + $dy]);
            }
            foreach ($stairs[$key($floor, $p)] ?? [] as [$target,$cell]) {
                $push($target, $cell);
            }
        }
        foreach ($doors as $k => $_) {
            if (!isset($seen[$k])) {
                self::fail("$path/floors", 'Tür nicht erreichbar.');
            }
        }
        foreach ($access as $id => $keys) {
            if (!array_intersect($keys, array_keys($seen))) {
                self::fail("$path/initial/$id", 'Interaktionsseite nicht erreichbar.');
            }
        }
    }
}
