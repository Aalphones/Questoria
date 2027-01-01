<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Mcp\ContentSchemaCatalog;
use Closure;
use Random\Engine\Mt19937;
use Random\Randomizer;
use stdClass;

/**
 * Spielt eine Mission mit allen möglichen Ziehungen und Ergebnissen durch, einschließlich Rundenwechsel. So
 * fallen auch Fehler auf, die erst aus den Poolwerten entstehen. Gleichwertige Zwischenstände zählen einmal.
 */
final class MissionFlow
{
    /** Bis hierher werden alle Kombinationen eines Schritts gerechnet, darüber eine feste Stichprobe. */
    private const MAX_STATES = 512;
    private const MAX_STEPS = 6000;
    /** Stände, die nach ausgeschöpften Schritten noch bis zum Ende laufen. */
    private const MAX_REST = 32;
    private const EMPTY_CONTEXT = ['round' => [], 'mission' => []];

    private readonly array $events;
    private readonly int $start;
    private readonly int $end;
    /** @var list<array<string, true>> Namen, die ab diesem Schritt noch gelesen werden */
    private array $live = [];
    /** @var array<int, array> Ziehplätze je Schritt */
    private array $slots = [];
    private array $checked = [];
    private int $budget = self::MAX_STEPS;
    private int $sample = 0;
    private bool $isLimited = false;
    private readonly Randomizer $random;
    private readonly stdClass $defs;

    private function __construct(
        private readonly array $mission,
        private readonly string $path,
        private readonly array $objects,
        private readonly array $cards,
        private readonly string $level,
    ) {
        $this->events = $mission['events'];
        $this->start = $mission['rounds']['start'] ?? count($this->events);
        $this->end = $mission['rounds']['end'] ?? -1;
        $this->random = new Randomizer(new Mt19937(1));
        $this->defs = ContentSchemaCatalog::describe('mission', 2)['schema']->{'$defs'};
    }

    /**
     * @param list<string> $levels Lernstufen der Welt
     * @param array<string, array> $cards Karten der Welt nach ID
     * @return list<array{code: string, path: string}> Hinweise
     */
    public static function check(array $mission, string $path, array $objects, array $levels, array $cards): array
    {
        if (!array_any($mission['events'], static fn (array $event): bool => isset($event['outputs']))) {
            return [];
        }
        $isStatic = array_all($mission['events'], static fn (array $event): bool => !isset($event['config']['ref']));
        $isLimited = false;
        foreach ($isStatic ? array_slice($levels, 0, 1) : $levels as $level) {
            $flow = new self($mission, $path, $objects, $cards, $level);
            $flow->run();
            $isLimited = $isLimited || $flow->isLimited;
        }

        return $isLimited ? [['code' => 'limited_coverage', 'path' => "$path/events"]] : [];
    }

    private function run(): void
    {
        $pools = $this->objects[DataPools::KIND] ?? [];
        foreach ($this->events as $step => $event) {
            $config = "$this->path/events/$step/config";
            if ($event['type'] === 'generate') {
                PoolDraws::check($event['config'], $event['outputs'][0]['type']['items'], $pools, $config);
                $this->slots[$step] = PoolDraws::slots($event['config'], $pools, $step);
            } elseif (($event['config']['operation'] ?? '') === 'lookup') {
                self::uniqueKeys($event['config'], $config);
            }
        }
        $this->readAhead();
        $states = $this->play([['context' => self::EMPTY_CONTEXT, 'draws' => [], 'trace' => '']], 0, min($this->start, count($this->events)));
        if (isset($this->mission['rounds'])) {
            $states = $this->playRounds($states, $this->mission['rounds']['count']);
            $this->play($states, $this->end + 1, count($this->events));
        }
    }

    private static function uniqueKeys(array $config, string $path): void
    {
        $seen = [];
        foreach ($config['cases'] as $index => $row) {
            $key = DataValues::lookupKey($row['keys'], $config['order'], "$path/cases/$index/keys");
            if (isset($seen[$key])) {
                throw new DraftError('duplicate', "$path/cases/$index/keys", hint: "Schlüssel steht bereits in Zeile {$seen[$key]}. Bei multiset zählt die Reihenfolge nicht.");
            }
            $seen[$key] = $index;
        }
    }

