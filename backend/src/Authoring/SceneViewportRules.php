<?php

declare(strict_types=1);

namespace App\Authoring;

/** Shared authored depth planes. Only noninteractive scenery can overscan;
 * registered foreground covers always keep their actual visible hit geometry. */
final class SceneViewportRules
{
    public static function layer(array $layer, bool $viewport, bool $behindOnly, string $path): void
    {
        $z = $layer['z'];
        $scenic = $viewport && $z < 0;
        self::sceneryFit($layer, $scenic, $path);
        if ($z === 0 || ($behindOnly && $z > 0) || ($z > 0 && isset($layer['motion_id']))) {
            throw new DraftError('invalid_value', "$path/z", hint: 'Hintergrundebenen hinter den Figuren; feste Vordergrunddeckung vor den Suchobjekten.');
        }
        if (isset($layer['depth']) && (!$viewport || $layer['depth'] < 0 || $layer['depth'] > 1 || ($z > 0 && $layer['depth'] != 1))) {
            throw new DraftError('invalid_value', "$path/depth", hint: 'Multiplan-Tiefe 0 fern bis 1 nah, Trefferdeckung immer 1.');
        }
        if (isset($layer['anchor']) && !$scenic) {
            throw new DraftError('invalid_value', "$path/anchor", hint: 'Nur unabhängige Dekoration im Multiplan kann einen eigenen Anker setzen.');
        }
        $anchor = $layer['anchor'] ?? ['x' => .5, 'y' => .5];
        $left = $layer['x'] - $anchor['x'] * $layer['width'];
        $top = $layer['y'] - $anchor['y'] * $layer['height'];
        $right = $left + $layer['width'];
        $bottom = $top + $layer['height'];
        if ($scenic ? $left >= 100 || $right <= 0 || $top >= 100 || $bottom <= 0 : $left < 0 || $right > 100 || $top < 0 || $bottom > 100) {
            throw new DraftError('out_of_bounds', $path, hint: 'Dekoration darf sichtbar in den Multiplan hineinragen; feste Trefferflächen bleiben vollständig in der Bühne.');
        }
        foreach (array_merge([$layer], $layer['frames'] ?? []) as $frame) {
            $id = $frame['sprite'] ?? null;
            if (!is_string($id) || strlen($id) > 180 || str_contains($id, '..') || !preg_match('/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(png|webp|jpe?g|avif)$/iD', $id)) {
                throw new DraftError('invalid_value', "$path/sprite", hint: 'Separate registrierte Rastergrafik verwenden.');
            }
        }
    }

    public static function sceneryFit(array $layer, bool $scenic, string $path): void
    {
        if (!$scenic && (isset($layer['fit']) || isset($layer['object_position']) || $layer['width'] > 100 || $layer['height'] > 100)) {
            throw new DraftError('invalid_value', $path, hint: 'Nur ferne Multiplan-Dekoration darf beschnitten oder übergroß sein.');
        }
    }

    public static function dialog(array $config, string $path): void
    {
        if (!isset($config['scene'])) {
            return;
        }
        if (($config['scene_preset'] ?? null) === 'illustrated') {
            throw new DraftError('invalid_value', "$path/scene_preset", hint: 'Illustrierte Altbühne und Multiplan-Szene nicht kombinieren.');
        }
        $layers = $config['scene']['layers'] ?? [];
        VariantRules::unique($layers, 'id', "$path/scene/layers");
        $count = 0;
        foreach ($layers as $index => $layer) {
            self::layer($layer, true, true, "$path/scene/layers/$index");
            $count += 1 + count($layer['frames'] ?? []);
        }
        if ($count > 144) {
            throw new DraftError('invalid_count', "$path/scene/layers", hint: 'Maximal 144 registrierte Grafikreferenzen.');
        }
    }
}
