<?php

declare(strict_types=1);

namespace App\Authoring;

final class RoundRules
{
    /** Jedes Ergebnis bleibt bis zum Abschluss im Spielstand, der 256 KiB fasst. */
    public const MAX_RESULTS = 2000;
    /** Medienrollen, aus denen ein Bildstapel (`layered_image`) bestehen darf. */
    public const LAYER_ROLES = ['sprite', 'illustration', 'prop', 'answer', 'background'];
    /** Eventtypen, die eine Aufgabe sein können. Ob ein Schritt wirklich bewertet wird, sagt `isScored`. */
    public const SCORABLE = ['multiple_choice', 'text_input', 'sorting', 'word_match', 'memory', 'light_sequence', 'number_line', 'image_search', 'interaction_scene', 'logic_path', 'attention', ...MathWorkbenchRules::TYPES, 'grid_puzzle', 'creative', 'trace_path', ClimbRules::TYPE, 'puzzle', 'arrangement'];

    /** Ein Kletterlevel ist nur mit Fragentoren eine Aufgabe. */
    public static function isScored(array $event, array $objects): bool
    {
        if ($event['type'] === 'arrangement' && isset($event['config']['phoneme_blend'])) {
            return $event['config']['phoneme_blend']['phase'] === 'independent';
        }
        if ($event['type'] === 'memory' && isset($event['config']['number_groups'])) {
            return false;
        }
        if ($event['type'] === 'grid_puzzle') {
            return isset($event['config']['assessment']);
        }
        if (in_array($event['type'], MathWorkbenchRules::TYPES, true) && ($event['config']['free_play'] ?? false)) {
            return false;
        }
        if ($event['type'] === 'creative') {
            return CreativeRules::isScored($event['config']);
        }
        if ($event['type'] === 'trace_path') {
            // A referenced trace event is exclusively an unscored handwriting story pool.
            return !isset($event['config']['ref']) && ($event['config']['mode'] ?? null) !== 'free' && !isset($event['config']['story']);
        }
        $mode = $event['config']['mode'] ?? '';
        if (($event['type'] === 'image_search' && $mode === 'explore') || ($event['type'] === 'light_sequence' && $mode === 'free_play')) {
            return false;
        }
        if ($event['type'] === 'interaction_scene') {
            return ($event['config']['scored'] ?? false) === true;
        }
        return in_array($event['type'], self::SCORABLE, true)
            && ($event['type'] !== 'attention' || !($event['config']['free'] ?? false))
            && ($event['type'] !== ClimbRules::TYPE || ClimbRules::hasGates($event, $objects));
    }

    public static function check(array $mission, string $path, array $objects): void
    {
        $events = $mission['events'];
        $section = $mission['rounds'] ?? null;
        $first = $section['start'] ?? 0;
        $last = $section['end'] ?? -1;
        if ($section && ($first > $last || $last >= count($events))) {
            throw new DraftError('invalid_rounds', "$path/rounds", hint: 'Start und Ende in Spielreihenfolge ab 0 angeben.');
        }
        if ($section && $section['count'] !== 'free' && $section['count'] > intdiv(self::MAX_RESULTS, $last - $first + 1)) {
            throw new DraftError('invalid_rounds', "$path/rounds/count", hint: 'Runden mal Schritte höchstens ' . self::MAX_RESULTS . '.');
        }
        $interactive = false;
        foreach ($events as $index => $event) {
            $inside = $index >= $first && $index <= $last;
            $base = "$path/events/$index";
            // Cinematic dialog, storybook and reward also use presentation, but as a style enum.
            $view = match ($event['type']) {
                'reveal' => $event['config'],
                'generate' => $event['config']['presentation'] ?? null,
                default => null,
            };
            if ($inside) {
                if (($event['outputs'][0]['scope'] ?? '') === 'mission') {
                    throw new DraftError('duplicate_output', "$base/outputs/0/scope", hint: 'In Runden nur round schreiben.');
                }
                if ($view || !in_array($event['type'], ['generate', 'compose'], true)) {
                    $interactive = true;
                }
            }
            if (!$view) {
                continue;
            }
            $base .= $event['type'] === 'reveal' ? '/config' : '/config/presentation';
            $success = $view['trigger'] === 'successful_interaction';
            $step = $view['step'] ?? -1;
            if (($view['trigger'] === 'delay') !== isset($view['delay_ms'])) {
                throw new DraftError('invalid_delay', "$base/delay_ms", hint: 'Nur für delay die Wartezeit in Millisekunden setzen.');
            }
            if ($success !== isset($view['step']) || ($success && ($step >= $index
                || ($step >= $first && $step <= $last) !== $inside
                || !isset($events[$step]) || !self::isScored($events[$step], $objects)))) {
                throw new DraftError('invalid_step', "$base/step", hint: 'Nur bei successful_interaction einen früheren bewerteten Schritt derselben Runde nennen.');
            }
            foreach (['covered', 'visible'] as $side) {
                $face = $view[$side] ?? null;
                if (!$face) {
                    continue;
                }
                if (($face['layout'] ?? '') === 'single' && count($face['items'] ?? []) !== 1) {
                    throw new DraftError('invalid_count', "$base/$side/items", hint: 'Für single genau ein Feld setzen.');
                }
                self::role($face['background'] ?? [], 'background', "$base/$side/background");
                self::role($face['sound'] ?? [], 'voice', "$base/$side/sound");
                foreach ($face['layers'] ?? [] as $i => $layer) {
                    self::role($layer['image'], self::LAYER_ROLES, "$base/$side/layers/$i/image");
                }
                foreach ($face['items'] ?? [] as $i => $item) {
                    self::role($item['image'] ?? [], 'answer', "$base/$side/items/$i/image");
                    if (isset($face['sound']) && ($item['hidden'] ?? false)) {
                        throw new DraftError('hidden_audio', "$base/$side/sound", hint: 'Bei verdeckten Feldern keine Aufnahme abspielen.');
                    }
                }
            }
        }
        if ($section && !$interactive) {
            throw new DraftError('invalid_rounds', "$path/rounds", hint: 'Mindestens eine sichtbare Aufgabe oder Präsentation einfügen.');
        }
    }

    /** @param string|list<string> $roles */
    private static function role(array $asset, string|array $roles, string $path): void
    {
        $roles = (array) $roles;
        if (isset($asset['$asset']) && !in_array($asset['$asset']['role'], $roles, true)) {
            throw new DraftError('invalid_asset', $path, hint: 'Medium mit Rolle ' . implode(', ', $roles) . ' verwenden.');
        }
    }
}