    /** Merkt je Schritt, was danach noch gelesen wird. Alles andere unterscheidet keine Zwischenstände. */
    private function readAhead(): void
    {
        $reads = [];
        foreach ($this->events as $step => $event) {
            $ref = $event['config']['ref'] ?? null;
            $source = $ref === null ? $event['config'] : $this->objects[$event['type']][$ref]['variants'];
            preg_match_all('/\$\{((?:round|mission)\.\w+)/', json_encode($source, JSON_THROW_ON_ERROR), $matches);
            $reads[$step] = array_fill_keys($matches[1], true);
        }
        $later = [];
        for ($step = count($this->events) - 1; $step >= 0; --$step) {
            $this->live[$step] = $later;
            $later += $reads[$step];
        }
        // Eine weitere Runde liest Missionswerte erneut.
        for ($step = $this->start; $step <= $this->end; ++$step) {
            for ($other = $this->start; $other <= $this->end; ++$other) {
                $this->live[$step] += array_filter($reads[$other], static fn (string $name): bool => str_starts_with($name, 'mission.'), ARRAY_FILTER_USE_KEY);
            }
        }
    }

    /** @return array<string, array> Verschiedene Stände nach dem letzten Schritt */
    private function play(array $states, int $from, int $until): array
    {
        for ($step = $from; $step < $until; ++$step) {
            if ($this->budget <= 0 && count($states) > self::MAX_REST) {
                $states = array_slice($states, 0, self::MAX_REST);
                $this->isLimited = true;
            }
            $limit = intdiv(self::MAX_STATES, max(1, count($states))) + 1;
            $next = [];
            foreach ($states as $state) {
                foreach ($this->expand(fn (Closure $choose): array => $this->step($state, $step, $choose), $limit) as $result) {
                    if ($step < $this->start || $step > $this->end) {
                        $result['draws'] = [];
                    }
                    $this->keep($next, $this->key($result, $this->live[$step]), $result);
                }
            }
            $states = $next;
        }

        return $states;
    }

    /** Jeder Rundenanfang wird einmal gespielt. Wiederholt sich die Menge der Anfänge, ist der Rest bekannt. */
    private function playRounds(array $starts, int|string $count): array
    {
        $isFree = $count === 'free';
        $first = array_fill_keys(array_filter(array_keys($this->live[$this->end]), static fn (string $name): bool => str_starts_with($name, 'mission.')), true);
        $layer = [];
        foreach ($starts as $state) {
            $this->keep($layer, $this->key($state, $first), $state);
        }
        $known = $played = $seen = [];
        for ($round = 0; ; ++$round) {
            $following = [];
            foreach ($layer as $key => $state) {
                if (!isset($played[$key])) {
                    if ($this->budget <= 0) {
                        $this->isLimited = true;
                        continue;
                    }
                    $state['trace'] = 'Runde ' . ($round + 1);
                    $ends = $this->play([$state], $this->start, $this->end + 1);
                    $next = [];
                    foreach ($ends as $end) {
                        $end['context']['round'] = [];
                        $this->keep($next, $this->key($end, $first), $end);
                    }
                    $played[$key] = ['ends' => $ends, 'next' => $next];
                }
                $following += $played[$key]['next'];
            }
            if ($isFree) {
                $known += $layer;
                $layer = array_diff_key($following, $known);
                if (!$layer || $this->budget <= 0) {
                    break;
                }
                continue;
            }
            if ($round >= $count - 1 || $this->budget <= 0) {
                break;
            }
            ksort($following);
            $signature = md5(implode('|', array_keys($following)));
            if (isset($seen[$signature])) {
                $period = $round - $seen[$signature];
                $round = $count - 1 - ($count - 1 - $round) % $period;
                if ($round >= $count - 1) {
                    // Die letzte Runde beginnt genau mit `$layer`.
                    break;
                }
            } else {
                $seen[$signature] = $round;
            }
            $layer = $following;
        }
        $result = [];
        foreach ($isFree ? $played : array_intersect_key($played, $layer) as $entry) {
            $result += $entry['ends'];
        }

        return array_slice($result, 0, self::MAX_STATES);
    }

