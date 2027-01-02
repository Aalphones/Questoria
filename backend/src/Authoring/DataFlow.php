<?php

declare(strict_types=1);

namespace App\Authoring;

/**
 * Statische Prüfung der dynamischen Felder einer Mission: Jede Referenz `${bereich.name.pfad}` liest eine
 * Ausgabe, die ein früherer Schritt deklariert, und passt zum Typ des Zielfelds. Die Schreibweise entspricht
 * `frontend/src/app/services/data-context.ts`.
 */
final class DataFlow
{
    /** Eventtypen, deren Komponente ihre deklarierten Ausgaben wirklich schreibt. */
    private const PRODUCERS = ['generate', 'compose', 'dialog', 'reward', 'gesture', 'logic_path', 'attention', 'interaction_scene', 'multiple_choice', 'text_input', 'sorting', 'word_match', 'memory', 'light_sequence', ...MathWorkbenchRules::TYPES, 'creative', 'trace_path', ClimbRules::TYPE, 'puzzle', 'arrangement', 'assembly_composer', 'squad_battle', 'card_duel', 'runner', 'micro_rally', 'hill_climb', 'grid_puzzle'];
    private const QUESTION = ['/question' => 'text', '/question_simple' => 'text', '/question_audio_path' => 'voice', '/feedback_correct_audio_path' => 'voice', '/feedback_wrong_audio_path' => 'voice'];
    /** Bindbare Felder je Eventtyp mit erlaubtem Datentyp, `*` steht für jeden. */
    public const FIELDS = [
        'reveal' => [
            '/items/*/text' => 'text|number', '/items/*/simple' => 'text', '/button' => 'text',
            '/items/*/image' => 'answer', '/background' => 'background', '/sound' => 'voice',
            '/layers/*/image' => 'layer',
        ],
        'dialog' => ['/lines/*/text' => 'text', '/lines/*/text_simple' => 'text'],
        'reward' => ['/card_id' => 'card', '/reward_id' => 'reward'],
        'multiple_choice' => self::QUESTION + [
            '/options' => 'list', '/options/*/label' => 'text', '/options/*/image' => 'answer', '/options/*/audio_path' => 'voice', '/correct_index' => 'number',
            '/question_image' => 'illustration',
        ],
        'text_input' => self::QUESTION + ['/accepted_answers' => 'list', '/accepted_answers/*' => 'text|number'],
        'sorting' => self::QUESTION + [
            '/categories' => 'list', '/categories/*/id' => 'text', '/categories/*/label' => 'text', '/categories/*/image' => 'answer', '/categories/*/audio_path' => 'voice',
            '/items' => 'list', '/items/*/id' => 'text', '/items/*/label' => 'text', '/items/*/category' => 'text', '/items/*/image' => 'answer', '/items/*/audio_path' => 'voice',
        ],
        'word_match' => self::QUESTION + ['/pairs' => 'list', '/pairs/*/word' => 'text', '/pairs/*/image' => 'answer', '/pairs/*/audio_path' => 'voice'],
        'memory' => self::QUESTION + [
            '/pairs' => 'list', '/pairs/*/first' => 'text|number', '/pairs/*/second' => 'text|number',
            '/pairs/*/first_image' => 'answer', '/pairs/*/second_image' => 'answer',
            '/number_groups/values' => 'list',
        ],
        'logic_path' => self::QUESTION + ['/board' => 'list', '/solution' => 'list'],
        'attention' => self::QUESTION,
        'creative' => ['/question' => 'text', '/question_audio_path' => 'voice', '/feedback_correct_audio_path' => 'voice', '/feedback_wrong_audio_path' => 'voice'],
        'runner' => ['/team_power' => 'number'],
        'trace_path' => ['/question' => 'text', '/question_audio_path' => 'voice', '/feedback_correct_audio_path' => 'voice', '/feedback_wrong_audio_path' => 'voice', '/strokes' => 'list'],
        'light_sequence' => self::QUESTION + ['/sequence' => 'list', '/sequence/*' => 'text'],
        ClimbRules::TYPE => [
            '/gates/*/question' => 'text', '/gates/*/question_audio_path' => 'voice', '/gates/*/answers/*/label' => 'text',
            '/gates/*/correct_index' => 'number', '/lines/*/text' => 'text',
        ],
        'puzzle' => self::QUESTION + ['/parts/*/label' => 'text', '/slots/*/label' => 'text', '/metrics/*/label' => 'text'],
        'squad_battle' => ['/reinforcements' => 'number'],
        'assembly_composer' => self::QUESTION + ['/restore' => 'text', '/parts/*/label' => 'text', '/slots/*/label' => 'text', '/metrics/*/label' => 'text'],
        'arrangement' => self::QUESTION + ['/parts/*/label' => 'text', '/slots/*/label' => 'text', '/metrics/*/label' => 'text', '/segments/*' => 'text'],
        'quantity_board' => self::QUESTION + [
            '/groups/*/initial' => 'number', '/groups/*/capacity' => 'number', '/groups/*/weight' => 'number',
            '/rules/*/coefficients/*' => 'number', '/rules/*/value' => 'number',
            '/solution/*' => 'number', '/inventory' => 'number',
        ],
        'cell_grid' => self::QUESTION + [
            '/cells/*/initial' => 'number', '/rules/*/value' => 'number', '/solution/*' => 'number',
        ],
        'measuring_tool' => self::QUESTION + [
            '/min' => 'number', '/max' => 'number', '/initial' => 'number', '/increment' => 'number',
            '/target_value' => 'number', '/tolerance' => 'number', '/measure' => 'number', '/reference' => 'number',
        ],
        'number_line' => self::QUESTION + [
            '/min' => 'number', '/max' => 'number', '/target' => 'number', '/step' => 'number', '/label_every' => 'number',
        ],
        'image_search' => self::QUESTION + [
            '/image' => 'background', '/targets' => 'list', '/find_all' => 'boolean', '/find_count' => 'number',
        ],
        'compose' => ['/inputs' => 'list', '/inputs/*' => '*', '/cases/*/value' => '*', '/default' => '*'],
    ];
    private const REFERENCE = '/\$\{([^{}]*)\}/';
    private const PATH = '/^(round|mission)\.[A-Za-z_][A-Za-z0-9_]{0,63}(?:\.(?:[A-Za-z_][A-Za-z0-9_]{0,63}|0|[1-9][0-9]{0,8}))*$/D';
    private const BLOCKED = ['__proto__', 'constructor', 'prototype'];
    private const PRINTABLE = ['text', 'number', 'boolean'];

