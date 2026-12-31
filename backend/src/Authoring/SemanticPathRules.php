<?php

declare(strict_types=1);

namespace App\Authoring;

/** Validates the exact semantic path witnesses independently of the browser and gesture sampler. */
final class SemanticPathRules
{
    private static function id(mixed $value): bool
    {
        return is_string($value) && preg_match('/^[a-zA-Z0-9_-]{1,80}$/D', $value) === 1
            && !in_array($value, ['__proto__', 'constructor', 'prototype'], true);
    }

    private static function text(mixed $value): bool
    {
        return is_string($value) && trim($value) !== '' && preg_match_all('/./us', $value) <= 160;
    }

    private static function bounded(mixed $value, int $min, int $max): bool
    {
        return is_int($value) && $value >= $min && $value <= $max;
    }

    private static function ids(mixed $value): bool
    {
        return is_array($value) && array_is_list($value) && array_all($value, self::id(...));
    }

    private static function unique(array $keys): bool
    {
        return count($keys) === count(array_unique($keys));
    }

    private static function nodes(array $chain): array
    {
        return array_column($chain['nodes'], null, 'id');
    }

    private static function adjacent(array $topology, array $a, array $b): bool
    {
        if ($topology['kind'] === 'free') {
            return true;
        }
        if ($topology['kind'] === 'grid') {
            $row = abs($a['row'] - $b['row']);
            $col = abs($a['column'] - $b['column']);
            return ($topology['diagonal'] ?? false) ? max($row, $col) === 1 : $row + $col === 1;
        }
        return array_any($topology['edges'], static fn ($edge) => $edge === [$a['id'], $b['id']]
            || (!($topology['directed'] ?? false) && $edge === [$b['id'], $a['id']]));
    }

    public static function validDraft(array $chain, array $path): bool
    {
        if (!self::ids($path) || count($path) > $chain['max_length']) {
            return false;
        }
        $nodes = self::nodes($chain);
        $uses = [];
        $previous = null;
        foreach ($path as $key) {
            $node = $nodes[$key] ?? null;
            if (!$node || ($previous && !self::adjacent($chain['topology'], $previous, $node))) {
                return false;
            }
            $uses[$key] = ($uses[$key] ?? 0) + 1;
            if ($uses[$key] > ($node['uses'] ?? 1)) {
                return false;
            }
            $previous = $node;
        }
        return true;
    }

    public static function matchChain(array $chain, array $path): ?string
    {
        if (count($path) < $chain['min_length'] || !self::validDraft($chain, $path)) {
            return null;
        }
        $nodes = self::nodes($chain);
        $chosen = array_map(fn ($key) => $nodes[$key], $path);
        $rule = $chain['rule'];
        if ($rule['kind'] === 'sequence') {
            $tokens = array_column($chosen, 'token');
            foreach ($rule['approved'] as $entry) {
                if (array_any($entry['variants'], fn ($variant) => $variant['tokens'] === $tokens)) {
                    return $entry['id'];
                }
            }
            return null;
        }
        if ($rule['kind'] === 'sum') {
            $terms = array_map(fn ($n) => ['value' => $n['value'] ?? null, 'coefficient' => 1], $chosen);
            return QuantityRules::evaluateIntegerRelation($terms, $rule['operator'], $rule['target']) ? 'complete' : null;
        }
        for ($i = 1; $i < count($chosen); ++$i) {
            $a = $chosen[$i - 1]['exit'] ?? null;
            $b = $chosen[$i]['entry'] ?? null;
            if ($a === null || $b === null || ($rule['operator'] === 'equal' ? $a !== $b : !in_array([$a, $b], $rule['pairs'] ?? [], true))) {
                return null;
            }
        }
        return 'complete';
    }

