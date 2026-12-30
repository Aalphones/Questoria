<?php

declare(strict_types=1);

namespace App\Authoring;

/** Referenzen der datengetriebenen Mitmach- und Prozessszene; kein Gameplay im Backend. */
final class InteractionRules
{
    private static function region(array $region, string $path): void
    {
        if ($region['x'] + $region['width'] > 1.00001 || $region['y'] + $region['height'] > 1.00001) {
            throw new DraftError('out_of_bounds', $path, hint: 'Die Fläche muss vollständig in der Szene liegen.');
        }
    }

    private static function ref(array $ids, string $key, string $path): void
    {
        if (!isset($ids[$key])) {
            throw new DraftError('missing_reference', $path);
        }
    }

    private static function condition(array $variables, array $condition, string $path): void
    {
        self::ref($variables, $condition['key'], "$path/key");
        if ($condition['min'] > $variables[$condition['key']]['max']) {
            throw new DraftError('out_of_bounds', "$path/min");
        }
    }

    public static function config(array $c, string $path): void
    {
        $scenes = VariantRules::unique($c['scenes'], 'id', "$path/scenes");
        $tools = VariantRules::unique($c['tools'], 'id', "$path/tools");
        $variables = VariantRules::unique($c['variables'], 'id', "$path/variables");
        $actions = VariantRules::unique($c['actions'], 'id', "$path/actions");
        self::ref($scenes, $c['start_scene'], "$path/start_scene");
        foreach ($variables as $id => $variable) {
            if ($variable['initial'] > $variable['max']) {
                throw new DraftError('out_of_bounds', "$path/variables/$id/initial");
            }
        }
        $layers = [];
        foreach ($c['scenes'] as $i => $scene) {
            $layers[$scene['id']] = VariantRules::unique($scene['layers'], 'id', "$path/scenes/$i/layers");
            foreach ($scene['layers'] as $j => $layer) {
                self::region($layer, "$path/scenes/$i/layers/$j");
                if (isset($layer['when'])) {
                    self::condition($variables, $layer['when'], "$path/scenes/$i/layers/$j/when");
                }
            }
        }
        $required = 0;
        foreach ($c['actions'] as $i => $a) {
            $base = "$path/actions/$i";
            $required += (int) !($a['optional'] ?? false);
            self::ref($scenes, $a['scene'], "$base/scene");
            self::ref($tools, $a['tool'], "$base/tool");
            self::region($a['zone'], "$base/zone");
            if (($a['goal'] ?? 1) > ($a['gesture'] === 'stroke' ? 36 : 20)) {
                throw new DraftError('out_of_bounds', "$base/goal");
            }
            if (isset($a['next_scene'])) {
                self::ref($scenes, $a['next_scene'], "$base/next_scene");
            }
            if (isset($a['reaction'])) {
                self::ref($layers[$a['scene']], $a['reaction']['layer'], "$base/reaction/layer");
            }
            foreach ($a['after'] ?? [] as $j => $id) {
                self::ref($actions, $id, "$base/after/$j");
            }
            foreach ($a['requires'] ?? [] as $j => $condition) {
                self::condition($variables, $condition, "$base/requires/$j");
            }
            foreach ($a['changes'] ?? [] as $j => $change) {
                self::ref($variables, $change['key'], "$base/changes/$j/key");
                if (abs($change['value']) > $variables[$change['key']]['max'] || ($change['mode'] === 'set' && $change['value'] < 0)) {
                    throw new DraftError('out_of_bounds', "$base/changes/$j/value");
                }
            }
            foreach ($a['mask_remove'] ?? [] as $j => $id) {
                self::ref($actions, $id, "$base/mask_remove/$j");
                $target = $actions[$id];
                if ($id === $a['id'] || $a['gesture'] !== 'stroke' || $target['gesture'] !== 'stroke'
                    || $target['scene'] !== $a['scene'] || $target['zone'] != $a['zone']) {
                    throw new DraftError('invalid_value', "$base/mask_remove/$j", hint: 'Masken einer identischen Fläche und Szene angeben.');
                }
            }
        }
        if ($required === 0 && $c['mode'] !== 'free') {
            throw new DraftError('missing_value', "$path/actions", hint: 'Mindestens eine Pflichtaktion angeben.');
        }
        // Optimistische Erreichbarkeit von Szenen und Abhängigkeiten; keine Zyklen in den Pflichtverweisen.
        $reachableScenes = ($c['scene_choice'] ?? false) ? array_fill_keys(array_keys($scenes), true) : [$c['start_scene'] => true];
        $done = [];
        for ($pass = 0; $pass <= count($actions); ++$pass) {
            foreach ($actions as $id => $action) {
                if (isset($reachableScenes[$action['scene']]) && !array_diff($action['after'] ?? [], array_keys($done))) {
                    $done[$id] = true;
                    if (isset($action['next_scene'])) {
                        $reachableScenes[$action['next_scene']] = true;
                    }
                }
            }
        }
        if (count($done) !== count($actions)) {
            throw new DraftError('unreachable_action', "$path/actions", hint: 'Alle Aktionen brauchen erreichbare Szenen und azyklische Vorgänger.');
        }
    }
}
