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
            if ($config['physics_profile'] !== 'hill-rigid-v1'
                || ($config['mode'] ?? 'distance') !== 'distance'
                || ($config['vehicle_kind'] ?? 'wheeled') !== 'wheeled'
                || ($config['brake_control'] ?? null) !== true
                || $points[count($points) - 1]['x'] > 450
                || $points[1]['x'] < 4
                || abs(($points[1]['y'] - $points[0]['y']) / $points[1]['x']) > .12
                || !isset($config['rigid_vehicle_art'])
                || DataValues::isDynamic($config)) {
                throw new DraftError('invalid_value', "$path/physics_profile", hint: 'hill-rigid-v1 nur statisch authored, kurze distance-Strecke (bis 450m), Räder, flacher Start und vier registrierte Raster-Layer.');
            }
            $art = $config['rigid_vehicle_art'];
            if (in_array($art['body_asset_id'], [$art['rear_tire_asset_id'], $art['front_tire_asset_id'], $art['suspension_asset_id']], true)
                || in_array($art['suspension_asset_id'], [$art['rear_tire_asset_id'], $art['front_tire_asset_id']], true)) {
                throw new DraftError('invalid_value', "$path/rigid_vehicle_art", hint: 'Karosserie, Federung und Reifen getrennt; die beiden Reifen dürfen dieselbe runde Grafik nutzen.');
            }
        } elseif (isset($config['rigid_vehicle_art']) || isset($config['rigid_tuning'])) {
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
