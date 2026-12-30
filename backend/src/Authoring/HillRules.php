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
        $limit = ($config['mode'] ?? 'distance') === 'endless' ? $points[count($points) - 1]['x'] : $config['goal'];
        foreach ($config['coins'] ?? [] as $i => $coin) {
            if ($coin['x'] > $limit) {
                throw new DraftError('out_of_bounds', "$path/coins/$i/x");
            }
        }
    }
}
