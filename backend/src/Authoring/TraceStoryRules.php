<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Mcp\ContentSchemaCatalog;

final class TraceStoryRules
{
    /** These profiles use local letter geometry, not a screen-wide stroke normalization. */
    public static function check(array $config, string $path): void
    {
        $p = $config['story'];
        $schema = ContentSchemaCatalog::describe('mission', 2)['schema'];
        DefinitionSchema::validate($schema->{'$defs'}, 'trace_story', $p, "$path/story");
        if ($config['mode'] !== 'trace' || $config['strokes'] !== [] || isset($config['time_limit_ms']) || ($config['anchored'] ?? true) === false
            || isset($config['min_size']) || isset($config['max_size']) || ($config['stroke_order'] ?? true) === false
            || ($config['guide'] ?? 'faint') === 'memory') {
            throw new DraftError('invalid_value', "$path/story");
        }
        $count = 0;
        foreach ($p['pages'] as $pi => $page) {
            $words = [];
            foreach ($page['rows'] as $ri => $row) {
                $chars = 0;
                foreach ($row['words'] as $wi => $word) {
                    $wordPath = "$path/story/pages/$pi/rows/$ri/words/$wi";
                    $letters = implode('', array_column($word['letters'], 'char'));
                    if (mb_strtolower($letters) !== mb_strtolower($word['text'])) {
                        throw new DraftError('invalid_value', "$wordPath/letters");
                    }
                    $words[] = $word['text'] . ($word['punctuation'] ?? '');
                    $chars += count($word['letters']);
                    foreach ($word['letters'] as $li => $letter) {
                        foreach ($letter['strokes'] as $si => $stroke) {
                            if (!self::stroke($stroke)) {
                                throw new DraftError('invalid_gesture', "$wordPath/letters/$li/strokes/$si");
                            }
                            ++$count;
                        }
                    }
                }
                if ($chars > 8) {
                    throw new DraftError('invalid_count', "$path/story/pages/$pi/rows/$ri");
                }
            }
            if (isset($page['sentence']) && mb_strtolower(implode(' ', $words)) !== mb_strtolower($page['sentence']['text'])) {
                throw new DraftError('invalid_value', "$path/story/pages/$pi/sentence");
            }
        }
        if ($count < 1 || $count > 96) {
            throw new DraftError('invalid_count', "$path/story/pages");
        }
    }

    private static function stroke(mixed $value): bool
    {
        if (!is_array($value) || !array_is_list($value) || count($value) < 2 || count($value) > 64) {
            return false;
        }
        $size = false;
        foreach ($value as $point) {
            if (!is_array($point) || !array_is_list($point) || count($point) !== 2) {
                return false;
            }
            foreach ($point as $v) {
                if ((!is_int($v) && !is_float($v)) || !is_finite((float) $v) || $v < 0 || $v > 1) {
                    return false;
                }
            }
            $size = $size || hypot($point[0] - $value[0][0], $point[1] - $value[0][1]) >= .03;
        }
        return $size;
    }

    public static function validReplay(mixed $raw): bool
    {
        if (!is_string($raw) || strlen($raw) > 96000) {
            return false;
        }
        $r = json_decode($raw, true);
        if (!is_array($r) || count($r) !== 6 || ($r['version'] ?? null) !== 1 || !is_string($r['id'] ?? null)
            || preg_match('/^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/D', $r['id']) !== 1
            || !is_int($r['page'] ?? null) || $r['page'] < 0 || $r['page'] > 2
            || !is_int($r['spoken'] ?? null) || $r['spoken'] < 0 || $r['spoken'] > 99
            || !is_int($r['retries'] ?? null) || $r['retries'] < 0 || $r['retries'] > 999
            || !is_array($r['ink'] ?? null) || !array_is_list($r['ink']) || count($r['ink']) > 96) {
            return false;
        }
        foreach ($r['ink'] as $stroke) {
            if (!self::stroke($stroke)) {
                return false;
            }
        }
        return true;
    }
}
