<?php

declare(strict_types=1);

namespace App\Authoring;

/**
 * Datenpools einer Welt. `value` und `metadata` sind freie Daten: Ihre Schlüssel bedeuten nie einen Verweis,
 * nur die gekennzeichneten Formen `$content` und `$asset` zeigen auf Inhalte und Medien.
 */
final class DataPools
{
    public const KIND = 'data_pool';
    private const FREE_FIELDS = ['value', 'metadata'];
    private const MAX_DEPTH = 8;
    private const MAX_BYTES = 131072;
    /** Für get_capabilities. Anzahlen, die das Schema ausdrückt, prüft auch das Schema. */
    public const LIMITS = [
        'request_depth' => 32,
        'pool_entries' => 500,
        'pool_bytes' => self::MAX_BYTES,
        'pool_value_depth' => self::MAX_DEPTH,
        'pools_per_mission' => 10,
        'draws_per_step' => 500,
        'run_context_bytes' => DataValues::MAX_CONTEXT_BYTES,
        'steps_over_all_rounds' => RoundRules::MAX_RESULTS,
    ];

    /** Regeln, die das Schema nicht ausdrückt. Hinweise liefert der Katalog zum gemeldeten Pfad. */
    public static function check(array $pool, string $path): void
    {
        $bytes = strlen(json_encode($pool, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        if ($bytes > self::MAX_BYTES) {
            throw new DraftError('data_limit', "$path/entries");
        }
        VariantRules::unique($pool['entries'], 'id', "$path/entries");
        foreach ($pool['entries'] as $index => $entry) {
            if (isset($entry['help_kind']) && !isset($entry['help_text'])) {
                throw new DraftError('invalid_input', "$path/entries/$index/help_kind", hint: 'Die Hilfeart benötigt einen tatsächlichen Hilfetext.');
            }
            if (isset($entry['weight']) && (!is_finite($entry['weight']) || $entry['weight'] <= 0)) {
                throw new DraftError('invalid_weight', "$path/entries/$index/weight");
            }
            foreach (self::FREE_FIELDS as $field) {
                if (self::depth($entry[$field] ?? null) > self::MAX_DEPTH) {
                    throw new DraftError('data_limit', "$path/entries/$index/$field");
                }
            }
            self::unique($entry['tags'] ?? [], "$path/entries/$index/tags");
        }
    }

    /** @param list<string> $ids */
    public static function unique(array $ids, string $path, ?string $hint = null): void
    {
        $seen = [];
        foreach ($ids as $index => $id) {
            if (isset($seen[$id])) {
                throw new DraftError('duplicate', "$path/$index", hint: $hint);
            }
            $seen[$id] = true;
        }
    }

    /** @return iterable<array{path: string, kind: string, id: string}> Verweise auf Inhalte */
    public static function contents(array $pool, string $path = ''): iterable
    {
        foreach (self::tagged($pool, $path) as [$pointer, $tag, $target]) {
            if ($tag === '$content') {
                yield ['path' => $pointer, 'kind' => $target['kind'], 'id' => $target['id']];
            }
        }
    }

    /** @return iterable<array{0: string, 1: string, 2: string}> Pfad, Asset-ID und Rolle */
    public static function media(array $pool, string $path): iterable
    {
        foreach ($pool['entries'] as $index => $entry) {
            if (isset($entry['help_audio_path'])) {
                yield ["$path/entries/$index/help_audio_path", $entry['help_audio_path'], 'voice'];
            }
            foreach (['image_asset_id', 'audio_asset_id'] as $field) {
                if (isset($entry[$field])) {
                    yield ["$path/entries/$index/$field", $entry[$field], AssetValidator::ECONOMY_ROLES[$field]];
                }
            }
        }
        foreach (self::tagged($pool, $path) as [$pointer, $tag, $target]) {
            if ($tag === '$asset') {
                yield [$pointer, $target['id'], $target['role']];
            }
        }
    }

    /** Ersetzt Aliase der Änderung. Läuft vor der Schemaprüfung und muss deshalb jede Form vertragen. */
    public static function resolveAliases(array &$pool, array $aliases, string $path): void
    {
        foreach ($pool as $key => &$value) {
            if (!is_array($value)) {
                continue;
            }
            $id = $key === '$content' ? ($value['id'] ?? null) : null;
            if (is_string($id) && str_starts_with($id, '@')) {
                $value['id'] = $aliases[$id] ?? throw new DraftError('unknown_alias', "$path/$key/id", hint: 'Alias in derselben Änderung als local_id vergeben.');
                continue;
            }
            self::resolveAliases($value, $aliases, "$path/$key");
        }
    }

    private static function tagged(array $data, string $path): iterable
    {
        foreach ($data as $key => $value) {
            if (!is_array($value)) {
                continue;
            }
            if ($key === '$content' || $key === '$asset') {
                yield ["$path/$key/id", $key, $value];
                continue;
            }
            yield from self::tagged($value, "$path/$key");
        }
    }

    private static function depth(mixed $value): int
    {
        if (!is_array($value)) {
            return 0;
        }
        if (isset($value['$content']) || isset($value['$asset'])) {
            return 1;
        }
        return 1 + max(array_map(self::depth(...), array_values($value)));
    }
}
