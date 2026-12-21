<?php

declare(strict_types=1);

namespace App\Authoring;

use Closure;

/**
 * Welche Elemente ein `generate`-Schritt ziehen kann. Auswahlregeln und Zustand entsprechen
 * `frontend/src/app/services/data-draw.ts`, nur wählt hier `$choose` statt des Zufalls.
 */
final class PoolDraws
{
    /**
     * Prüft Quellen und das gelesene Feld jedes zulässigen Elements gegen den deklarierten Listentyp.
     *
     * @param array<string, array> $pools Pools der Welt nach ID
     */
    public static function check(array $config, array $itemType, array $pools, string $path): void
    {
        $field = $config['field'] ?? 'value';
        foreach ($config['sources'] as $index => $source) {
            $base = "$path/sources/$index";
            $pool = $pools[$source['pool']] ?? null;
            if ($pool === null) {
                throw new DraftError('missing_data_pool', "$base/pool", hint: 'Pool mit upsert_content (kind data_pool) anlegen.');
            }
            $known = array_flip(array_column($pool['entries'], 'id'));
            foreach (['ids', 'exclude_ids'] as $list) {
                foreach ($source[$list] ?? [] as $position => $id) {
                    if (!isset($known[$id])) {
                        throw new DraftError('missing_reference', "$base/$list/$position", hint: "Pool {$source['pool']} hat kein Element $id.");
                    }
                }
            }
            $entries = self::eligible($pool, $source);
            if (!$entries) {
                throw new DraftError('no_match', $base, hint: 'Kein Element erfüllt alle Filter. Filter lockern oder Elemente ergänzen.');
            }
            foreach ($entries as $entry) {
                try {
                    DataValues::assertType(self::value($entry, $field, "$path/field"), $itemType, "$path/field");
                } catch (DraftError $error) {
                    throw new DraftError($error->getMessage(), $error->path, hint: "Element {$entry['id']} aus Pool {$source['pool']}, Feld $field. {$error->hint}");
                }
            }
        }
    }

    /** @return list<array> Zulässige Elemente in Poolreihenfolge */
    private static function eligible(array $pool, array $source): array
    {
        return array_values(array_filter($pool['entries'], static function (array $entry) use ($source): bool {
            $tags = $entry['tags'] ?? [];
            $matches = static fn (array $rule): bool => self::matches($entry, $rule);

            return !in_array($entry['id'], $source['exclude_ids'] ?? [], true)
                && !array_intersect($source['exclude_tags'] ?? [], $tags)
                && (!isset($source['ids']) || in_array($entry['id'], $source['ids'], true))
                && !array_diff($source['tags'] ?? [], $tags)
                && array_all($source['all'] ?? [], $matches)
                && (!isset($source['any']) || array_any($source['any'], $matches));
        }));
    }

    private static function matches(array $entry, array $rule): bool
    {
        $actual = $entry['metadata'][$rule['key']] ?? null;
        $expected = $rule['value'];
        $isNumeric = !is_string($actual) && !is_bool($actual) && is_numeric($actual) && !is_string($expected) && is_numeric($expected);
        if (!$isNumeric && get_debug_type($actual) !== get_debug_type($expected)) {
            return false;
        }

        return match ($rule['op']) {
            'eq' => $isNumeric ? $actual == $expected : $actual === $expected,
            'ne' => $isNumeric ? $actual != $expected : $actual !== $expected,
            'lt' => $isNumeric && $actual < $expected,
            'le' => $isNumeric && $actual <= $expected,
            'gt' => $isNumeric && $actual > $expected,
            'ge' => $isNumeric && $actual >= $expected,
        };
    }

    private static function value(array $entry, string $field, string $path): mixed
    {
        $value = DataValues::select($entry, $field, $path);

        // Ein Medienfeld bleibt typisiert, auch wenn der Pool dort nur die ID trägt.
        return match ($field) {
            'image_asset_id' => ['$asset' => ['role' => 'answer', 'id' => $value]],
            'audio_asset_id' => ['$asset' => ['role' => 'voice', 'id' => $value]],
            default => $value,
        };
    }

    /**
     * Ein Platz je Ziehung. Quellen mit derselben Treffermenge teilen sich den Zustand.
     *
     * @return list<array{source: int, pool: string, key: string, ids: list<string>, entries: array<string, array>}>
     */
    public static function slots(array $config, array $pools, int $step): array
    {
        $keys = $sources = [];
        foreach ($config['sources'] as $index => $source) {
            $entries = self::eligible($pools[$source['pool']], $source);
            $ids = array_column($entries, 'id');
            $keys[json_encode([$source['pool'], $ids], JSON_THROW_ON_ERROR)] ??= "$step:$index";
            $sources[] = [
                'source' => $index, 'pool' => $source['pool'], 'ids' => $ids,
                'key' => $keys[json_encode([$source['pool'], $ids], JSON_THROW_ON_ERROR)],
                'entries' => array_column($entries, null, 'id'),
            ];
        }
        $slots = [];
        for ($position = 0; $position < $config['count']; ++$position) {
            $slots[] = $sources[$position] ?? $sources[0];
        }

        return $slots;
    }

