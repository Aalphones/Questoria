<?php

declare(strict_types=1);

namespace App\Authoring;

/**
 * Vollprüfung für Welten mit `spoken_everything`: Jeder Text, den das Spiel
 * sichtbar oder hörbar zeigt, braucht eine eigene Aufnahme. Fehlt eine, meldet
 * die Prüfung `missing_voice` am Pfad des Feldes.
 */
final class SpokenEverything
{
    /** Eventtypen, deren Konfiguration `question` und die beiden Rückmeldungen trägt. */
    private const QUESTION_TYPES = [
        'multiple_choice', 'text_input', 'image_search', 'word_match', 'memory', 'light_sequence',
        'sorting', 'number_line', 'puzzle', 'assembly_composer', 'arrangement', 'logic_path',
        'attention', 'quantity_board', 'cell_grid', 'measuring_tool', 'creative', 'trace_path', 'dress_up',
    ];

    public static function check(array $objects): void
    {
        foreach ($objects as $kind => $rows) {
            if ($kind === 'mission' || !is_array($rows)) {
                continue;
            }
            foreach ($rows as $id => $row) {
                if (!is_array($row)) {
                    continue;
                }
                if (isset($row['config']) && is_array($row['config']) && !isset($row['variants'])) {
                    self::config($kind, $row['config'], "/$kind/$id/config");
                    continue;
                }
                if (!isset($row['variants']) || !is_array($row['variants'])) {
                    continue;
                }
                foreach ($row['variants'] as $level => $variant) {
                    self::variant($kind, $variant, "/$kind/$id/variants/$level");
                }
            }
        }
        foreach ($objects['mission'] ?? [] as $id => $mission) {
            foreach ($mission['events'] ?? [] as $index => $event) {
                $config = $event['config'] ?? [];
                if (isset($config['ref'])) {
                    continue;
                }
                self::config($event['type'] ?? '', $config, "/mission/$id/events/$index/config");
            }
        }
    }

    /** Legacy gestures previously could not carry a recording. Expose the gap
     * to the creator without preventing unrelated edits to existing releases. */
    public static function instructionWarnings(array $objects): array
    {
        $warnings = [];
        foreach ($objects['mission'] ?? [] as $id => $mission) {
            foreach ($mission['events'] ?? [] as $index => $event) {
                $config = $event['config'] ?? [];
                if (($event['type'] ?? '') === 'gesture' && self::hasText($config['label'] ?? null)
                    && !self::hasText($config['question_audio_path'] ?? null)) {
                    $warnings[] = ['code' => 'missing_instruction_voice', 'path' => "/mission/$id/events/$index/config/question_audio_path", 'message' => 'Gestenanweisung mit einer passenden Sprachaufnahme ergänzen (Altbestand bleibt spielbar).'];
                }
            }
        }
        return $warnings;
    }

    private static function variant(string $kind, array $variant, string $path): void
    {
        if (isset($variant['pool']) && is_array($variant['pool'])) {
            foreach ($variant['pool'] as $index => $item) {
                if (is_array($item)) {
                    self::config($kind, $item, "$path/pool/$index");
                }
            }
            return;
        }
        if (isset($variant['generated']['template']) && is_array($variant['generated']['template'])) {
            self::config($kind, $variant['generated']['template'], "$path/generated/template");
            return;
        }
        self::config($kind, $variant, $path);
    }

