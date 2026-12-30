<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Mcp\ContentSchemaCatalog;

final class VariantRules
{
    public static function unique(array $rows, string $key, string $path, bool $normalize = false): array
    {
        $seen = [];
        foreach ($rows as $i => $row) {
            $id = $normalize ? mb_strtolower(trim($row[$key])) : $row[$key];
            if (isset($seen[$id])) {
                throw new DraftError('duplicate', "$path/$i/$key");
            }
            $seen[$id] = $row;
        }
        return $seen;
    }

    public static function check(string $kind, array $variant, string $path, int $version = 1): void
    {
        if (isset($variant['pool'])) {
            self::unique($variant['pool'], 'id', "$path/pool");
            foreach ($variant['pool'] as $i => $config) {
                self::config($kind, $config, "$path/pool/$i");
            }
        } elseif (isset($variant['generated'])) {
            self::generated($kind, $variant['generated'], "$path/generated", $version);
        } else {
            self::config($kind, $variant, $path);
        }
    }

    public static function config(string $kind, array $c, string $path): void
    {
        if (isset($c['correct_index']) && !is_array($c['correct_index']) && !isset($c['options']['$bind']) && $c['correct_index'] >= count($c['options'])) {
            throw new DraftError('out_of_bounds', "$path/correct_index");
        }
        if (isset($c['find_count']) && !is_array($c['find_count']) && !isset($c['targets']['$bind']) && $c['find_count'] > count($c['targets'])) {
            throw new DraftError('out_of_bounds', "$path/find_count");
        }
        if ($kind === 'memory' && !isset($c['pairs']['$bind'])) {
            self::memoryPairs($c['pairs'], "$path/pairs");
        }
        if ($kind === 'logic_path' && !DataValues::isDynamic($c)) {
            LogicAttentionRules::logic($c, $path);
        }
        if ($kind === 'attention' && !DataValues::isDynamic($c)) {
            LogicAttentionRules::attention($c, $path);
        }
        if ($kind === 'interaction_scene') {
            InteractionRules::config($c, $path);
        }
        if (in_array($kind, AssemblyRules::TYPES, true)) {
            AssemblyRules::check($kind, $c, $path);
        }
        if (in_array($kind, MathWorkbenchRules::TYPES, true)) {
            MathWorkbenchRules::check($kind, $c, $path);
        }
        if ($kind === 'creative') {
            CreativeRules::creative($c, $path);
        }
        if ($kind === 'trace_path' && !self::dynamic($c['strokes'])) {
            CreativeRules::trace($c, $path);
        }
        if ($kind === 'gesture') {
            GestureRules::shape($c, $path);
        }
        if ($kind === 'light_sequence') {
            self::lightSequence($c, $path);
        }
        if ($kind === 'word_match' && !self::dynamic($c['pairs'])) {
            foreach (['word', 'image'] as $key) {
                self::unique($c['pairs'], $key, "$path/pairs", true);
            }
        }
        if (isset($c['categories']) && !self::dynamic([$c['categories'], $c['items']])) {
            $categories = self::unique($c['categories'], 'id', "$path/categories");
            self::unique($c['items'], 'id', "$path/items");
            foreach ($c['items'] as $i => $item) {
                if (!isset($categories[$item['category']])) {
                    throw new DraftError('missing_reference', "$path/items/$i/category");
                }
            }
            foreach ($c['categories'] as $i => $category) {
                if (!in_array($category['id'], array_column($c['items'], 'category'), true)) {
                    throw new DraftError('empty_category', "$path/categories/$i/id");
                }
            }
            // Ohne show_count liegen alle Gegenstände auf der Bühne, die nur acht fasst.
            $max = min(8, count($c['items']));
            $count = $c['show_count'] ?? count($c['items']);
            if ($count < count($categories) || $count > $max) {
                throw new DraftError('out_of_bounds', "$path/show_count");
            }
        }
        if (isset($c['level'])) {
            ClimbRules::config($c, $path);
        }
        // Gebundene Zahlen prüft die Flussprüfung erst mit eingesetzten Werten.
        if (isset($c['target']) && !self::dynamic([$c['min'], $c['max'], $c['target'], $c['step'] ?? 1])) {
            $step = $c['step'] ?? 1;
            if ($c['max'] <= $c['min'] || floor(($c['max'] - $c['min']) / $step) > 20) {
                throw new DraftError('out_of_bounds', "$path/max");
            }
            if ($c['target'] < $c['min'] || $c['target'] > $c['max'] || ($c['target'] - $c['min']) % $step !== 0) {
                throw new DraftError('off_grid', "$path/target");
            }
        }
    }

