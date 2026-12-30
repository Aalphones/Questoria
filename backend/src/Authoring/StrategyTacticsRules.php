<?php

declare(strict_types=1);

namespace App\Authoring;

/** Optional small-map unit conduct, data validation only. */
final class StrategyTacticsRules
{
    public static function check(array $config, string $path): void
    {
        $t = $config['tactics'] ?? null;
        if ($t === null) {
            return;
        }
        if (($config['scale'] ?? null) === 'large') {
            throw new DraftError('invalid_definition', "$path/tactics", hint: 'Taktische Einzelbefehle nur auf der kleinen Kartenversion.');
        }
        $seen = [];
        foreach ($t['safe_points'] as $i => $p) {
            $where = "$path/tactics/safe_points/$i";
            $key = implode(':', [$p['side'], $p['x'], $p['y'], $p['level'] ?? 0]);
            if (isset($seen[$key]) || $p['x'] >= $config['columns'] || $p['y'] >= $config['rows'] || ($p['level'] ?? 0) === 1 && !isset($config['terrain'])
                || array_any($config['blocked'], static fn (array $b): bool => $b['x'] === $p['x'] && $b['y'] === $p['y'])) {
                throw new DraftError('invalid_definition', $where);
            }
            foreach ($config['terrain']['tiles'] ?? [] as $tile) {
                if ($tile['x'] === $p['x'] && $tile['y'] === $p['y'] && isset($tile['owner']) && !in_array($tile['owner'], ['neutral', $p['side']], true)) {
                    throw new DraftError('invalid_definition', $where);
                }
            }
            $seen[$key] = true;
        }
    }
}