    private static function config(string $kind, array $config, string $path): void
    {
        if ($kind === 'grid_puzzle') {
            if (self::hasText($config['question'] ?? null)) {
                self::requireVoice($config['question_audio_path'] ?? null, "$path/question_audio_path");
            }
            $assessment = $config['assessment'] ?? null;
            if (is_array($assessment) && self::hasText($assessment['question'] ?? null)) {
                self::requireVoice($assessment['question_audio_path'] ?? null, "$path/assessment/question_audio_path");
            }
            foreach ($config['palette'] ?? [] as $index => $item) {
                if (is_array($item) && !isset($item['sprite']) && self::hasText($item['label'] ?? null)) {
                    self::requireVoice($item['audio_path'] ?? null, "$path/palette/$index/audio_path");
                }
            }
            return;
        }
        if ($kind === 'dialog') {
            $lines = $config['lines'] ?? null;
            if (is_array($lines)) {
                foreach ($lines as $index => $line) {
                    if (is_array($line) && self::hasText($line['text'] ?? null)) {
                        self::requireVoice($line['audio_path'] ?? null, "$path/lines/$index/audio_path");
                    }
                }
            }
            return;
        }
        if ($kind === 'platformer') {
            foreach ($config['gates'] ?? [] as $index => $gate) {
                if (is_array($gate) && self::hasText($gate['question'] ?? null)) {
                    self::requireVoice($gate['question_audio_path'] ?? null, "$path/gates/$index/question_audio_path");
                }
            }
            foreach ($config['lines'] ?? [] as $index => $line) {
                if (is_array($line) && self::hasText($line['text'] ?? null)) {
                    self::requireVoice($line['audio_path'] ?? null, "$path/lines/$index/audio_path");
                }
            }
            return;
        }
        if ($kind === 'pokemon_catch') {
            if (self::hasText($config['intro'] ?? null)) {
                self::requireVoice($config['intro_audio_path'] ?? null, "$path/intro_audio_path");
            }
            return;
        }
        if (!in_array($kind, self::QUESTION_TYPES, true) || !array_key_exists('question', $config)) {
            return;
        }
        if ($kind === 'quantity_board' && isset($config['quantity_flash'])) {
            foreach (['remember', 'recall'] as $phase) {
                if (self::hasText($config['quantity_flash'][$phase.'_question'] ?? null)) {
                    self::requireVoice($config['quantity_flash'][$phase.'_audio_path'] ?? null, "$path/quantity_flash/{$phase}_audio_path");
                }
            }
        }
        if (self::hasText($config['question'] ?? null)) {
            self::requireVoice($config['question_audio_path'] ?? null, "$path/question_audio_path");
        }
        self::requireVoice($config['feedback_correct_audio_path'] ?? null, "$path/feedback_correct_audio_path");
        self::requireVoice($config['feedback_wrong_audio_path'] ?? null, "$path/feedback_wrong_audio_path");
        self::labels($kind, $config, $path);
        if ($kind === 'arrangement' && ($config['mode'] ?? '') === 'semantic_path') {
            $chain = $config['chain'] ?? [];
            foreach ($chain['nodes'] ?? [] as $index => $node) {
                if (is_array($node) && self::hasText($node['label'] ?? null)) {
                    self::requireVoice($node['audio_path'] ?? null, "$path/chain/nodes/$index/audio_path");
                }
            }
            foreach ($chain['rule']['approved'] ?? [] as $index => $approved) {
                if (is_array($approved) && self::hasText($approved['label'] ?? null)) {
                    self::requireVoice($approved['audio_path'] ?? null, "$path/chain/rule/approved/$index/audio_path");
                }
            }
        }
    }

    private static function labels(string $kind, array $config, string $path): void
    {
        $lists = match ($kind) {
            'multiple_choice' => ['options' => 'label'],
            'word_match' => ['pairs' => 'word'],
            'sorting' => ['categories' => 'label', 'items' => 'label'],
            'image_search' => ['targets' => 'label'],
            default => [],
        };
        foreach ($lists as $list => $textField) {
            $entries = $config[$list] ?? null;
            if (!is_array($entries) || isset($entries['$bind'])) {
                continue;
            }
            foreach ($entries as $index => $entry) {
                if (!is_array($entry) || !self::hasText($entry[$textField] ?? null)) {
                    continue;
                }
                self::requireVoice($entry['audio_path'] ?? null, "$path/$list/$index/audio_path");
            }
        }
    }

    /** Ein Text liegt vor, auch wenn er erst aus einem Pool eingesetzt wird. */
    private static function hasText(mixed $value): bool
    {
        return is_array($value) || (is_string($value) && trim($value) !== '');
    }

    private static function requireVoice(mixed $value, string $path): void
    {
        $present = (is_string($value) && trim($value) !== '')
            || (is_array($value) && (isset($value['$bind']) || isset($value['$asset'])));
        if (!$present) {
            throw new DraftError('missing_voice', $path, hint: 'In einer spoken_everything-Welt braucht jeder Text eine Aufnahme der Rolle voice.');
        }
    }
}