    public static function check(array $config, string $path): void
    {
        $chain = $config['chain'] ?? null;
        $allowed = ['mode','question','question_simple','question_audio_path','feedback_correct_audio_path','feedback_wrong_audio_path','background','chain','phoneme_blend'];
        if (array_diff(array_keys($config), $allowed) || !is_array($chain) || !isset($chain['nodes'], $chain['topology'], $chain['rule'])
            || !is_array($chain['nodes']) || !array_is_list($chain['nodes']) || count($chain['nodes']) < 2 || count($chain['nodes']) > 20
            || !self::bounded($chain['min_length'] ?? null, 2, 12) || !self::bounded($chain['max_length'] ?? null, $chain['min_length'], 12)) {
            throw new DraftError('invalid_value', "$path/chain");
        }
        $nodes = $chain['nodes'];
        foreach ($nodes as $i => $node) {
            if (!is_array($node) || !self::id($node['id'] ?? null) || !self::text($node['label'] ?? null) || !self::bounded($node['uses'] ?? 1, 1, 4)
                || (isset($node['image'], $node['sprite'])) || array_any(['token','entry','exit'], fn ($key) => isset($node[$key]) && !self::id($node[$key]))
                || (isset($node['value']) && !self::bounded($node['value'], -1000000, 1000000))) {
                throw new DraftError('invalid_value', "$path/chain/nodes/$i");
            }
        }
        if (!self::unique(array_column($nodes, 'id'))) {
            throw new DraftError('duplicate', "$path/chain/nodes");
        }
        $byId = self::nodes($chain);
        $topology = $chain['topology'];
        if (($topology['kind'] ?? '') === 'grid') {
            if (!array_all($nodes, fn ($n) => self::bounded($n['row'] ?? null, 0, 7) && self::bounded($n['column'] ?? null, 0, 7))
                || !self::unique(array_map(fn ($n) => $n['row'] . ',' . $n['column'], $nodes))) {
                throw new DraftError('invalid_value', "$path/chain/topology");
            }
        } elseif (($topology['kind'] ?? '') === 'graph') {
            $edges = $topology['edges'] ?? [];
            if (!is_array($edges) || count($edges) < 1 || count($edges) > 190) {
                throw new DraftError('invalid_count', "$path/chain/topology/edges");
            }
            $keys = [];
            foreach ($edges as $edge) {
                if (!self::ids($edge) || count($edge) !== 2 || $edge[0] === $edge[1] || !isset($byId[$edge[0]], $byId[$edge[1]])) {
                    throw new DraftError('invalid_value', "$path/chain/topology/edges");
                }
                if (!($topology['directed'] ?? false)) {
                    sort($edge, SORT_STRING);
                }
                $keys[] = implode(':', $edge);
            }
            if (!self::unique($keys)) {
                throw new DraftError('duplicate', "$path/chain/topology/edges");
            }
        } elseif (($topology['kind'] ?? '') !== 'free') {
            throw new DraftError('invalid_value', "$path/chain/topology");
        }
        $rule = $chain['rule'];
        if (($rule['kind'] ?? '') === 'sequence') {
            $approved = $rule['approved'] ?? [];
            if (!is_array($approved) || count($approved) < 1 || count($approved) > 24 || !self::bounded($rule['collect'] ?? 1, 1, count($approved))
                || !array_all($nodes, fn ($n) => self::id($n['token'] ?? null))) {
                throw new DraftError('invalid_value', "$path/chain/rule/approved");
            }
            $keys = [];
            $tokens = [];
            foreach ($approved as $i => $entry) {
                if (!self::id($entry['id'] ?? null) || !self::text($entry['label'] ?? null) || !is_array($entry['variants'] ?? null)
                    || count($entry['variants']) < 1 || count($entry['variants']) > 8) {
                    throw new DraftError('invalid_value', "$path/chain/rule/approved/$i");
                }
                $keys[] = $entry['id'];
                foreach ($entry['variants'] as $j => $variant) {
                    $witness = $variant['witness'] ?? null;
                    $sequence = $variant['tokens'] ?? null;
                    if (!self::ids($sequence) || !self::ids($witness) || count($sequence) < $chain['min_length'] || count($sequence) > $chain['max_length']
                        || !self::validDraft($chain, $witness) || $sequence !== array_map(fn ($key) => $byId[$key]['token'] ?? '', $witness)) {
                        throw new DraftError('invalid_solution', "$path/chain/rule/approved/$i/variants/$j/witness");
                    }
                    $tokens[] = implode(':', $sequence);
                }
            }
            if (!self::unique($keys) || !self::unique($tokens)) {
                throw new DraftError('duplicate', "$path/chain/rule/approved");
            }
            if (isset($config['phoneme_blend'])) {
                self::checkPhoneme($config, $path);
            }
            return;
        }
        if (isset($config['phoneme_blend'])) {
            throw new DraftError('invalid_value', "$path/phoneme_blend");
        }
        if (($rule['kind'] ?? '') === 'relation') {
            if (!in_array($rule['operator'] ?? '', ['equal','pairs'], true) || !array_all($nodes, fn ($n) => self::id($n['entry'] ?? null) && self::id($n['exit'] ?? null))) {
                throw new DraftError('invalid_value', "$path/chain/rule");
            }
            if ($rule['operator'] === 'pairs') {
                $pairs = $rule['pairs'] ?? [];
                $keys = [];
                if (!is_array($pairs) || count($pairs) < 1 || count($pairs) > 100) {
                    throw new DraftError('invalid_count', "$path/chain/rule/pairs");
                }
                foreach ($pairs as $pair) {
                    if (!self::ids($pair) || count($pair) !== 2 || !in_array($pair[0], array_column($nodes, 'exit'), true) || !in_array($pair[1], array_column($nodes, 'entry'), true)) {
                        throw new DraftError('invalid_value', "$path/chain/rule/pairs");
                    }
                    $keys[] = implode(':', $pair);
                }
                if (!self::unique($keys)) {
                    throw new DraftError('duplicate', "$path/chain/rule/pairs");
                }
            }
        } elseif (($rule['kind'] ?? '') !== 'sum' || !self::bounded($rule['target'] ?? null, -12000000, 12000000)
            || !array_all($nodes, fn ($n) => self::bounded($n['value'] ?? null, -1000000, 1000000))
            || !in_array($rule['operator'] ?? '', ['equal','less','greater','at_most','at_least'], true)) {
            throw new DraftError('invalid_value', "$path/chain/rule");
        }
        if (!self::ids($rule['witness'] ?? null) || self::matchChain($chain, $rule['witness']) === null) {
            throw new DraftError('invalid_solution', "$path/chain/rule/witness");
        }
    }