    /** Bei gleichem Schlüssel bleibt der größere Stand, damit die Größengrenze den schlechtesten Fall trifft. */
    private function keep(array &$states, string $key, array $state): void
    {
        if (!isset($states[$key]) || strlen(serialize($state['context'])) > strlen(serialize($states[$key]['context']))) {
            $states[$key] = $state;
        }
    }

    private function key(array $state, array $live): string
    {
        $read = [];
        foreach ($state['context'] as $scope => $values) {
            foreach ($values as $name => $value) {
                if (isset($live["$scope.$name"])) {
                    $read["$scope.$name"] = $value;
                }
            }
        }
        ksort($read);

        return md5(serialize([$read, $state['draws']]));
    }

    /** Alle Entscheidungen eines Schritts der Reihe nach, bei zu vielen eine Stichprobe mit jedem Element. */
    private function expand(Closure $run, int $limit): array
    {
        $limit = max(1, min($limit, $this->budget));
        $results = $path = [];
        do {
            $depth = 0;
            $sizes = [];
            $results[] = $run(static function (int $size) use (&$path, &$depth, &$sizes): int {
                $sizes[$depth] = $size;
                $path[$depth] ??= 0;

                return $path[$depth++];
            });
            --$this->budget;
            if (count($results) === 1 && array_product($sizes) > $limit) {
                return $this->sample($run, $limit, max($sizes));
            }
            while ($depth > 0 && ++$path[$depth - 1] >= $sizes[$depth - 1]) {
                unset($path[--$depth]);
            }
        } while ($depth > 0);

        return $results;
    }

    private function sample(Closure $run, int $limit, int $width): array
    {
        $this->isLimited = true;
        $results = [];
        for ($count = 0; $count < $limit; ++$count) {
            $offset = $this->sample++;
            $depth = 0;
            $results[] = $run(function (int $size) use ($count, $width, $offset, &$depth): int {
                return $count < $width ? ($offset + $depth++) % $size : $this->random->getInt(0, $size - 1);
            });
            --$this->budget;
        }

        return $results;
    }

    private function step(array $state, int $step, Closure $choose): array
    {
        $event = $this->events[$step];
        $path = "$this->path/events/$step";
        $output = $event['outputs'][0] ?? null;
        try {
            $value = null;
            switch ($event['type']) {
                case 'generate':
                    $draw = PoolDraws::draw($event['config'], $this->slots[$step], $state['draws'], $choose, "$path/config");
                    $state['draws'] = $draw['draws'];
                    $value = $draw['values'];
                    $state['trace'] .= " · Schritt $step zieht " . implode(', ', array_slice($draw['ids'], 0, 8)) . (count($draw['ids']) > 8 ? ' …' : '');
                    break;
                case 'compose':
                    $value = DataValues::compose(DataValues::resolve($event['config'], $state['context'], "$path/config"), "$path/config");
                    break;
                case 'reveal':
                    return $state;
                default:
                    $configs = [];
                    foreach ($this->configs($event, "$path/config") as $base => $config) {
                        $configs[] = $this->playable($event['type'], $config, $state['context'], $base);
                    }
                    if ($output === null) {
                        return $state;
                    }
                    $config = $configs[count($configs) > 1 ? $choose(count($configs)) : 0];
                    if ($event['type'] === 'interaction_scene') {
                        $report = InteractionRules::outcomes($config);
                        $this->isLimited = $this->isLimited || $report['limited'];
                        $outcomes = $report['outcomes'];
                        $result = $outcomes[count($outcomes) > 1 ? $choose(count($outcomes)) : 0];
                    } else {
                        $result = self::outcome($event['type'], $config, $choose);
                    }
                    $value = array_intersect_key($result, $output['type']['fields']);
            }
            $state['context'] = DataValues::write($state['context'], $output, $value, "$path/outputs/0");

            return $state;
        } catch (DraftError $error) {
            $authored = $this->authored($error->path);
            $trace = preg_replace('/^ · /', '', $state['trace']);
            throw new DraftError($error->getMessage(), $authored, hint: implode(' ', array_filter([
                $error->hint ?? 'Die eingesetzten Werte ergeben keine spielbare Aufgabe' . ($authored === $error->path ? '.' : ', Feld ' . substr($error->path, strlen($authored)) . '.'),
                $trace === '' ? null : "Tritt auf bei: $trace.",
            ])));
        }
    }