    /** Die gebundene Folge wird erst mit eingesetzten Werten geprüft, die Spielart steht immer fest. */
    private static function lightSequence(array $c, string $path): void
    {
        $ids = self::unique($c['signals'], 'id', "$path/signals");
        $isRepeat = $c['mode'] === 'repeat';
        if ($isRepeat && isset($c['hidden'])) {
            throw new DraftError('invalid_value', "$path/hidden", hint: 'hidden gilt nur für mode "continue". Feld entfernen.');
        }
        if (!$isRepeat && isset($c['start_length'])) {
            throw new DraftError('invalid_value', "$path/start_length", hint: 'start_length gilt nur für mode "repeat". Feld entfernen.');
        }
        if (!$isRepeat && !isset($c['hidden'])) {
            throw new DraftError('missing_value', "$path/hidden", hint: 'mode "continue" braucht hidden mit 1 bis 3.');
        }
        if (isset($c['sequence']['$bind'])) {
            return;
        }
        foreach ($c['sequence'] as $index => $id) {
            if (is_string($id) && !isset($ids[$id])) {
                throw new DraftError('missing_reference', "$path/sequence/$index", hint: 'Eine id aus signals verwenden.');
            }
        }
        $length = count($c['sequence']);
        if ($isRepeat && ($c['start_length'] ?? 1) > $length) {
            throw new DraftError('out_of_bounds', "$path/start_length", hint: "Die Folge hat nur $length Lichter.");
        }
        if (!$isRepeat && $length - $c['hidden'] < 3) {
            throw new DraftError('out_of_bounds', "$path/hidden", hint: 'Vor den leeren Plätzen mindestens drei sichtbare lassen.');
        }
    }

    private static function memoryPairs(array $pairs, string $path): void
    {
        $owners = [];
        foreach ($pairs as $index => $pair) {
            foreach (['first', 'first_image', 'second', 'second_image'] as $field) {
                $value = $pair[$field] ?? null;
                if ($value === null || is_array($value)) {
                    continue;
                }
                $pointer = "$path/$index/$field";
                if (str_ends_with($field, '_image')) {
                    $key = 'image:' . $value;
                } else {
                    $text = preg_replace('/^[\t-\r\p{Z}\x{FEFF}]+|[\t-\r\p{Z}\x{FEFF}]+$/u', '', DataValues::text($value, $pointer));
                    if ($text === '') {
                        throw new DraftError('invalid_value', $pointer, hint: 'Einen lesbaren Kartentext eintragen.');
                    }
                    $key = 'text:' . mb_strtolower($text);
                }
                if (($owners[$key] ?? $index) !== $index) {
                    throw new DraftError('duplicate', $pointer, hint: 'Andere Paare brauchen unterschiedliche Texte und Bilder.');
                }
                $owners[$key] = $index;
            }
        }
    }

    private static function dynamic(array $values): bool
    {
        foreach ($values as $key => $value) {
            if ($key === '$bind' || (is_array($value) && self::dynamic($value))) {
                return true;
            }
        }
        return false;
    }