    /** @param array<string, array> $steps Events in Spielreihenfolge nach ihrem Pfad */
    public static function check(array $steps, array $objects = [], array $pools = [], ?array $rounds = null): void
    {
        $writers = [];
        $position = 0;
        foreach ($steps as $path => $event) {
            foreach ($event['outputs'] ?? [] as $index => $output) {
                $name = $output['scope'] . '.' . $output['name'];
                if (isset($writers[$name])) {
                    throw new DraftError('duplicate_output', "$path/outputs/$index/name", hint: "$name nur einmal schreiben oder anders benennen.");
                }
                $writers[$name] = ['step' => $position, 'type' => $output['type']];
            }
            ++$position;
        }
        $position = 0;
        foreach ($steps as $path => $event) {
            if ($rounds && $position === $rounds['start']) {
                foreach ($writers as $key => $writer) {
                    if (str_starts_with($key, 'round.') && $writer['step'] < $position) {
                        unset($writers[$key]);
                    }
                }
            }
            self::output($event, $path, $pools, $objects);
            foreach (self::configs($event, $objects, $path) as $base => $config) {
                foreach (self::bindings($config, '') as [$pointer, $template]) {
                    self::binding($template, $event['type'], $pointer, $base . $pointer, $writers, $position);
                }
                // Gesture uses label for its spoken instruction, not question.
                // Optional question fields must never trigger an undefined-key warning.
                $question = $event['type'] === 'gesture' ? ($config['label'] ?? null) : ($config['question'] ?? null);
                if (is_string($config['question_audio_path'] ?? null) && (is_array($question) || is_array($config['question_simple'] ?? null))) {
                    throw new DraftError('dynamic_audio', "$base/question_audio_path", hint: 'Aufnahme ebenfalls aus dem Pool einsetzen oder entfernen.');
                }
                foreach ($config['gates'] ?? [] as $i => $gate) {
                    if (is_string($gate['question_audio_path'] ?? null) && is_array($gate['question'])) {
                        throw new DraftError('dynamic_audio', "$base/gates/$i/question_audio_path", hint: 'Aufnahme ebenfalls aus dem Pool einsetzen oder entfernen.');
                    }
                }
                foreach (['options' => 'label', 'pairs' => 'word', 'categories' => 'label', 'items' => 'label'] as $list => $textField) {
                    if (!is_array($config[$list] ?? null)) {
                        continue;
                    }
                    foreach ($config[$list] as $i => $item) {
                        if (is_array($item) && is_string($item['audio_path'] ?? null) && is_array($item[$textField] ?? null)) {
                            throw new DraftError('dynamic_audio', "$base/$list/$i/audio_path", hint: 'Aufnahme ebenfalls aus dem Pool einsetzen oder entfernen.');
                        }
                    }
                }
                foreach ($config['lines'] ?? [] as $i => $line) {
                    if (isset($line['audio_path']) && (is_array($line['text']) || is_array($line['text_simple'] ?? null))) {
                        throw new DraftError('dynamic_audio', "$base/lines/$i/audio_path", hint: 'Bei dynamischem Text feste Aufnahme entfernen.');
                    }
                }
            }
            ++$position;
        }
    }

