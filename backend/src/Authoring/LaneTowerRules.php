<?php

declare(strict_types=1);

namespace App\Authoring;

final class LaneTowerRules
{
    /** Schema-Dimensionen werden hier mit den konfigurierten Koordinaten und IDs verbunden. */
    public static function check(array $config, string $path): void
    {
        foreach (['title', 'instruction', 'resource_label'] as $label) {
            self::label($config[$label], "$path/$label");
        }
        foreach (['defenders', 'enemies'] as $group) {
            foreach ($config[$group] as $i => $unit) {
                self::label($unit['label'], "$path/$group/$i/label");
            }
        }
        $defenders = VariantRules::unique($config['defenders'], 'id', "$path/defenders");
        $enemies = VariantRules::unique($config['enemies'], 'id', "$path/enemies");
        $offense = false;
        $support = false;
        foreach ($defenders as $id => $defender) {
            $wave = $defender['unlock_wave'] ?? 1;
            if ($wave > count($config['waves'])) {
                throw new DraftError('out_of_bounds', "$path/defenders", hint: "$id: Freischaltwelle existiert nicht.");
            }
            if (in_array($defender['role'], ['shooter', 'burst', 'generator'], true) && $defender['power'] < 1) {
                throw new DraftError('invalid_value', "$path/defenders", hint: "$id: Aktive Figur benötigt positive Leistung.");
            }
            if ($defender['role'] !== 'shooter' && (isset($defender['projectile_speed']) || isset($defender['projectile_sprite_asset_id']) || isset($defender['projectile_color']))) {
                throw new DraftError('invalid_value', "$path/defenders", hint: "$id: Projektilparameter gelten nur für Schützen.");
            }
            $offense = $offense || ($wave === 1 && in_array($defender['role'], ['shooter', 'burst'], true));
            $support = $support || $defender['role'] === 'support';
        }
        if (!$offense) {
            throw new DraftError('invalid_value', "$path/defenders", hint: 'Mindestens eine offensive Figur ab Welle 1.');
        }
        $tiles = [];
        $blocked = 0;
        foreach ($config['terrain'] ?? [] as $i => $tile) {
            if ($tile['lane'] >= $config['lanes'] || $tile['depth'] >= $config['depth']) {
                throw new DraftError('out_of_bounds', "$path/terrain/$i");
            }
            $key = $tile['lane'] . ':' . $tile['depth'];
            if (isset($tiles[$key])) {
                throw new DraftError('duplicate', "$path/terrain/$i");
            }
            $tiles[$key] = true;
            if ($tile['kind'] === 'water' && !$support) {
                throw new DraftError('invalid_value', "$path/terrain/$i", hint: 'Wasser benötigt einen Unterlagen-Typ.');
            }
            if ($tile['kind'] === 'blocked') {
                ++$blocked;
            }
        }
        if ($blocked === $config['lanes'] * $config['depth']) {
            throw new DraftError('invalid_value', "$path/terrain", hint: 'Mindestens ein bebaubares Feld.');
        }
        $previous = -1;
        $total = 0;
        foreach ($config['waves'] as $i => $wave) {
            if ($wave['at'] <= $previous) {
                throw new DraftError('invalid_value', "$path/waves/$i/at", hint: 'Startzeiten müssen streng steigen.');
            }
            $previous = $wave['at'];
            foreach ($wave['groups'] as $j => $group) {
                if (!isset($enemies[$group['enemy']])) {
                    throw new DraftError('missing_reference', "$path/waves/$i/groups/$j/enemy");
                }
                if ($group['lane'] >= $config['lanes'] || $wave['at'] + ($group['count'] - 1) * $group['spacing'] > 12000) {
                    throw new DraftError('out_of_bounds', "$path/waves/$i/groups/$j");
                }
                $total += $group['count'];
            }
        }
        if ($total > 240) {
            throw new DraftError('invalid_count', "$path/waves", hint: 'Höchstens 240 Gegner insgesamt.');
        }
    }

    private static function label(string $label, string $path): void
    {
        if (trim($label) === '' || mb_strlen($label) > 160) {
            throw new DraftError('invalid_value', $path, hint: 'Beschriftung mit 1 bis 160 sichtbaren Zeichen.');
        }
    }
}
