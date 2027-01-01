<?php

declare(strict_types=1);

namespace App\Authoring;

/** Relational authoring checks and bounded replay envelope; all actual solo turns run in TypeScript. */
final class GridPuzzleRules
{
    public static function check(array $c, string $path): void
    {
        $fail = static function (string $field) use ($path): never {
            throw new DraftError('invalid_value', "$path/$field", hint: 'Grid-Konfiguration: Raster, erlaubte Steine und Regeln müssen zusammenpassen.');
        };
        if (array_key_exists('question', $c) && (!is_string($c['question']) || trim($c['question']) === '' || mb_strlen($c['question']) > 500 || isset($c['assessment']))) {
            $fail('question');
        }
        if (isset($c['question_audio_path']) && !isset($c['question'])) {
            $fail('question_audio_path');
        }
        $w = $c['width'];
        $h = $c['height'];
        $n = $w * $h;
        $kinds = array_column($c['palette'], null, 'id');
        if (count($kinds) !== count($c['palette']) || array_intersect(array_keys($kinds), ['__proto__', 'constructor', 'prototype'])) {
            $fail('palette');
        }
        foreach ($kinds as $item) {
            if (isset($item['match_kind']) && !isset($kinds[$item['match_kind']])) {
                $fail('palette');
            }
            if (array_key_exists('show_label', $item) && !is_bool($item['show_label'])) {
                $fail('palette/show_label');
            }
            if (array_key_exists('label_layout', $item)) {
                $layout = $item['label_layout'];
                if (!isset($item['sprite']) || ($item['show_label'] ?? false) !== true || !is_array($layout)
                    || count($layout) < 1 || array_diff(array_keys($layout), ['x', 'y', 'scale', 'ink'])) {
                    $fail('palette/label_layout');
                }
                foreach (['x' => [.1, .9], 'y' => [.1, .9], 'scale' => [.55, 1.4]] as $key => [$lo, $hi]) {
                    if (!array_key_exists($key, $layout)) {
                        continue;
                    }
                    $v = $layout[$key];
                    if ((!is_int($v) && !is_float($v)) || !is_finite((float) $v) || $v < $lo || $v > $hi) {
                        $fail('palette/label_layout/'.$key);
                    }
                }
                if (array_key_exists('ink', $layout) && !in_array($layout['ink'], ['dark', 'light'], true)) {
                    $fail('palette/label_layout/ink');
                }
            }
        }
        $mask = str_repeat('.', $n);
        if (isset($c['mask'])) {
            if (count($c['mask']) !== $h) {
                $fail('mask');
            }
            foreach ($c['mask'] as $row) {
                if (strlen($row) !== $w) {
                    $fail('mask');
                }
            }
            $mask = implode('', $c['mask']);
            if (substr_count($mask, '.') < 3) {
                $fail('mask');
            }
        }
        if (isset($c['initial'])) {
            if (count($c['initial']) !== $n) {
                $fail('initial');
            }
            foreach ($c['initial'] as $i => $kind) {
                if ($kind !== null && (!isset($kinds[$kind]) || $mask[$i] === '#')) {
                    $fail("initial/$i");
                }
                if ($c['mode'] === 'match3' && $mask[$i] === '.' && $kind === null) {
                    $fail("initial/$i");
                }
            }
        }
        foreach ($c['spawn'] ?? [] as $kind) {
            if (!isset($kinds[$kind])) {
                $fail('spawn');
            }
        }
        if (isset($c['goal']['kind']) && !isset($kinds[$c['goal']['kind']])) {
            $fail('goal/kind');
        }
        if (($c['goal']['type'] ?? '') === 'reach' && in_array($c['goal']['kind'], $c['initial'] ?? [], true)) {
            $fail('goal/kind');
        }
        if ($c['mode'] === 'match3') {
            $matches = array_map(static fn ($kind) => $kinds[$kind]['match_kind'] ?? $kind, $c['spawn'] ?? []);
            if (count(array_unique($matches)) < 3) {
                $fail('spawn');
            }
            if (isset($c['initial'])) {
                $board = $c['initial'];
                if (self::matches($board, $w, $h, $kinds) !== []) {
                    $fail('initial');
                }
                $legal = false;
                for ($i = 0; $i < $n && !$legal; ++$i) {
                    if ($board[$i] === null) {
                        continue;
                    }
                    foreach ([$i + 1, $i + $w] as $j) {
                        if ($j >= $n || $board[$j] === null || ($j === $i + 1 && intdiv($i, $w) !== intdiv($j, $w))) {
                            continue;
                        }
                        $copy = $board;
                        [$copy[$i], $copy[$j]] = [$copy[$j], $copy[$i]];
                        $m = self::matches($copy, $w, $h, $kinds);
                        if (in_array($i, $m, true) || in_array($j, $m, true)) {
                            $legal = true;
                            break;
                        }
                    }
                }
                if (!$legal) {
                    $fail('initial');
                }
            }
        }
        if ($c['mode'] === 'block') {
            if (count(array_unique(array_column($c['shapes'], 'id'))) !== count($c['shapes'])) {
                $fail('shapes');
            }
            foreach ($c['shapes'] as $i => $shape) {
                if (!isset($kinds[$shape['kind']]) || count(array_unique(array_map(static fn ($p) => implode(',', $p), $shape['cells']))) !== count($shape['cells']) || min(array_column($shape['cells'], 0)) !== 0 || min(array_column($shape['cells'], 1)) !== 0) {
                    $fail("shapes/$i");
                }
            }
        }
        if ($c['mode'] === 'slide') {
            $next = array_column($c['upgrades'], 'to', 'from');
            if (count($next) !== count($c['upgrades'])) {
                $fail('upgrades');
            }
            foreach ($next as $from => $to) {
                if (!isset($kinds[$from], $kinds[$to])) {
                    $fail('upgrades');
                }
                if (isset($kinds[$from]['value'],$kinds[$to]['value']) && $kinds[$to]['value'] !== 2 * $kinds[$from]['value']) {
                    $fail('upgrades');
                }
                $seen = [];
                $k = $from;
                while (isset($next[$k])) {
                    if (isset($seen[$k])) {
                        $fail('upgrades');
                    } $seen[$k] = true;
                    $k = $next[$k];
                }
            }
        }
        if ($c['mode'] === 'merge') {
            if (count(array_unique(array_column($c['recipes'], 'id'))) !== count($c['recipes'])) {
                $fail('recipes');
            }
            foreach ($c['recipes'] as $i => $r) {
                foreach (array_merge($r['inputs'], $r['outputs']) as $kind) {
                    if (!isset($kinds[$kind])) {
                        $fail("recipes/$i");
                    }
                }
                if ($r['conserve_value'] ?? false) {
                    $value = static function (array $items) use ($kinds, $fail, $i): int {
                        $sum = 0;
                        foreach ($items as $kind) {
                            if (!isset($kinds[$kind]['value'])) {
                                $fail("recipes/$i");
                            } $sum += $kinds[$kind]['value'];
                        } return $sum;
                    };
                    if ($value($r['inputs']) !== $value($r['outputs'])) {
                        $fail("recipes/$i");
                    }
                }
            }
        }
        if (isset($c['assessment'])) {
            $a = $c['assessment'];
            if ($c['mode'] !== 'merge' || count($c['recipes']) !== 1 || ($c['goal']['type'] ?? '') !== 'reach' || in_array($c['goal']['kind'], $c['initial'] ?? [], true)) {
                $fail('assessment');
            }
            $producers = array_values(array_filter($c['recipes'], static fn ($r) => in_array($c['goal']['kind'], $r['outputs'], true)));
            if (count($producers) !== 1 || $producers[0]['id'] !== $a['recipe_id']) {
                $fail('assessment/recipe_id');
            }
        }
    }