    /**
     * Eine Ziehung aller Plätze.
     *
     * @param Closure(int): int $choose Index unter gleich möglichen Elementen
     * @return array{values: list<mixed>, ids: list<string>, draws: array}
     */
    public static function draw(array $config, array $slots, array $draws, Closure $choose, string $path): array
    {
        $used = $values = $picked = [];
        $isRepeatable = $config['replacement'] ?? false;
        $avoidsPrevious = $config['avoid_previous'] ?? false;
        foreach ($slots as $position => $slot) {
            ['pool' => $pool, 'key' => $key, 'ids' => $ids, 'source' => $source] = $slot;
            $state = $draws[$key] ?? [];
            $required = $isRepeatable ? [] : self::requiredLater(array_slice($slots, $position + 1), $slot, $used[$pool] ?? [], $draws, $config);
            $candidates = $required === null ? [] : array_values(array_filter(
                $ids,
                static fn (string $id): bool => !isset($used[$pool][$id]) && !isset($required[$id])
                    && !($avoidsPrevious && $id === ($state['previous'] ?? null)),
            ));
            $next = [];
            if ($config['mode'] === 'shuffle') {
                $deck = ($state['remaining'] ?? []) ?: $ids;
                $candidates = array_values(array_intersect($candidates, $deck));
            }
            if (!$candidates) {
                throw new DraftError('impossible_draw', "$path/sources/$source", hint: 'Ab Platz ' . ($position + 1) . ' reichen die freien Elemente nicht. Anzahl senken, Filter lockern, Elemente ergänzen oder replacement erlauben.');
            }
            if ($config['mode'] === 'sequential') {
                $order = array_flip($ids);
                $id = array_find($candidates, static fn (string $id): bool => $order[$id] >= ($state['cursor'] ?? 0)) ?? $candidates[0];
                $next['cursor'] = ($order[$id] + 1) % count($ids);
            } else {
                $id = $candidates[$choose(count($candidates))];
            }
            if ($config['mode'] === 'shuffle') {
                $next['remaining'] = array_values(array_diff($deck, [$id]));
            }
            // Nur was die nächste Ziehung beeinflusst, sonst zählen gleichwertige Stände mehrfach.
            if ($avoidsPrevious) {
                $next['previous'] = $id;
            }
            $draws[$key] = $next;
            if (!$isRepeatable) {
                $used[$pool][$id] = true;
            }
            $values[] = self::value($slot['entries'][$id], $config['field'] ?? 'value', "$path/field");
            $picked[] = $id;
        }

        return ['values' => $values, 'ids' => $picked, 'draws' => $draws];
    }

    /** @return array<string, int>|null IDs, die spätere Plätze zwingend brauchen, `null` ohne vollständige Belegung */
    private static function requiredLater(array $rest, array $current, array $used, array $draws, array $config): ?array
    {
        $later = array_values(array_filter($rest, static fn (array $slot): bool => $slot['pool'] === $current['pool']));
        if (!$later) {
            return [];
        }
        if (array_all($later, static fn (array $slot): bool => $slot['key'] === $current['key'])) {
            $available = array_filter($current['ids'], static fn (string $id): bool => !isset($used[$id]));
            return count($available) <= count($later) ? null : [];
        }
        $seen = [$current['key'] => 1];
        $rows = [];
        foreach ($later as ['key' => $key, 'ids' => $ids]) {
            $index = $seen[$key] ?? 0;
            $seen[$key] = $index + 1;
            $state = $draws[$key] ?? [];
            if ($config['mode'] === 'shuffle' && $index < count($state['remaining'] ?? [])) {
                $ids = $state['remaining'];
            }
            $previous = $index === 0 && ($config['avoid_previous'] ?? false) ? ($state['previous'] ?? null) : null;
            $rows[] = array_values(array_filter($ids, static fn (string $id): bool => !isset($used[$id]) && $id !== $previous));
        }

        return self::needed(array_values(array_filter($rows, static fn (array $row): bool => count($row) <= count($rows))));
    }

    /** Vollständige Zuordnung der Restplätze, danach die IDs ohne Ausweichmöglichkeit. */
    private static function needed(array $rows): ?array
    {
        $owner = [];
        $assign = static function (int $row, array &$seen) use (&$assign, &$owner, $rows): bool {
            foreach ($rows[$row] as $id) {
                if (!isset($owner[$id])) {
                    $owner[$id] = $row;
                    return true;
                }
            }
            foreach ($rows[$row] as $id) {
                if (isset($seen[$id])) {
                    continue;
                }
                $seen[$id] = true;
                if ($assign($owner[$id], $seen)) {
                    $owner[$id] = $row;
                    return true;
                }
            }
            return false;
        };
        foreach (array_keys($rows) as $row) {
            $seen = [];
            if (!$assign($row, $seen)) {
                return null;
            }
        }
        $required = $owner;
        do {
            $before = count($required);
            foreach ($owner as $id => $row) {
                if (isset($required[$id]) && array_any($rows[$row], static fn (string $other): bool => !isset($required[$other]))) {
                    unset($required[$id]);
                }
            }
        } while (count($required) < $before);

        return $required;
    }
}