    /** @return iterable<string, array> Alle Fassungen eines Schritts nach ihrem Pfad */
    public static function configs(array $event, array $objects, string $path): iterable
    {
        $ref = $event['config']['ref'] ?? null;
        if ($ref === null) {
            yield "$path/config" => $event['config'];
            return;
        }
        $type = $event['type'];
        foreach ($objects[$type][$ref]['variants'] as $level => $variant) {
            $base = "/$type/$ref/variants/$level";
            if (isset($variant['pool'])) {
                foreach ($variant['pool'] as $i => $item) {
                    yield "$base/pool/$i" => $item;
                }
            } elseif (isset($variant['generated'])) {
                yield "$base/generated/template" => $variant['generated']['template'];
            } else {
                yield $base => $variant;
            }
        }
    }

    private static function output(array $event, string $path, array $pools, array $objects): void
    {
        $kind = $event['type'];
        $config = $event['config'];
        $type = $event['outputs'][0]['type'] ?? null;
        if ($type === null && !in_array($kind, ['generate', 'compose'], true)) {
            return;
        }
        if (!in_array($kind, self::PRODUCERS, true)) {
            throw new DraftError('unsupported_output', "$path/outputs", hint: "Der Eventtyp $kind erzeugt keine Ausgaben. outputs entfernen.");
        }
        $target = "$path/outputs/0/type";
        if ($kind === 'generate') {
            if (($type['type'] ?? '') !== 'list' || ($type['min_items'] ?? 0) > $config['count']) {
                throw new DraftError('type_mismatch', $target, hint: 'Liste passend zu count deklarieren.');
            }
            if (!in_array(count($config['sources']), [1, $config['count']], true)) {
                throw new DraftError('invalid_count', "$path/config/sources", hint: 'Eine Quelle oder eine je Position angeben.');
            }
            foreach ($config['sources'] as $index => $source) {
                if (!in_array($source['pool'], $pools, true)) {
                    throw new DraftError('missing_reference', "$path/config/sources/$index/pool", hint: 'Pool unter data_pool_ids nennen.');
                }
            }
            return;
        }
        if ($kind === 'compose') {
            $expected = match ($config['operation']) {
                'sum', 'product' => 'number',
                'group' => 'list',
                'lookup' => $type['type'] ?? null,
                default => 'text',
            };
            if (!$type || $type['type'] !== $expected) {
                throw new DraftError('type_mismatch', $target, hint: 'Ausgabe passend zur Operation deklarieren.');
            }
            return;
        }
        $fields = self::outcomeFields($kind, RoundRules::isScored($event, $objects));
        if ($kind === 'multiple_choice') {
            $answerTypes = [];
            foreach (self::configs($event, $objects, $path) as $variant) {
                $answerTypes[isset($variant['correct_indices']) ? 'list' : 'number'] = true;
            }
            if (count($answerTypes) === 1) {
                $fields['answer'] = array_key_first($answerTypes);
            } else {
                // In einem Pool mit gemischten Antwortmodi bleiben nur die
                // typstabilen Ergebnisfelder verfügbar.
                unset($fields['answer']);
            }
        }
        if ($type['type'] !== 'object') {
            throw new DraftError('type_mismatch', $target, hint: 'Ergebnisfelder als object deklarieren.');
        }
        foreach ($type['fields'] as $key => $field) {
            if ($kind === 'multiple_choice' && $key === 'answer' && $field['type'] === 'list' && ($field['min_items'] ?? 0) > 1) {
                throw new DraftError('type_mismatch', "$target/fields/$key/min_items", hint: 'Die erste bestätigte Auswahl kann nur einen Eintrag enthalten.');
            }
            if (($fields[$key] ?? null) !== $field['type']
                || ($field['type'] === 'list' && $field['items']['type'] !== (($kind === 'interaction_scene' ? $key === 'action_ids' : in_array($kind, ['sorting', 'light_sequence', 'logic_path', 'attention', 'puzzle', 'arrangement', 'creative'], true)) ? 'text' : 'number'))) {
                throw new DraftError('type_mismatch', "$target/fields/$key", hint: 'Nur passende Ergebnisfelder verwenden: ' . implode(', ', array_keys($fields)));
            }
        }
    }

