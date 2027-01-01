<?php

declare(strict_types=1);

namespace App\Authoring;

/** Semantic authoring constraints shared by grading and runtime config guards. */
final class CreativeRules
{
    public static function isScored(array $config): bool
    {
        return in_array($config['mode'] ?? null, ['paint', 'pattern', 'mix'], true);
    }

    public static function creative(array $c, string $path): void
    {
        $palette = VariantRules::unique($c['palette'], 'id', "$path/palette");
        if (isset($c['painting_art'])) {
            $art = $c['painting_art'];
            foreach ($art['positions'] as $i => [$x, $y]) {
                foreach (array_slice($art['positions'], $i + 1) as [$a, $b]) {
                    if (hypot(($x - $a) * max(1, $art['aspect']), ($y - $b) * max(1, 1 / $art['aspect'])) < .18) {
                        throw new DraftError('invalid_value', "$path/painting_art/positions/$i", hint: 'Farbkleckse brauchen ausreichend Abstand.');
                    }
                }
            }
        }
        $regions = VariantRules::unique($c['regions'] ?? [], 'id', "$path/regions");
        VariantRules::unique($c['stickers'] ?? [], 'id', "$path/stickers");
        $keys = [];
        foreach ($c['mix_rules'] ?? [] as $i => $rule) {
            $ingredients = $rule['ingredients'];
            sort($ingredients);
            $key = implode('/', $ingredients);
            if (isset($keys[$key])) {
                throw new DraftError('duplicate', "$path/mix_rules/$i/ingredients");
            }
            $keys[$key] = true;
            foreach ([...$ingredients, $rule['result']] as $id) {
                if (!isset($palette[$id])) {
                    throw new DraftError('missing_reference', "$path/mix_rules/$i");
                }
            }
        }
        foreach ($regions as $region) {
            if (isset($region['target']) && !isset($palette[$region['target']])) {
                throw new DraftError('missing_reference', "$path/regions");
            }
            if (in_array($c['mode'], ['paint', 'pattern'], true) && !isset($region['target'])) {
                throw new DraftError('missing_reference', "$path/regions", hint: 'Jede Fläche braucht eine Ziel-Farbe.');
            }
        }
        if (in_array($c['mode'], ['paint', 'pattern'], true) && !$regions) {
            throw new DraftError('invalid_count', "$path/regions");
        }
        if ($c['mode'] === 'mix' && !in_array($c['mix_target'] ?? null, array_column($c['mix_rules'] ?? [], 'result'), true)) {
            throw new DraftError('missing_reference', "$path/mix_target", hint: 'Ziel muss mit einem Mischrezept erreichbar sein.');
        }
        if ($c['mode'] === 'gallery' && !isset($c['work_id'])) {
            throw new DraftError('missing_reference', "$path/work_id");
        }
        if (self::isScored($c) && ($c['frames'] ?? 1) !== 1) {
            throw new DraftError('invalid_count', "$path/frames");
        }
    }

    public static function trace(array $c, string $path): void
    {
        if (isset($c['story'])) {
            TraceStoryRules::check($c, $path);
            return;
        }
        if ($c['mode'] !== 'free' && empty($c['strokes'])) {
            throw new DraftError('invalid_count', "$path/strokes");
        }
        if (($c['min_size'] ?? .02) > ($c['max_size'] ?? 1)) {
            throw new DraftError('out_of_bounds', "$path/max_size");
        }
        foreach ($c['strokes'] as $i => $points) {
            $first = $points[0];
            $size = max(array_column($points, 0)) - min(array_column($points, 0));
            $size = max($size, max(array_column($points, 1)) - min(array_column($points, 1)));
            if ($size < max(.03, $c['min_size'] ?? .02) || $size > ($c['max_size'] ?? 1)) {
                throw new DraftError('invalid_gesture', "$path/strokes/$i", hint: 'Eine sichtbare Spur in der erlaubten Größe zeichnen.');
            }
            if ($c['mode'] === 'contour') {
                $last = end($points);
                if (hypot($last[0] - $first[0], $last[1] - $first[1]) > .05) {
                    throw new DraftError('invalid_gesture', "$path/strokes/$i", hint: 'Eine Kontur muss sich schließen.');
                }
            }
        }
    }
}
