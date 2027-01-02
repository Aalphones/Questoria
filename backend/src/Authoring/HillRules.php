<?php

declare(strict_types=1);

namespace App\Authoring;

final class HillRules
{
    /** Geometry and reference bounds shared by distance and endless variants. */
    public static function check(array $config, string $path): void
    {
        if (array_key_exists('stability', $config) && !in_array($config['stability'], ['balanced', 'challenging', 'forgiving'], true)) {
            throw new DraftError('invalid_value', "$path/stability", hint: 'forgiving (verzeihend), balanced oder challenging; ohne Angabe unveränderte klassische Fahrphysik.');
        }
        $points = $config['track'];
        if ($points[0]['x'] != 0 || $points[count($points) - 1]['x'] < $config['goal']) {
            throw new DraftError('invalid_value', "$path/track", hint: 'Start bei x=0, Strecke mindestens bis zum Ziel.');
        }
        for ($i = 1; $i < count($points); ++$i) {
            $dx = $points[$i]['x'] - $points[$i - 1]['x'];
            if ($dx < 1 || abs($points[$i]['y'] - $points[$i - 1]['y']) > 1.4 * $dx) {
                throw new DraftError('invalid_value', "$path/track/$i", hint: 'X muss steigen; Gelände ohne senkrechte Sprünge, Steigung höchstens 1,4.');
            }
        }
        if (isset($config['physics_profile'])) {
            if (($config['mode'] ?? 'distance') !== 'distance'
                || ($config['brake_control'] ?? null) !== true
                || $points[count($points) - 1]['x'] > 450
                || $points[1]['x'] < 4
                || abs(($points[1]['y'] - $points[0]['y']) / $points[1]['x']) > .12
                || DataValues::isDynamic($config)) {
                throw new DraftError('invalid_value', "$path/physics_profile", hint: 'Physikprofil nur statische kurze Strecke mit flachem Start und eigenem Brems-/Haltebefehl.');
            }
            if ($config['physics_profile'] === 'hill-mount-v1') {
                if (($config['vehicle_kind'] ?? null) !== 'mount' || ($config['allow_upgrades'] ?? null) !== false
                    || !isset($config['rigid_mount_art'])
                    || isset($config['rigid_vehicle_art']) || isset($config['rigid_tuning']) || isset($config['rigid_trailer']) || isset($config['rigid_rider'])) {
                    throw new DraftError('invalid_value', "$path/physics_profile", hint: 'Reittier benötigt getrennte Körper-/Gliedmaßen-Grafiken ohne Radprofil.');
                }
                $mount = $config['rigid_mount_art'];
                if (count(array_unique(array_column($mount, 'sprite'))) !== 10) {
                    throw new DraftError('invalid_value', "$path/rigid_mount_art", hint: 'Zehn eigenständige registrierte Körper-/Segment-Layer.');
                }
                foreach (['fore_upper', 'fore_lower', 'fore_hoof', 'hind_upper', 'hind_lower', 'hind_hoof'] as $key) {
                    $segment = $mount[$key];
                    if ($segment['bottom']['y'] - $segment['top']['y'] < .35 || abs($segment['bottom']['x'] - $segment['top']['x']) > .4) {
                        throw new DraftError('invalid_value', "$path/rigid_mount_art/$key", hint: 'Registrierte proximale/distale Gelenkpunkte müssen anatomisch nutzbar sein.');
                    }
                }
            } elseif ($config['physics_profile'] === 'hill-rigid-v1') {
                if (($config['vehicle_kind'] ?? 'wheeled') !== 'wheeled' || !isset($config['rigid_vehicle_art']) || isset($config['rigid_mount_art']) || isset($config['sailing'])) {
                    throw new DraftError('invalid_value', "$path/physics_profile", hint: 'hill-rigid-v1 benötigt das echte Radfahrzeug mit vier Raster-Layern.');
                }
                $art = $config['rigid_vehicle_art'];
                if (in_array($art['body_asset_id'], [$art['rear_tire_asset_id'], $art['front_tire_asset_id'], $art['suspension_asset_id']], true)
                    || in_array($art['suspension_asset_id'], [$art['rear_tire_asset_id'], $art['front_tire_asset_id']], true)) {
                    throw new DraftError('invalid_value', "$path/rigid_vehicle_art", hint: 'Karosserie, Federung und Reifen getrennt; die beiden Reifen dürfen dieselbe runde Grafik nutzen.');
                }
                if (isset($config['rigid_trailer'])) {
                    $trailer = $config['rigid_trailer'];
                    if (count(array_unique([$trailer['body_asset_id'], $trailer['tire_asset_id'], $trailer['suspension_asset_id']])) !== 3
                        || in_array($trailer['body_asset_id'], [$art['body_asset_id'], $art['rear_tire_asset_id'], $art['front_tire_asset_id'], $art['suspension_asset_id']], true)) {
                        throw new DraftError('invalid_value', "$path/rigid_trailer", hint: 'Anhängerkörper getrennt von Rad, Feder und Traktor.');
                    }
                }
            } elseif ($config['physics_profile'] === 'hill-sailing-v1') {
                self::checkSailing($config, $path);
            } else {
                throw new DraftError('invalid_value', "$path/physics_profile");
            }
        } elseif (isset($config['rigid_vehicle_art']) || isset($config['rigid_tuning']) || isset($config['rigid_trailer']) || isset($config['rigid_rider']) || isset($config['rigid_mount_art']) || isset($config['sailing'])) {
            throw new DraftError('invalid_value', "$path/physics_profile");
        }
        $limit = ($config['mode'] ?? 'distance') === 'endless' ? $points[count($points) - 1]['x'] : $config['goal'];
        foreach ($config['coins'] ?? [] as $i => $coin) {
            if ($coin['x'] > $limit) {
                throw new DraftError('out_of_bounds', "$path/coins/$i/x");
            }
        }
    }