    /** Alle Fassungen dieser Lernstufe. Fehlt sie, gilt wie im Spiel die erste vorhandene. */
    private function configs(array $event, string $path): iterable
    {
        $ref = $event['config']['ref'] ?? null;
        if ($ref === null) {
            yield $path => $event['config'];
            return;
        }
        $type = $event['type'];
        $variants = $this->objects[$type][$ref]['variants'];
        $level = isset($variants[$this->level]) ? $this->level : (string) array_key_first($variants);
        $variant = $variants[$level];
        $base = "/$type/$ref/variants/$level";
        if (isset($variant['pool'])) {
            foreach ($variant['pool'] as $index => $item) {
                yield "$base/pool/$index" => $type === 'trace_path' ? $item : array_diff_key($item, ['id' => true, 'repeat_group' => true]);
            }
        } elseif (isset($variant['generated'])) {
            foreach (['min', 'max'] as $edge) {
                $template = $variant['generated']['template'];
                $values = array_map(static fn (array $range): int => $range[$edge], $variant['generated']['ranges']);
                array_walk_recursive($template, static function (mixed &$value) use ($values): void {
                    if (is_string($value)) {
                        $value = preg_match('/^\{(\w+)\}$/D', $value, $match) && isset($values[$match[1]])
                            ? $values[$match[1]]
                            : preg_replace_callback('/\{(\w+)\}/', static fn (array $match): string => (string) ($values[$match[1]] ?? $match[0]), $value);
                    }
                });
                yield "$base/generated/template" => $template;
            }
        } else {
            yield $base => $variant;
        }
    }

    /** Eingesetzte Werte bilden eine Aufgabe, die dieselben Regeln erfüllt wie eine feste. */
    private function playable(string $type, array $config, array $context, string $path): array
    {
        if (!DataValues::isDynamic($config)) {
            return $config;
        }
        $authored = $config;
        $config = DataValues::resolve($config, $context, $path);
        foreach (['card_id', 'reward_id'] as $field) {
            if (isset($config[$field]['$content'])) {
                $config[$field] = $config[$field]['$content']['id'];
            }
        }
        foreach ($config['accepted_answers'] ?? [] as $index => $answer) {
            if (is_int($answer) || is_float($answer)) {
                $config['accepted_answers'][$index] = DataValues::text($answer, $path);
            }
        }
        if (is_array($config['question_image'] ?? null)) {
            $config['question_image'] = self::assetId($config['question_image'], 'illustration', "$path/question_image", 'Illustration verwenden.');
        }
        if (is_array($config['question_audio_path'] ?? null)) {
            $config['question_audio_path'] = self::assetId($config['question_audio_path'], 'voice', "$path/question_audio_path", 'Aufnahme verwenden.');
        }
        foreach (['feedback_correct_audio_path', 'feedback_wrong_audio_path'] as $field) {
            if (is_array($config[$field] ?? null)) {
                $config[$field] = self::assetId($config[$field], 'voice', "$path/$field", 'Aufnahme verwenden.');
            }
        }
        foreach ($config['gates'] ?? [] as $index => $gate) {
            if (is_array($gate['question_audio_path'] ?? null)) {
                $config['gates'][$index]['question_audio_path'] = self::assetId($gate['question_audio_path'], 'voice', "$path/gates/$index/question_audio_path", 'Aufnahme verwenden.');
            }
        }
        if ($type === 'image_search' && is_array($config['image'])) {
            $config['image'] = self::assetId($config['image'], 'background', "$path/image", 'Hintergrundbild verwenden.');
        }
        foreach (['options', 'pairs', 'categories', 'items'] as $list) {
            foreach ($config[$list] ?? [] as $index => $item) {
                if (isset($item['image']['$asset'])) {
                    $config[$list][$index]['image'] = $item['image']['$asset']['id'];
                }
                if (isset($item['audio_path']['$asset'])) {
                    $config[$list][$index]['audio_path'] = self::assetId($item['audio_path'], 'voice', "$path/$list/$index/audio_path", 'Aufnahme verwenden.');
                }
            }
        }
        if ($type === 'memory' && isset($config['pairs'])) {
            foreach ($config['pairs'] as $index => $pair) {
                foreach (['first_image', 'second_image'] as $field) {
                    if (!isset($pair[$field]) || is_string($authored['pairs'][$index][$field] ?? null)) {
                        continue;
                    }
                    $config['pairs'][$index][$field] = self::assetId($pair[$field], 'answer', "$path/pairs/$index/$field", 'Antwortbild verwenden.');
                }
            }
        }
        $signature = md5($path . serialize($config));
        if (isset($this->checked[$signature])) {
            return $config;
        }
        $defs = $this->defs;
        $rule = $type . '_config';
        if (isset($defs->$rule)) {
            // Eingesetzte IDs verbinden nur Gegenstand und Korb, dafür genügt jeder sichtbare Text.
            $probe = $config;
            foreach (['categories', 'items'] as $list) {
                foreach ($probe[$list] ?? [] as $index => $item) {
                    foreach (['id', 'category'] as $key) {
                        if (isset($item[$key]) && trim($item[$key]) !== '') {
                            $probe[$list][$index][$key] = 'id';
                        }
                    }
                }
            }
            DefinitionSchema::validate($defs, $rule, $probe, $path);
        }
        VariantRules::config($type, $config, $path, true);
        if ($type === 'reward') {
            AwardRules::check($config, $path, $this->cards, array_filter($this->objects['reward'] ?? [], static fn (array $row): bool => isset($row['package'])));
        }
        if ($type === 'multiple_choice' && !isset($config['correct_indices'])) {
            $matches = array_keys($config['options'], $config['options'][$config['correct_index']]);
            if (count($matches) > 1) {
                throw new DraftError('ambiguous_answer', "$path/options", hint: "Die richtige Antwort „{$config['options'][$config['correct_index']]['label']}“ steht mehrfach zur Wahl.");
            }
        }
        $this->checked[$signature] = true;

        return $config;
    }