    private static function generated(string $kind, array $g, string $path, int $version): void
    {
        $ranges = $g['ranges'];
        foreach ($ranges as $name => $range) {
            if ($range['min'] > $range['max'] || $range['min'] < -9007199254740991 || $range['max'] > 9007199254740991) {
                throw new DraftError('invalid_range', "$path/ranges/$name/max");
            }
        }
        foreach ($g['constraints'] ?? [] as $i => $condition) {
            foreach (['left', 'right'] as $side) {
                if (is_string($condition[$side]) && !isset($ranges[$condition[$side]])) {
                    throw new DraftError('missing_variable', "$path/constraints/$i/$side");
                }
            }
        }
        $used = [];
        $vary = [];
        $scan = function (array $data, string $pointer) use (&$scan, &$used, &$vary, $ranges): void {
            foreach ($data as $key => $value) {
                if (is_array($value)) {
                    $scan($value, "$pointer/$key");
                } elseif (is_string($value)) {
                    preg_match_all('/\{([A-Za-z0-9_]+)\}/', $value, $matches);
                    foreach ($matches[1] as $name) {
                        if (!isset($ranges[$name])) {
                            throw new DraftError('missing_variable', "$pointer/$key");
                        }
                        $used[$name] = $ranges[$name]['min'];
                        // Eingebettete Zahlen in Freitext ändern weder Typ noch Referenzen.
                        if ($key === 'word') {
                            $vary[$name] = true;
                        } elseif ($value === '{' . $name . '}') {
                            $vary[$name] ??= false;
                        }
                    }
                }
            }
        };
        $scan($g['template'], "$path/template");
        $defs = ContentSchemaCatalog::describe($kind, $version)['schema']->{'$defs'};
        // Für unabhängige numerische Grenzen reichen beide Enden. Auf dem Zahlenstrahl
        // gibt es höchstens 21 Rasterpunkte. Bei variabler Schrittweite muss jeder
        // positive Abstand durch den Schritt teilbar sein (Quotient 1 bis 20).
        $draws = [];
        foreach ($vary as $name => $words) {
            $min = $ranges[$name]['min'];
            $max = $ranges[$name]['max'];
            if ($words || $min === $max) {
                continue;
            }
            $draws[$name] = [$min, $max];
            if ($kind === 'number_line' && ($g['template']['step'] ?? null) === '{' . $name . '}') {
                $draws[$name] = array_values(array_unique([$min, $max, ...range($min, min($max, $min + 20))]));
            } elseif ($kind === 'number_line' && $min + 1 < $max) {
                // Zwei aufeinanderfolgende Werte erkennen einen Rasterversatz auch bei passenden Enden.
                $draws[$name][] = $min + 1;
            }
        }
        $positions = array_fill_keys(array_keys($draws), 0);
        // Auch die letzte Ziehung nach ausgeschöpften Versuchen kann gespielt werden.
        do {
            $config = $g['template'];
            array_walk_recursive($config, static function (&$value) use ($used): void {
                if (is_string($value)) {
                    $value = preg_match('/^\{(\w+)\}$/D', $value, $match)
                        ? $used[$match[1]]
                        : preg_replace_callback('/\{(\w+)\}/', static fn ($m) => (string) $used[$m[1]], $value);
                }
            });
            DefinitionSchema::validate($defs, $kind . '_config', $config, "$path/template");
            self::config($kind, $config, "$path/template");
            if ($kind !== 'number_line' && $kind !== 'word_match') {
                // Alle Felder sind unabhängig, daher genügt ein gemeinsamer Maximalzug.
                if (!$draws) {
                    break;
                }
                foreach ($draws as $name => $values) {
                    $used[$name] = $values[1];
                }
                $draws = [];
                continue;
            }
            foreach ($vary as $name => $_) {
                if (isset($draws[$name])) {
                    if (isset($draws[$name][++$positions[$name]])) {
                        $used[$name] = $draws[$name][$positions[$name]];
                        continue 2;
                    }
                    $positions[$name] = 0;
                    $used[$name] = $ranges[$name]['min'];
                    continue;
                }
                $value = $used[$name];
                if ($value < $ranges[$name]['max']) {
                    ++$used[$name];
                    continue 2;
                }
                $used[$name] = $ranges[$name]['min'];
            }
            break;
        } while (true);
    }
}
