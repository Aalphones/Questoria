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
                if (($config['vehicle_kind'] ?? 'wheeled') !== 'wheeled' || !isset($config['rigid_vehicle_art']) || isset($config['rigid_mount_art'])) {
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
            } else {
                throw new DraftError('invalid_value', "$path/physics_profile");
            }
        } elseif (isset($config['rigid_vehicle_art']) || isset($config['rigid_tuning']) || isset($config['rigid_trailer']) || isset($config['rigid_rider']) || isset($config['rigid_mount_art'])) {
            throw new DraftError('invalid_value', "$path/physics_profile");
        }
        $limit = ($config['mode'] ?? 'distance') === 'endless' ? $points[count($points) - 1]['x'] : $config['goal'];
        foreach ($config['coins'] ?? [] as $i => $coin) {
            if ($coin['x'] > $limit) {
                throw new DraftError('out_of_bounds', "$path/coins/$i/x");
            }
        }
    }
}