    /** Medien-ID aus einem eingesetzten `$asset`-Wert der verlangten Rolle. */
    private static function assetId(mixed $value, string $role, string $path, string $hint): string
    {
        $asset = is_array($value) ? ($value['$asset'] ?? null) : null;
        if (($asset['role'] ?? null) !== $role || !is_string($asset['id'] ?? null)) {
            throw new DraftError('type_mismatch', $path, hint: $hint);
        }

        return $asset['id'];
    }

    /** Ergebnisfelder wie `interactionData` im Browser, mit je einem richtigen und falschen Verlauf. */
    private static function outcome(string $type, array $config, Closure $choose): array
    {
        $result = ['completed' => true];
        if ($type === 'card_duel') {
            $won = !($config['allow_loss'] ?? false) || $choose(2) === 0;
            $target = $config['rounds_to_win'];
            return $result + ['duel_won' => $won, 'duel_draw' => false, 'player_score' => $won ? $target : 0, 'opponent_score' => $won ? 0 : $target, 'rounds' => $target, 'player_points' => $won ? 5 : 2, 'opponent_points' => $won ? 2 : 5];
        }
        if ($type === 'hill_climb') {
            return $result + ['distance' => $config['goal'], 'coins' => $choose(2) === 0 ? 0 : array_sum(array_column($config['coins'] ?? [], 'value')), 'ticks' => $config['max_ticks'] ?? 3600];
        }
        if ($type === 'grid_puzzle') {
            $result += ['won' => true, 'grid_score' => ($config['goal']['type'] === 'score' ? $config['goal']['target'] : $choose(2)), 'turns' => $config['max_turns']];
            if (isset($config['assessment'])) {
                $recipe = array_column($config['recipes'], null, 'id')[$config['assessment']['recipe_id']];
                $labels = array_column($config['palette'], 'label', 'id');
                $first = $choose(2) === 0;
                $result += ['correct' => $first, 'score' => (int)$first, 'attempts' => $first ? 1 : 2, 'answer' => [implode(' + ', array_map(static fn ($id) => $labels[$id], $recipe['inputs']))]];
            }
            return $result;
        }
        if ($type === 'micro_rally') {
            $time = $choose(2) === 0 ? 1000 : $config['time_limit'] * 1000;
            $rank = $choose($config['opponents'] + 1) + 1;

            return $result + ['time_ms' => $time, 'best_lap_ms' => max(1, intdiv($time, $config['laps'])), 'rank' => $rank,
                'collisions' => $choose(2) === 0 ? 0 : $config['time_limit'] * 2, 'laps' => $config['laps'],
                'won' => $rank === 1 && $time <= ($config['target_ms'] ?? PHP_INT_MAX)];
        }
        if ($type === 'runner') {
            $config = RunnerRules::compile($config);
            $team = $config['profile'] === 'troop' ? ($choose(2) === 0 ? 1 : ($config['max_troop'] ?? 200)) : 1;
            // Each passed row contributes at most one action. Model the bounded extremes,
            // not a second simulation in PHP; actual outcome is written by the browser.
            $enemies = $gates = $score = 0;
            foreach ($config['rows'] as $row) {
                $kinds = array_column($row['pieces'], 'kind');
                $gates += (int) in_array('gate', $kinds, true);
                $enemies += (int) in_array('enemy', $kinds, true);
                $score += max(array_map(static fn (array $piece): int => match ($piece['kind']) {
                    'pickup', 'ring' => $piece['amount'],
                    'hurdle', 'overhang' => 1,
                    'enemy' => 5,
                    default => 0,
                }, $row['pieces']));
            }
            return $result + ['team_power' => $team, 'troop_count' => $team,
                'score' => $choose(2) === 0 ? ($config['required_collect'] ?? 0) : $score,
                'distance' => $config['length'], 'hits' => $choose(2) === 0 ? 0 : $config['health'] - 1,
                'gates_passed' => $gates, 'enemies_defeated' => $choose(2) === 0 ? 0 : $enemies];
        }
        if ($type === 'gesture') {
            return $result + ['spell_id' => $config['id'], 'attempts' => $choose(2) + 1];
        }
        if (($type === 'attention' && ($config['free'] ?? false)) || (in_array($type, MathWorkbenchRules::TYPES, true) && ($config['free_play'] ?? false)) || ($type === 'light_sequence' && ($config['mode'] ?? '') === 'free_play') || ($type === 'image_search' && ($config['mode'] ?? '') === 'explore') || $type === 'storybook' || $type === 'lane_tower' || $type === 'strategy_simulation') {
            return $result;
        }
        if (in_array($type, ['dialog', 'reward', 'interaction_scene', 'dress_up'], true) || ($type === ClimbRules::TYPE && empty($config['gates']))) {
            return $result;
        }
        if ($type === 'squad_battle') {
            return $result + ['victory' => true,'survivors' => 1,'rounds' => 1,'team_power' => 1];
        }
        if ($type === 'assembly_composer') {
            return $result + ['assembly_result' => json_encode([
                'schema_version' => 1,
                'definition_id' => $config['definition_id'] ?? '',
                'definition_revision' => $config['definition_revision'] ?? 1,
                'instances' => [], 'metrics' => [], 'valid' => false,
            ], JSON_THROW_ON_ERROR)];
        }
        if (($type === 'memory' && isset($config['number_groups'])) || ($type === 'creative' && !CreativeRules::isScored($config)) || ($type === 'trace_path' && ($config['mode'] === 'free' || isset($config['story'])))) {
            return $result;
        }
        if ($type === 'creative') {
            $isCorrect = $choose(2) === 0;
            $answer = $config['mode'] === 'mix' ? [$config['mix_target']] : array_column($config['regions'], 'target');
        } elseif ($type === 'trace_path') {
            $isCorrect = $choose(2) === 0;
            $answer = range(0, count($config['strokes']) - 1);
        } elseif ($type === 'multiple_choice') {
            if (isset($config['correct_indices'])) {
                $expected = $config['correct_indices'];
                sort($expected);
                $isCorrect = $choose(2) === 0;
                if ($isCorrect) {
                    $answer = $expected;
                } else {
                    $size = count($config['options']);
                    $mask = $choose((1 << $size) - 1) + 1;
                    $answer = array_values(array_filter(range(0, $size - 1), static fn (int $index): bool => ($mask & (1 << $index)) !== 0));
                    if ($answer === $expected) {
                        $answer = array_slice($expected, 0, -1);
                    }
                }
            } else {
                $answer = $choose(count($config['options']));
                $isCorrect = $answer === $config['correct_index'];
            }
        } elseif ($type === ClimbRules::TYPE) {
            $isCorrect = $choose(2) === 0;
            // Erste Wahl je Tor. Der falsche Verlauf wählt überall einen anderen Block.
            $answer = array_map(
                static fn (array $gate): int => $isCorrect ? $gate['correct_index'] : (int) ($gate['correct_index'] === 0),
                $config['gates'],
            );
        } elseif (in_array($type, ['logic_path', 'attention'], true)) {
            $isCorrect = $choose(2) === 0;
            $answer = $type === 'logic_path' ? array_map('strval', $config['solution']) : LogicAttentionRules::answer($config);
        } elseif ($type === 'light_sequence') {
            $isCorrect = $choose(2) === 0;
            $expected = $config['mode'] === 'continue' ? array_slice($config['sequence'], -$config['hidden']) : $config['sequence'];
            // Der falsche Verlauf tippt an jeder Stelle zuerst ein anderes Signal.
            $ids = array_column($config['signals'], 'id');
            $answer = $isCorrect ? $expected : ($config['mode'] === 'count_taps' ? array_slice($expected, 0, -1) : array_map(
                static fn (string $id): string => array_values(array_diff($ids, [$id]))[0],
                $expected,
            ));
        } else {
            $isCorrect = $choose(2) === 0;
            $rows = match ($type) {
                'puzzle', 'arrangement' => match ($config['mode']) {
                    'semantic_path' => SemanticPathRules::answer($config),
                    'segment' => array_map('strval', $config['cuts'][0]),
                    'grid' => array_map(static fn (int $i): string => 'tile_' . $i, range(0, $config['grid']['rows'] * $config['grid']['columns'] - 1)),
                    default => $config['solutions'][0] ?? array_column($config['parts'] ?? [], 'id'),
                },
                'sorting' => array_slice(array_column($config['items'], 'id'), 0, $config['show_count'] ?? null),
                'word_match' => array_keys($config['pairs']),
                'memory' => range(1, count($config['pairs'])),
                'text_input' => [],
                'quantity_board', 'cell_grid' => $config['solution'],
                'measuring_tool' => [$config['min'] + (int) round(($config['target_value'] - $config['min']) / $config['increment']) * $config['increment']],
            };
            $answer = $type === 'text_input'
                ? ($isCorrect ? $config['accepted_answers'][0] : 'beliebige andere Eingabe')
                : ($isCorrect ? $rows : (in_array($type, MathWorkbenchRules::TYPES, true) ? array_map(static fn (int $n): int => $n + 1, $rows) : array_reverse($rows)));
        }

        $attempts = $isCorrect ? 1 : 2;
        if ($type === 'memory' && !$isCorrect) {
            $attempts += intdiv(count($config['pairs']), 2);
        }
        return $result + ['correct' => $isCorrect, 'score' => (int) $isCorrect, 'attempts' => $attempts, 'answer' => $answer];
    }

    /** Kürzt den Pfad eines eingesetzten Werts auf das Feld, das in der Definition steht. */
    private function authored(string $path): string
    {
        $segments = explode('/', substr($path, 1));
        $value = $this->objects[$segments[0]][$segments[1]] ?? null;
        $authored = "/$segments[0]/$segments[1]";
        foreach (array_slice($segments, 2) as $segment) {
            if (!is_array($value) || !array_key_exists($segment, $value)) {
                // Ein fehlendes Feld bleibt genannt, sofern kein ganzer Wert eingesetzt wird.
                return isset($value['$bind']) || !is_array($value) ? $authored : "$authored/$segment";
            }
            $value = $value[$segment];
            $authored .= "/$segment";
        }

        return $authored;
    }
}