    /** @return array<string, string> Ergebnisfelder mit Datentyp, leer ohne wählbare Felder */
    public static function outcomeFields(string $kind, bool $isScored): array
    {
        if (!in_array($kind, self::PRODUCERS, true) || in_array($kind, ['generate', 'compose'], true)) {
            return [];
        }
        $fields = ['completed' => 'boolean'];
        if ($kind === 'squad_battle') {
            $fields += ['victory' => 'boolean','survivors' => 'number','rounds' => 'number','team_power' => 'number'];
        }
        if ($kind === 'card_duel') {
            $fields += ['duel_won' => 'boolean', 'duel_draw' => 'boolean', 'player_score' => 'number', 'opponent_score' => 'number', 'rounds' => 'number', 'player_points' => 'number', 'opponent_points' => 'number'];
        }
        if ($kind === 'assembly_composer') {
            $fields['assembly_result'] = 'text';
        }
        if ($kind === 'gesture') {
            $fields += ['spell_id' => 'text', 'attempts' => 'number'];
        }
        if ($kind === 'hill_climb') {
            $fields += ['distance' => 'number', 'coins' => 'number', 'ticks' => 'number'];
        }
        if ($kind === 'grid_puzzle') {
            $fields += ['won' => 'boolean', 'grid_score' => 'number', 'turns' => 'number'];
        }
        if ($kind === 'micro_rally') {
            $fields += ['time_ms' => 'number', 'best_lap_ms' => 'number', 'rank' => 'number', 'collisions' => 'number', 'laps' => 'number', 'won' => 'boolean'];
        }
        if ($kind === 'runner') {
            $fields += array_fill_keys(['team_power', 'troop_count', 'score', 'distance', 'hits', 'gates_passed', 'enemies_defeated'], 'number');
        }
        if ($kind === 'interaction_scene') {
            $fields += ['action_ids' => 'list', 'finished_actions' => 'number', 'state_values' => 'list', 'solved' => 'boolean', 'skipped' => 'boolean'];
        }
        if ($isScored) {
            $fields += ['correct' => 'boolean', 'attempts' => 'number', 'score' => 'number', 'answer' => match ($kind) {
                'text_input' => 'text',
                'multiple_choice' => 'number',
                default => 'list',
            }];
        }

        return $fields;
    }

