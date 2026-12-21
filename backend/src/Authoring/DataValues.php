<?php

declare(strict_types=1);

namespace App\Authoring;

/**
 * Laufzeitwerte dynamischer Missionen: Referenzen auflösen, kombinieren und gegen den deklarierten Typ prüfen.
 * Das Verhalten entspricht `data-context.ts` und `data-compose.ts` unter `frontend/src/app/services/`.
 */
final class DataValues
{
    public const REFERENCE = '/\$\{([^{}]*)\}/';
    /** Ein Achtel der Spielstandgrenze. */
    public const MAX_CONTEXT_BYTES = 32768;

    /** Ersetzt alle `$bind`-Felder genau einmal. */
    public static function resolve(mixed $config, array $context, string $path): mixed
    {
        if (!is_array($config)) {
            return $config;
        }
        if (!isset($config['$bind'])) {
            $resolved = [];
            foreach ($config as $key => $value) {
                $resolved[$key] = self::resolve($value, $context, "$path/$key");
            }
            return $resolved;
        }
        $template = $config['$bind'];
        if (preg_match('/^\$\{([^{}]*)\}$/D', $template, $match)) {
            return self::select($context, $match[1], $path);
        }

        return preg_replace_callback(
            self::REFERENCE,
            static fn (array $match): string => self::text(self::select($context, $match[1], $path), $path),
            $template,
        );
    }

    public static function isDynamic(mixed $config): bool
    {
        return is_array($config) && (isset($config['$bind']) || array_any($config, self::isDynamic(...)));
    }

    /** Liest einen Punktpfad. Verweise auf Inhalte und Medien haben keine Unterfelder. */
    public static function select(mixed $value, string $field, string $path): mixed
    {
        foreach (explode('.', $field) as $segment) {
            if (!is_array($value) || !array_key_exists($segment, $value) || isset($value['$content']) || isset($value['$asset'])) {
                throw new DraftError('undefined_value', $path, hint: "$field hat an $segment keinen Wert.");
            }
            $value = $value[$segment];
        }

        return $value;
    }

    public static function text(mixed $value, string $path): string
    {
        if (is_string($value)) {
            return $value;
        }
        if (is_bool($value)) {
            return $value ? 'ja' : 'nein';
        }
        if (!is_int($value) && !is_float($value)) {
            throw new DraftError('type_mismatch', $path, hint: 'In Text passen nur Text, Zahl und Wahrheitswert.');
        }
        $digits = rtrim(rtrim(sprintf('%.10F', $value), '0'), '.');

        return $digits === '-0' ? '0' : str_replace('.', ',', $digits);
    }

    public static function compose(array $config, string $path): mixed
    {
        $values = $config['inputs'];
        if (isset($config['field'])) {
            $values = array_map(static fn (mixed $value): mixed => self::select($value, $config['field'], "$path/field"), $values);
        }
        $texts = static fn (): array => array_map(static fn (mixed $value): string => self::text($value, "$path/inputs"), $values);
        if ($config['operation'] === 'template' && count($values) !== 1) {
            throw new DraftError('invalid_count', "$path/inputs", hint: 'Genau eine Textvorlage angeben.');
        }

        return match ($config['operation']) {
            'concatenate', 'template' => implode('', $texts()),
            'join' => implode($config['separator'], $texts()),
            'sum' => self::calculate($values, 0.0, static fn (float $sum, float $value): float => $sum + $value, $path),
            'product' => self::calculate($values, 1.0, static fn (float $product, float $value): float => $product * $value, $path),
            'group' => $values,
            'lookup' => self::lookup($values, $config, $path),
        };
    }

    private static function calculate(array $values, float $result, callable $combine, string $path): int|float
    {
        foreach ($values as $value) {
            if (!is_int($value) && !is_float($value)) {
                throw new DraftError('type_mismatch', "$path/inputs", hint: 'Nur Zahlen addieren oder multiplizieren.');
            }
            $result = $combine($result, (float) $value);
            if (!is_finite($result)) {
                throw new DraftError('invalid_number', "$path/inputs", hint: 'Das Ergebnis verlässt den Zahlenbereich.');
            }
        }

        // Ganze Zahlen wie im Browser ohne Nachkommastelle führen.
        return floor($result) === $result && abs($result) <= 9007199254740991 ? (int) $result : $result;
    }

