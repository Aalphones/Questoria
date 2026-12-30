<?php

declare(strict_types=1);

namespace App\Authoring;

/** Autorenvertrag für die einzige Zeichengesten-Erkennung, Szenen und optionale Kletterzauber. */
final class GestureRules
{
    public static function shape(array $spell, string $path): void
    {
        if (($spell['min_size'] ?? .18) > ($spell['max_size'] ?? 1)) {
            throw new DraftError('out_of_bounds', "$path/max_size");
        }
        foreach ([$spell['path'], ...($spell['additional_paths'] ?? [])] as $i => $stroke) {
            $first = $stroke[0];
            $legible = false;
            foreach ($stroke as $point) {
                if (hypot($point[0] - $first[0], $point[1] - $first[1]) >= 0.15) {
                    $legible = true;
                    break;
                }
            }
            if (!$legible) {
                throw new DraftError('invalid_gesture', $i === 0 ? "$path/path" : "$path/additional_paths/" . ($i - 1), hint: 'Die Geste braucht einen erkennbaren Weg von mindestens 0,15 in der Einheitsfläche.');
            }
        }
    }

    public static function platformer(array $config, string $path): void
    {
        $rows = $config['level'];
        $columns = strlen($rows[0]);
        $ids = [];
        foreach ($config['spells'] ?? [] as $index => $spell) {
            $base = "$path/spells/$index";
            self::shape($spell, $base);
            if (isset($ids[$spell['id']])) {
                throw new DraftError('duplicate', "$base/id");
            }
            $ids[$spell['id']] = true;
            if ($spell['at'] >= $columns) {
                throw new DraftError('out_of_bounds', "$base/at");
            }
            $cells = [];
            foreach ($spell['effect']['cells'] ?? [] as $cellIndex => $cell) {
                $key = $cell['column'] . ',' . $cell['row'];
                if (isset($cells[$key])) {
                    throw new DraftError('duplicate', "$base/effect/cells/$cellIndex");
                }
                $cells[$key] = true;
                if (($rows[$cell['row']][$cell['column']] ?? null) !== 'l') {
                    throw new DraftError('invalid_gesture_bridge', "$base/effect/cells/$cellIndex", hint: 'Nur vorhandene Leuchtkacheln l im Level dürfen als Zauberbrücke dienen.');
                }
            }
        }
    }
}
