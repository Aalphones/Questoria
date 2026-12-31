<?php

declare(strict_types=1);

namespace App\Authoring;

/** Authored solo MOBA references only; combat remains in the browser. */
final class StrategyMobaRules
{
    public static function check(array $config, string $path, array $resources, array $buildings, array $units): void
    {
        if (!isset($config['moba'])) {
            return;
        }
        $m = $config['moba'];
        $path .= '/moba';
        $deny = static fn (string $field, string $hint) => throw new DraftError('invalid_definition', "$path/$field", hint: $hint);
        if (($config['goal']['kind'] ?? '') !== 'defeat' || ($config['flow']['mode'] ?? 'realtime') !== 'realtime' || ($config['sandbox'] ?? false)
            || array_intersect(['scenario', 'opponent', 'factions', 'management', 'operations', 'logistics', 'civic', 'economy', 'tactics'], array_keys($config)) !== []
            || !isset($config['development']) || !empty($config['research']) || isset($config['development']['campaign']) || isset($config['development']['diplomacy'])
            || !empty($config['development']['modernizations']) || !empty($config['terrain']['operations'])
            || array_any($config['terrain']['movement'] ?? [], static fn (array $p): bool => $p['kind'] !== 'land' || ($p['width'] ?? 1) !== 1 || isset($p['transport']))
            || array_any($config['buildings'], static fn (array $b): bool => !empty($b['trains']))) {
            $deny('heroes', 'Die Lane-Arena ist ein eigenes Solo-Profil mit festem Heldenaufgebot und Echtzeitentwicklung; keine Bau-, Transport-, Forschungs- oder Wirtschaftsmodule mischen.');
        }
        $starts = array_column($config['starting_units'], null, 'id');
        $structures = array_column($config['starting_buildings'], null, 'id');
        $heroTypes = array_column($config['development']['heroes'] ?? [], null, 'unit');
        $core = $structures[$m['enemy_core']] ?? null;
        $home = $structures[$config['protect']] ?? null;
        if (($core['side'] ?? null) !== 'enemy' || ($home['side'] ?? null) !== 'player') {
            $deny('enemy_core', 'Eigenes Hauptziel und gegnerischen Kern als konkrete Startgebäude wählen.');
        }
        $roster = VariantRules::unique($m['heroes'], 'unit', "$path/heroes");
        if (count($roster) !== count($starts) || !isset($roster[$m['player_hero']]) || ($starts[$m['player_hero']]['side'] ?? null) !== 'player'
            || !array_any($starts, static fn (array $h): bool => $h['side'] === 'enemy')) {
            $deny('player_hero', 'Genau eine direkt steuerbare eigene Startfigur sowie gegnerische KI-Helden vorsehen. Alle Startfiguren gehören zur Heldenliste.');
        }
        $lanes = VariantRules::unique($m['lanes'], 'id', "$path/lanes");
        foreach ($roster as $hero) {
            if (!isset($starts[$hero['unit']], $lanes[$hero['lane']]) || !isset($heroTypes[$starts[$hero['unit']]['type']])) {
                $deny('heroes', 'Jede Heldenkennung muss auf Startfigur, Heldenentwicklung und Lane verweisen.');
            }
        }
        if (isset($m['selection'])) {
            $selection = $m['selection'];
            $positions = VariantRules::unique($selection['positions'], 'id', "$path/selection/positions");
            if (count($roster) !== 10 || !array_all($selection['characters'], static fn (string $t): bool => isset($heroTypes[$t], $units[$t]))
                || array_any($positions, static fn (array $p): bool => !isset($lanes[$p['lane']]))
                || array_any($positions, static fn (array $p): bool => ($p['kind'] ?? '') === 'jungle') && empty($m['camps'])) {
                $deny('selection', 'Fünf Positionen pro Team, vorhandene Heldenkataloge und für Dschungelrollen echte neutrale Lager vorsehen.');
            }
            foreach (['player', 'enemy'] as $side) {
                $used = [];
                foreach ($roster as $hero) {
                    if ($starts[$hero['unit']]['side'] !== $side) {
                        continue;
                    }
                    $role = $hero['position'] ?? '';
                    if (!isset($positions[$role]) || isset($used[$role]) || $positions[$role]['lane'] !== $hero['lane'] || !in_array($starts[$hero['unit']]['type'], $selection['characters'], true)) {
                        $deny('heroes', 'Jede Position ist pro Team genau einmal belegt; Startfiguren stammen aus dem Heldenkatalog.');
                    }
                    $used[$role] = true;
                }
                if (count($used) !== 5) {
                    $deny('heroes', 'Fünf Startpositionen pro Team.');
                }
            }
            foreach ($selection['characters'] as $type) {
                if (count(array_filter($config['development']['abilities'] ?? [], static fn (array $a): bool => $a['unit'] === $type)) !== 4 || !array_any($m['passives'] ?? [], static fn (array $p): bool => $p['unit'] === $type)) {
                    $deny('selection/characters', 'Pro auswählbarem MOBA-Helden vier aktive Fähigkeiten und eine echte passive Fähigkeit.');
                }
            }
        } elseif (array_any($roster, static fn (array $h): bool => isset($h['position']))) {
            $deny('heroes', 'Position nur mit Helden-/Positionsauswahl angeben.');
        }
        $dist = static function (array $p, array $b) use ($buildings): int {
            $d = $buildings[$b['type']];
            $w = $d['width'];
            $h = $d['height'];
            if (in_array($b['rotation'] ?? 0, [90, 270], true)) {
                [$w, $h] = [$h, $w];
            }
            return max(0, $b['x'] - $p['x'], $p['x'] - ($b['x'] + $w - 1)) + max(0, $b['y'] - $p['y'], $p['y'] - ($b['y'] + $h - 1));
        };
        $towerIds = [];
        foreach ($m['lanes'] as $i => $lane) {
            foreach (['player', 'enemy'] as $side) {
                foreach ($lane[$side . '_towers'] ?? [] as $tower) {
                    if (($structures[$tower]['side'] ?? null) !== $side || $tower === $config['protect'] || $tower === $m['enemy_core'] || isset($towerIds[$tower])
                        || !array_any($config['terrain']['fortifications'] ?? [], static fn (array $f): bool => $f['building'] === ($structures[$tower]['type'] ?? null) && $f['kind'] === 'tower' && isset($f['weapon']))) {
                        $deny("lanes/$i/{$side}_towers", 'Eindeutige bewaffnete Starttürme der eigenen Lane in Front-zu-Kern-Reihenfolge angeben.');
                    }
                    $towerIds[$tower] = true;
                }
            }
            $a = $lane['minion'];
            $b = $lane['enemy_minion'] ?? $a;
            $own = [$a, ...($lane['minions'] ?? [])];
            $other = [$b, ...($lane['enemy_minions'] ?? (isset($lane['enemy_minion']) ? [] : ($lane['minions'] ?? [])))];
            $types = array_unique([...$own, ...$other]);
            if (array_any($types, static fn (string $type): bool => !isset($units[$type]) || isset($heroTypes[$type]))) {
                $deny("lanes/$i/minion", 'Wellen verwenden keine Heldenentwicklung und nur vorhandene Einheitentypen.');
            }
            $visited = [];
            foreach ($lane['path'] as $j => $p) {
                $key = $p['x'] . ',' . $p['y'];
                if (isset($visited[$key]) || $p['x'] >= $config['columns'] || $p['y'] >= $config['rows']
                    || array_any($config['blocked'], static fn (array $q): bool => $q['x'] === $p['x'] && $q['y'] === $p['y'])
                    || array_any($structures, static fn (array $s): bool => $dist($p, $s) === 0)
                    || array_any($types, static fn (string $type): bool => !StrategyTerrainRules::unitGround($config, $type, $p))) {
                    $deny("lanes/$i/path/$j", 'Lane-Wegpunkte müssen freie, eindeutige erreichbare Landfelder sein.');
                }
                $visited[$key] = true;
            }
            if (array_any($other, static fn (string $type): bool => $dist($lane['path'][0], $home) > $units[$type]['range']) || array_any($own, static fn (string $type): bool => $dist($lane['path'][count($lane['path']) - 1], $core) > $units[$type]['range'])) {
                $deny("lanes/$i/path", 'Beide Lane-Endpunkte in Angriffsreichweite des jeweiligen Kerns legen.');
            }
        }
        $passives = [];
        foreach ($m['passives'] ?? [] as $i => $p) {
            $kind = $p['kind'];
            if (!isset($heroTypes[$p['unit']]) || isset($passives[$p['unit']])
                || ($kind === 'move_speed' ? $p['amount'] > 50 || isset($p['cooldown_ticks']) || isset($p['duration_ticks']) : !isset($p['cooldown_ticks']) || ($kind === 'low_health_shield') !== isset($p['duration_ticks']))) {
                $deny("passives/$i", 'Einmalige passive Fähigkeit je Held. Bewegung in Prozent bis 50; andere Motive benötigen Abklingzeit, Schutz zusätzlich Dauer.');
            }
            $passives[$p['unit']] = true;
        }
        $campIds = [];
        $campPoints = [];
        foreach ($m['camps'] ?? [] as $i => $camp) {
            $p = $camp['point'];
            $key = $p['x'] . ',' . $p['y'];
            $id = $camp['id'];
            if (isset($structures[$id]) || isset($starts[$id]) || isset($campIds[$id]) || isset($campPoints[$key]) || str_starts_with($id, 'spawn-') || in_array($id, ['constructor', 'prototype'], true)
                || !isset($units[$camp['unit']]) || isset($heroTypes[$camp['unit']]) || $p['x'] >= $config['columns'] || $p['y'] >= $config['rows']
                || array_any($config['blocked'], static fn (array $q): bool => $q['x'] === $p['x'] && $q['y'] === $p['y']) || !StrategyTerrainRules::unitGround($config, $camp['unit'], $p)
                || array_any($structures, static fn (array $s): bool => $dist($p, $s) === 0) || array_any($starts, static fn (array $s): bool => $s['x'] === $p['x'] && $s['y'] === $p['y'])
                || isset($camp['reward_gold']) && !isset($m['gold'])) {
                $deny("camps/$i", 'Neutrales Lager mit eindeutiger ID, freiem Feld, eigenem Einheitentyp und gültiger Belohnung vorsehen.');
            }
            $campIds[$id] = true;
            $campPoints[$key] = true;
        }
        if (isset($m['gold'])) {
            $g = $m['gold'];
            $equipment = array_column($config['development']['equipment'] ?? [], null, 'id');
            if (!isset($resources[$g['resource']])) {
                $deny('gold/resource', 'Bekannten Rohstoff für das Partiegold wählen.');
            }
            $seen = [];
            foreach ($g['items'] as $i => $item) {
                if (!isset($equipment[$item['equipment']]) || isset($seen[$item['equipment']])) {
                    $deny("gold/items/$i", 'Bekannten, eindeutig angebotenen Ausrüstungsgegenstand wählen.');
                }
                $seen[$item['equipment']] = true;
            }
        }
    }
}