    private static function bindings(array $data, string $path): iterable
    {
        foreach ($data as $key => $value) {
            if (is_array($value)) {
                yield from isset($value['$bind']) ? [["$path/$key", $value['$bind']]] : self::bindings($value, "$path/$key");
            }
        }
    }

    private static function binding(string $template, string $event, string $pointer, string $path, array $writers, int $step): void
    {
        $field = preg_replace('~/[0-9]+(?=/|$)~', '/*', $pointer);
        if ($event === 'reveal' || ($event === 'generate' && str_starts_with($field, '/presentation/'))) {
            if ($event === 'generate') {
                ++$step;
            }
            $field = preg_replace('~^/(?:presentation/)?(?:visible|covered)/~', '/', $field);
            $event = 'reveal';
        }
        $expected = self::FIELDS[$event][$field]
            ?? throw new DraftError('unsupported_binding', $path, hint: 'Dieses Feld ist nicht dynamisch. Festen Wert eintragen.');
        preg_match_all(self::REFERENCE, $template, $matches);
        if (!$matches[1] || str_contains(preg_replace(self::REFERENCE, '', $template), '${')) {
            throw self::syntax($path);
        }
        $isWhole = $template === $matches[0][0];
        foreach ($matches[1] as $reference) {
            $type = self::resolve($reference, $path, $writers, $step);
            if (($type['nullable'] ?? false) === true) {
                throw new DraftError('type_mismatch', $path, hint: "$reference kann null sein. Ausgabe ohne nullable verwenden.");
            }
            $matchesType = match ($expected) {
                '*' => true,
                'card', 'reward' => $type['type'] === 'content' && $type['kind'] === $expected,
                'layer' => $type['type'] === 'asset' && in_array($type['role'], RoundRules::LAYER_ROLES, true),
                'answer', 'background', 'illustration', 'voice' => $type['type'] === 'asset' && $type['role'] === $expected,
                default => in_array($type['type'], explode('|', $expected), true),
            };
            if ($isWhole && $expected === 'list' && $event !== 'compose') {
                $item = $type['items'] ?? [];
                $matchesType = $matchesType && self::validItem($event, $field, $item);
            }
            if ($isWhole ? !$matchesType : (!in_array($expected, ['*', 'text', 'text|number'], true) || !in_array($type['type'], self::PRINTABLE, true))) {
                throw new DraftError('type_mismatch', $path, hint: $isWhole
                    ? "$reference liefert {$type['type']}, das Feld erwartet $expected. Zahlen und Wahrheitswerte in Text einbetten."
                    : "$reference liefert {$type['type']}. In Text passen nur Text, Zahl und Wahrheitswert.");
            }
        }
    }

    private static function validItem(string $event, string $field, array $item): bool
    {
        if ($item['nullable'] ?? false) {
            return false;
        }
        if ($field === '/accepted_answers') {
            return in_array($item['type'], ['text', 'number'], true);
        }
        if ($event === 'logic_path') {
            return $field === '/board' ? $item['type'] === 'text' : in_array($item['type'], ['text', 'number'], true);
        }
        if ($event === 'light_sequence') {
            return $item['type'] === 'text';
        }
        if ($event === 'memory') {
            return $field === '/number_groups/values' ? $item['type'] === 'number' : self::validMemoryPairType($item);
        }
        if ($field === '/targets') {
            return self::validTargetType($item);
        }
        $required = match ($field) {
            '/options' => ['label'],
            '/pairs' => ['word', 'image'],
            '/categories' => ['id', 'label'],
            '/items' => ['id', 'label', 'category'],
        };
        $fields = $item['fields'] ?? [];
        if (array_diff($required, array_keys($fields))) {
            return false;
        }
        foreach ($fields as $key => $type) {
            if ($type['nullable'] ?? false) {
                return false;
            }
            if ($key === 'image' ? ($type['role'] ?? '') !== 'answer' : ($type['type'] !== 'text' || !in_array($key, $required, true))) {
                return false;
            }
        }
        return true;
    }

