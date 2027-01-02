<?php

declare(strict_types=1);

namespace App\Authoring;

final class StudioArtRules
{
    /** Authored controls share the sharp instrument viewport. The only overlap
     * allowed is the separately validated chromatic black/white key layering. */
    public static function validate(array $art, array $signals, string $path): void
    {
        $valid = static fn (array $r): bool =>
            $r['x'] - $r['width'] / 2 >= 0 && $r['x'] + $r['width'] / 2 <= 100
            && $r['y'] - $r['height'] / 2 >= 0 && $r['y'] + $r['height'] / 2 <= 100;
        $overlap = static fn (array $a, array $b): bool =>
            abs($a['x'] - $b['x']) < ($a['width'] + $b['width']) / 2 - .001
            && abs($a['y'] - $b['y']) < ($a['height'] + $b['height']) / 2 - .001;
        foreach (['volume', 'tempo'] as $name) {
            $s = $art[$name];
            $t = $s['track'];
            $h = $s['handle'];
            if (!$valid($t) || !$valid($h) || !$valid($s['track_source'])
                || $t['width'] < $h['width'] || $t['height'] <= $h['height']
                || abs($t['x'] - $h['x']) + $h['width'] / 2 > $t['width'] / 2 + .001
                || abs($t['y'] - $h['y']) + $h['height'] / 2 > $t['height'] / 2 + .001) {
                throw new DraftError('invalid_value', "$path/$name");
            }
        }
        $regions = [
            'platter' => $art['platter'], 'volume' => $art['volume']['track'],
            'tempo' => $art['tempo']['track'], 'stop' => $art['stop'],
        ];
        foreach (['banks', 'beats'] as $type) {
            foreach ($art[$type] as $id => $r) {
                $regions["$type/$id"] = $r;
            }
        }
        $keys = array_map(static fn (array $s): array => [
            'x' => $s['x'], 'y' => $s['y'], 'width' => $s['size'], 'height' => $s['height'],
        ], $signals);
        $seen = [];
        foreach ($regions as $name => $r) {
            if (!$valid($r)) {
                throw new DraftError('invalid_value', "$path/$name");
            }
            foreach (array_merge($keys, $seen) as $other) {
                if ($overlap($r, $other)) {
                    throw new DraftError('invalid_value', "$path/$name", hint: 'Instrument-Bedienelemente dürfen sich nicht gegenseitig oder mit Klaviertasten überdecken.');
                }
            }
            $seen[] = $r;
        }
    }
}