    private static function lookup(array $values, array $config, string $path): mixed
    {
        $key = self::lookupKey($values, $config['order'], "$path/inputs");
        foreach ($config['cases'] as $index => $row) {
            if (self::lookupKey($row['keys'], $config['order'], "$path/cases/$index/keys") === $key) {
                return $row['value'];
            }
        }

        return $config['default'] ?? throw new DraftError(
            'no_match',
            "$path/cases",
            hint: 'Für ' . json_encode($values, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE) . ' fehlt ein Schlüssel. cases ergänzen oder default setzen.',
        );
    }

    /** Typgenauer Schlüssel. 1 und 1.0 sind im Browser dieselbe Zahl. */
    public static function lookupKey(array $values, string $order, string $path): string
    {
        $parts = array_map(static fn (mixed $value): string => match (true) {
            is_string($value) => "s$value",
            is_bool($value) => $value ? 'b1' : 'b0',
            is_int($value), is_float($value) => 'n' . var_export((float) $value + 0.0, true),
            default => throw new DraftError('type_mismatch', $path, hint: 'Nur Text, Zahl oder Wahrheitswert als Schlüssel verwenden.'),
        }, $values);
        if ($order === 'multiset') {
            sort($parts, SORT_STRING);
        }

        return json_encode($parts, JSON_THROW_ON_ERROR);
    }

    /** Legt eine Ausgabe im Kontext ab. */
    public static function write(array $context, array $output, mixed $value, string $path): array
    {
        self::assertType($value, $output['type'], "$path/type");
        $context[$output['scope']][$output['name']] = $value;
        if (strlen(json_encode($context, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)) > self::MAX_CONTEXT_BYTES) {
            throw new DraftError('context_limit', $path, hint: 'Der Lauf hält höchstens 32 KiB. Weniger oder kleinere Elemente ausgeben.');
        }

        return $context;
    }

    public static function assertType(mixed $value, array $type, string $path): void
    {
        if ($value === null) {
            if ($type['nullable'] ?? false) {
                return;
            }
            throw new DraftError('type_mismatch', $path, hint: 'Der Wert ist null. nullable erlauben oder das Element ausschließen.');
        }
        $tag = is_array($value) ? ($value['$content'] ?? $value['$asset'] ?? null) : null;
        $isValid = match ($type['type']) {
            'text' => is_string($value),
            'number' => is_int($value) || is_float($value),
            'boolean' => is_bool($value),
            'content' => $tag !== null && ($tag['kind'] ?? null) === $type['kind'],
            'asset' => $tag !== null && ($tag['role'] ?? null) === $type['role'],
            'list' => is_array($value) && array_is_list($value),
            'object' => is_array($value) && !array_is_list($value) && $tag === null,
        };
        if (!$isValid) {
            throw new DraftError('type_mismatch', $path, hint: "Deklariert ist {$type['type']}, der Wert ist ein anderer Typ.");
        }
        if ($type['type'] === 'list') {
            if (count($value) < ($type['min_items'] ?? 0)) {
                throw new DraftError('type_mismatch', $path, hint: "min_items verlangt {$type['min_items']} Einträge, vorhanden sind " . count($value) . '.');
            }
            foreach ($value as $item) {
                self::assertType($item, $type['items'], $path);
            }
        }
        if ($type['type'] !== 'object') {
            return;
        }
        $fields = $type['fields'];
        $mismatch = array_key_first(array_diff_key($fields, $value) + array_diff_key($value, $fields));
        if ($mismatch !== null) {
            throw new DraftError('type_mismatch', $path, hint: "Feld $mismatch fehlt im Wert oder in fields.");
        }
        foreach ($fields as $key => $field) {
            self::assertType($value[$key], $field, $path);
        }
    }
}