    private static function checkPhoneme(array $config, string $path): void
    {
        $b = $config['phoneme_blend'];
        $c = $config['chain'];
        $r = $c['rule'];
        $known = $b['known_tokens'] ?? null;
        $a = $r['approved'][0];
        $target = $a['variants'][0]['tokens'];
        $invalid = !is_array($b) || array_diff(array_keys($b), ['phase','known_tokens','chunks','result_sprite','reaction'])
            || !in_array($b['phase'] ?? '', ['guided','practice','independent'], true) || !self::ids($known)
            || !self::unique($known) || count($known) < 2 || count($known) > 32 || count($c['nodes']) > 8
            || count($r['approved']) !== 1 || ($r['collect'] ?? 1) !== 1 || count($a['variants']) !== 1
            || $c['min_length'] !== count($target) || $c['max_length'] !== count($target) || $c['max_length'] > 8
            || !self::unique($a['variants'][0]['witness']) || empty($config['background']) || empty($config['question_audio_path'])
            || empty($b['result_sprite']) || empty($a['audio_path']);
        $clips = [];
        $labels = [];
        foreach ($c['nodes'] as $n) {
            $token = $n['token'];
            $clip = $n['audio_path'] ?? null;
            if ($invalid || !in_array($token, $known, true) || !$clip || empty($n['sprite']) || isset($n['image']) || ($n['uses'] ?? 1) !== 1
                || $clip === $a['audio_path'] || (isset($clips[$token]) && ($clips[$token] !== $clip || $labels[$token] !== $n['label']))) {
                throw new DraftError('invalid_value', "$path/phoneme_blend", hint: 'Einzellaute, bekannte Grapheme, echte separate Wortaufnahme und Bildsteine angeben.');
            }
            $clips[$token] = $clip;
            $labels[$token] = $n['label'];
        }
        $chunks = $b['chunks'] ?? [];
        if (!is_array($chunks) || !array_is_list($chunks) || count($chunks) > 6) {
            throw new DraftError('invalid_count', "$path/phoneme_blend/chunks");
        }
        $keys = [];
        foreach ($chunks as $i => $chunk) {
            $tokens = $chunk['tokens'] ?? null;
            $clip = $chunk['audio_path'] ?? null;
            if (!self::ids($tokens) || count($tokens) < 2 || count($tokens) >= count($target) || $tokens !== array_slice($target, 0, count($tokens))
                || !$clip || $clip === $a['audio_path'] || in_array($clip, $clips, true)) {
                throw new DraftError('invalid_value', "$path/phoneme_blend/chunks/$i");
            }
            $keys[] = implode(':', $tokens);
        }
        if (!self::unique($keys)) {
            throw new DraftError('duplicate', "$path/phoneme_blend/chunks");
        }
    }

    public static function answer(array $config): array
    {
        $rule = $config['chain']['rule'];
        if ($rule['kind'] !== 'sequence') {
            return $rule['witness'];
        }
        $goal = $rule['collect'] ?? 1;
        return $goal > 1 ? array_slice(array_column($rule['approved'], 'id'), 0, $goal) : $rule['approved'][0]['variants'][0]['witness'];
    }
}