    private static function validTargetType(array $item): bool
    {
        $fields = $item['fields'] ?? [];
        $expected = ['label' => 'text', 'x' => 'number', 'y' => 'number', 'radius' => 'number'];
        if (count($fields) !== count($expected)) {
            return false;
        }
        foreach ($expected as $key => $type) {
            if (($fields[$key]['type'] ?? null) !== $type || ($fields[$key]['nullable'] ?? false)) {
                return false;
            }
        }
        return true;
    }

    private static function validMemoryPairType(array $item): bool
    {
        $fields = $item['fields'] ?? [];
        if ($item['type'] !== 'object' || (!isset($fields['first']) && !isset($fields['first_image']))) {
            return false;
        }
        foreach ($fields as $key => $type) {
            $valid = match ($key) {
                'first', 'second' => in_array($type['type'], ['text', 'number'], true),
                'first_image', 'second_image' => $type['type'] === 'asset' && $type['role'] === 'answer',
                default => false,
            };
            if (!$valid || ($type['nullable'] ?? false)) {
                return false;
            }
        }
        return true;
    }

    /** @return array Datentyp am Ende des Pfads */
    private static function resolve(string $reference, string $path, array $writers, int $step): array
    {
        $segments = explode('.', $reference);
        if (!preg_match(self::PATH, $reference) || array_intersect($segments, self::BLOCKED)) {
            throw self::syntax($path);
        }
        $name = $segments[0] . '.' . $segments[1];
        $writer = $writers[$name]
            ?? throw new DraftError('undefined_value', $path, hint: "$name in outputs eines früheren Schritts deklarieren.");
        if ($writer['step'] >= $step) {
            throw new DraftError('premature_read', $path, hint: "$name entsteht erst in Schritt {$writer['step']} (ab 0 gezählt). Ausgabe früher erzeugen oder erst danach lesen.");
        }
        $type = $writer['type'];
        $read = $name;
        foreach (array_slice($segments, 2) as $segment) {
            if (($type['nullable'] ?? false) === true) {
                throw new DraftError('type_mismatch', $path, hint: "$read kann null sein und hat dann keine Felder.");
            }
            $type = match ($type['type']) {
                'object' => $type['fields'][$segment]
                    ?? throw new DraftError('undefined_value', $path, hint: "$read hat kein Feld $segment. Vorhanden: " . implode(', ', array_keys($type['fields'])) . '.'),
                'list' => self::item($type, $segment, $read, $path),
                default => throw new DraftError('type_mismatch', $path, hint: "$read liefert {$type['type']} und hat keine Felder."),
            };
            $read .= ".$segment";
        }
        return $type;
    }

    private static function item(array $type, string $segment, string $read, string $path): array
    {
        if (!ctype_digit($segment)) {
            throw new DraftError('type_mismatch', $path, hint: "$read ist eine Liste. Einen Index ab 0 angeben.");
        }
        $count = $type['min_items'] ?? 0;
        if ((int) $segment >= $count) {
            throw new DraftError('index_out_of_bounds', $path, hint: "$read garantiert nur $count Einträge. Kleineren Index lesen oder min_items der Ausgabe erhöhen.");
        }
        return $type['items'];
    }

    private static function syntax(string $path): DraftError
    {
        return new DraftError('invalid_reference', $path, hint: 'Referenz als ${round.name} oder ${mission.name.feld.0} schreiben. Ausdrücke sind nicht erlaubt.');
    }
}