    private static function matches(array $board, int $w, int $h, array $kinds): array
    {
        $found = [];
        foreach ([[$h,$w,false],[$w,$h,true]] as [$lanes,$len,$vertical]) {
            for ($line = 0;$line < $lanes;++$line) {
                $run = [];
                $last = null;
                for ($j = 0;$j <= $len;++$j) {
                    $i = $vertical ? $j * $w + $line : $line * $w + $j;
                    $v = $j === $len ? null : $board[$i];
                    $kind = $v === null ? null : ($kinds[$v]['match_kind'] ?? $v);
                    if ($kind === null || $kind !== $last) {
                        if (count($run) >= 3) {
                            foreach ($run as $cell) {
                                $found[$cell] = true;
                            }
                        }$run = [];
                    }
                    if ($kind !== null) {
                        $run[] = $i;
                    }$last = $kind;
                }
            }
        }
        return array_keys($found);
    }

    public static function validReplay(mixed $raw): bool
    {
        if (!is_string($raw) || strlen($raw) > 32000) {
            return false;
        }
        try {
            $v = json_decode($raw, true, 8, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return false;
        }
        if (!is_array($v) || ($v['version'] ?? null) !== 1 || !is_array($v['moves'] ?? null) || !array_is_list($v['moves']) || count($v['moves']) > 200) {
            return false;
        }
        $cell = static fn ($n): bool => is_int($n) && $n >= 0 && $n < 100;
        foreach ($v['moves'] as $m) {
            if (!is_array($m)) {
                return false;
            }
            $ok = match($m['type'] ?? '') {
                'swap' => $cell($m['from'] ?? null) && $cell($m['to'] ?? null),
                'place' => is_int($m['slot'] ?? null) && $m['slot'] >= 0 && $m['slot'] < 3 && $cell($m['at'] ?? null) && is_int($m['rotation'] ?? null) && $m['rotation'] >= 0 && $m['rotation'] < 4,
                'slide' => in_array($m['direction'] ?? null, ['left','right','up','down'], true),
                'recipe' => is_string($m['recipe'] ?? null) && preg_match('/^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,47}$/D', $m['recipe']) && self::cells($m['input'] ?? null, $cell) && self::cells($m['output'] ?? null, $cell) && (!isset($m['confirmed']) || $m['confirmed'] === true),
                default => false,
            };
            if (!$ok) {
                return false;
            }
        }
        return true;
    }

    private static function cells(mixed $values, callable $cell): bool
    {
        return is_array($values) && array_is_list($values) && count($values) >= 1 && count($values) <= 4 && count(array_unique($values, SORT_REGULAR)) === count($values) && !array_filter($values, static fn ($v) => !$cell($v));
    }
}