    /** Segelprofil: dieselben Regeln wie isHillConfig im Browser. */
    private static function checkSailing(array $config, string $path): void
    {
        $p = "$path/sailing";
        $s = $config['sailing'] ?? null;
        if (!is_array($s)
            || ($config['vehicle_kind'] ?? null) === 'mount'
            || isset($config['rigid_mount_art']) || isset($config['rigid_vehicle_art']) || isset($config['rigid_tuning'])
            || isset($config['rigid_trailer']) || isset($config['rigid_rider']) || isset($config['vehicle_animation'])
            || ($config['allow_upgrades'] ?? null) !== false
            || (!empty($config['coins']))
            || (isset($config['initial_upgrades']) && array_filter($config['initial_upgrades'], static fn ($value): bool => $value !== 0) !== [])) {
            throw new DraftError('invalid_value', "$path/physics_profile", hint: 'hill-sailing-v1 ist ein endliches Segelprofil ohne Reifen, Aufrüstung, Münzpflicht, Anhänger oder Endlosmischung.');
        }
        $points = $s['support_points'] ?? null;
        if (!is_array($points) || count($points) !== 2) {
            throw new DraftError('invalid_value', "$p/support_points", hint: 'Genau zwei getrennte Auflagepunkte: Bug und Heck.');
        }
        $ids = [];
        foreach ($points as $index => $point) {
            if (isset($ids[$point['id']]) || !in_array($point['id'], ['bow', 'stern'], true)
                || abs($point['x']) > $s['hull_half_length'] + .001 || abs($point['y']) > $s['hull_half_height'] + .001) {
                throw new DraftError('invalid_value', "$p/support_points/$index");
            }
            $ids[$point['id']] = $point;
        }
        if (!isset($ids['bow'], $ids['stern']) || $ids['bow']['x'] <= $ids['stern']['x']) {
            throw new DraftError('invalid_value', "$p/support_points", hint: 'Bug liegt vor Heck und beide Punkte sind getrennt.');
        }
        $water = $s['water'];
        $waveIds = [];
        $physical = false;
        foreach ($water['waves'] as $index => $wave) {
            if (isset($waveIds[$wave['id']]) || !isset($wave['shares'][0])) {
                throw new DraftError('invalid_value', "$p/water/waves/$index/id");
            }
            $waveIds[$wave['id']] = true;
            $physical = $physical || $wave['physical'];
        }
        if (!$physical) {
            throw new DraftError('invalid_value', "$p/water/waves", hint: 'Mindestens ein physischer Wellenzug trägt den Rumpf.');
        }
        $right = -INF;
        $flowIds = [];
        foreach ($water['flows'] ?? [] as $index => $flow) {
            if (isset($flowIds[$flow['id']]) || $flow['from_x'] >= $flow['to_x'] || $flow['from_x'] < $right) {
                throw new DraftError('invalid_value', "$p/water/flows/$index", hint: 'Strömungsabschnitte in aufsteigender Reihenfolge und ohne Überlappung.');
            }
            $flowIds[$flow['id']] = true;
            $right = $flow['to_x'];
        }
        $marks = $s['safe_marks'];
        $startX = $s['track_start_x'] ?? 1.5;
        $markIds = [];
        $lastX = -1;
        foreach ($marks as $index => $mark) {
            if (isset($markIds[$mark['id']]) || $mark['x'] <= $lastX) {
                throw new DraftError('invalid_value', "$p/safe_marks/$index", hint: 'Sichere Streckenmarken streng nach x aufsteigend.');
            }
            $markIds[$mark['id']] = true;
            $lastX = $mark['x'];
        }
        if ($marks[0]['x'] > $startX + .001) {
            throw new DraftError('invalid_value', "$p/safe_marks/0", hint: 'Die erste sichere Marke liegt am oder vor dem Start.');
        }
        if (($s['finish'] ?? 'arrival') === 'breakthrough') {
            if (!isset($s['breakthrough']) || $s['breakthrough']['x'] < $config['goal']) {
                throw new DraftError('invalid_value', "$p/breakthrough", hint: 'Durchbruch verlangt ein Ziel hinter dem Durchbruch und eine Mindestgeschwindigkeit.');
            }
        } elseif (isset($s['breakthrough'])) {
            throw new DraftError('invalid_value', "$p/breakthrough", hint: 'breakthrough nur mit finish breakthrough.');
        }
        if (isset($s['pursuit']) && isset($s['projectiles'])) {
            throw new DraftError('invalid_value', "$p/pursuit", hint: 'Verfolgung und Projektile schließen sich im selben Profil aus.');
        }
        foreach ($s['projectiles'] ?? [] as $index => $volley) {
            $hasMark = array_filter($marks, static fn (array $mark): bool => $mark['x'] <= $volley['at_x']) !== [];
            if (!$hasMark || $volley['at_x'] < $startX) {
                throw new DraftError('invalid_value', "$p/projectiles/$index/at_x", hint: 'Vor jeder Salve liegt eine sichere Marke; die Salve liegt nach dem Start.');
            }
        }
        $obstacleIds = [];
        $right = -INF;
        foreach ($s['obstacles'] ?? [] as $index => $obstacle) {
            if (isset($obstacleIds[$obstacle['id']]) || $obstacle['from_x'] >= $obstacle['to_x'] || $obstacle['from_x'] < $right) {
                throw new DraftError('invalid_value', "$p/obstacles/$index", hint: 'Hindernisse in aufsteigender Reihenfolge und ohne Überlappung.');
            }
            $obstacleIds[$obstacle['id']] = true;
            $right = $obstacle['to_x'];
        }
        if (isset($s['routes'])) {
            if (count(array_unique($s['routes'])) !== count($s['routes'])) {
                throw new DraftError('invalid_value', "$p/routes", hint: 'Varianten-Kennungen sind eindeutig.');
            }
        }
    }
}
