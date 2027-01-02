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

    public static function config(string $kind, array $c, string $path, bool $resolved = false): void
    {
        if (isset($c['ui_skin']) && in_array($kind, ['number_line', 'text_input', 'measuring_tool'], true)) {
            if (!is_array($c['ui_skin'])) {
                throw new DraftError('invalid_value', "$path/ui_skin");
            }
            if ($kind === 'measuring_tool' && isset($c['ui_skin']['preset']) && !in_array($c['instrument'] ?? '', ['ruler', 'timeline'], true)) {
                throw new DraftError('invalid_value', "$path/ui_skin", hint: 'Die Holzskalen-Vorlage ist für Lineal und Zeitstrahl vorgesehen; andere Instrumente verwenden eine passende frame_asset_id.');
            }
            $keys = array_column($c['ui_skin']['keycaps'] ?? [], 'key');
            if (count($keys) !== count(array_unique($keys))) {
                throw new DraftError('duplicate', "$path/ui_skin/keycaps", hint: 'Eine bestimmte Taste nur einmal zuordnen; mehrere freie Varianten ohne key sind erlaubt.');
            }
        }
        if ($kind === 'measuring_tool') {
            $vessel = in_array($c['instrument'] ?? '', ['fill','thermometer'], true);
            $clock = ($c['instrument'] ?? '') === 'clock';
            $frame = isset($c['ui_skin']['frame_asset_id']);
            $window = $c['instrument_window'] ?? null;
            if (($vessel && $frame && $window === null) || ($window !== null && ((!$vessel && !$clock) || !$frame))) {
                throw new DraftError('invalid_value', "$path/instrument_window", hint: 'Messgefäss-Rahmen benötigen eine registrierte innere Messöffnung.');
            }
            if ($window !== null) {
                if (!is_array($window) || array_diff(array_keys($window), ['x','y','w','h','aspect']) !== []) {
                    throw new DraftError('invalid_value', "$path/instrument_window");
                }
                foreach (['x','y','w','h'] as $name) {
                    $v = $window[$name] ?? null;
                    if ((!is_int($v) && !is_float($v)) || !is_finite((float)$v) || $v < (in_array($name, ['w','h'], true) ? .15 : 0) || $v > 1) {
                        throw new DraftError('invalid_value', "$path/instrument_window/$name");
                    }
                }
                $aspect = $window['aspect'] ?? ($clock ? 1 : .5);
                if ((!is_int($aspect) && !is_float($aspect)) || !is_finite((float)$aspect) || $aspect < .2 || $aspect > 1.5 || $window['x'] + $window['w'] > 1 || $window['y'] + $window['h'] > 1) {
                    throw new DraftError('invalid_value', "$path/instrument_window");
                }
                if ($clock && abs($window['w'] * $aspect / $window['h'] - 1) > .02) {
                    throw new DraftError('invalid_value', "$path/instrument_window", hint: 'Die registrierte Uhrfläche muss kreisförmig sein.');
                }
            }
        }
        if (isset($c['correct_index']) && !is_array($c['correct_index']) && !isset($c['options']['$bind']) && $c['correct_index'] >= count($c['options'])) {
            throw new DraftError('out_of_bounds', "$path/correct_index");
        }
        if ($kind === 'multiple_choice' && ($c['presentation'] ?? null) === 'scene' && !self::dynamic($c['options'])) {
            foreach ($c['options'] as $i => $entry) {
                if (!is_string($entry['image'] ?? null) || trim($entry['image']) === '') {
                    throw new DraftError('missing_value', "$path/options/$i/image");
                }
            }
        }
        if ($kind === 'multiple_choice' && isset($c['correct_indices'])) {
            $indices = $c['correct_indices'];
            if (isset($c['correct_index']) || !array_is_list($indices) || count($indices) < 2 || count($indices) > 12 || count(array_unique($indices)) !== count($indices)) {
                throw new DraftError('invalid_value', "$path/correct_indices", hint: 'Mindestens zwei verschiedene richtige Antwortindizes; correct_index weglassen.');
            }
            if (!isset($c['options']['$bind'])) {
                $count = count($c['options']);
                if ($count > 12 || count($indices) > $count) {
                    throw new DraftError('invalid_count', "$path/options", hint: 'Mehrfachauswahl nutzt bis zu zwölf Antworten.');
                }
                foreach ($indices as $i => $index) {
                    if (!is_int($index) || $index < 0 || $index >= $count) {
                        throw new DraftError('out_of_bounds', "$path/correct_indices/$i");
                    }
                    $matches = array_keys($c['options'], $c['options'][$index]);
                    if (count($matches) > 1) {
                        throw new DraftError('ambiguous_answer', "$path/options/$index", hint: 'Gleiche Antwort nicht mehrfach anbieten.');
                    }
                }
            }
        }
        if (isset($c['find_count']) && !is_array($c['find_count']) && !isset($c['targets']['$bind']) && $c['find_count'] > count($c['targets'])) {
            throw new DraftError('out_of_bounds', "$path/find_count");
        }
        if ($kind === 'memory') {
            if (isset($c['number_groups'])) {
                NumberMemoryRules::check($c, $path);
            } elseif (!isset($c['pairs']['$bind'])) {
                self::memoryPairs($c['pairs'], "$path/pairs");
            }
        }
        if ($kind === 'logic_path' && !DataValues::isDynamic($c)) {
            LogicAttentionRules::logic($c, $path);
        }
        if ($kind === 'attention' && !DataValues::isDynamic($c)) {
            LogicAttentionRules::attention($c, $path);
        }
        if ($kind === 'card_duel') {
            CardDuelRules::check($c, $path);
        }
        if ($kind === 'hill_climb') {
            HillRules::check($c, $path);
        }
        if ($kind === 'grid_puzzle') {
            GridPuzzleRules::check($c, $path);
        }
        if ($kind === 'micro_rally') {
            RallyRules::check($c, $path);
        }
        if ($kind === 'runner') {
            RunnerRules::check($c, $path);
        }
        if ($kind === 'dress_up') {
            DressUpRules::check($c, $path);
        }
        if ($kind === 'interaction_scene') {
            InteractionRules::config($c, $path);
        }
        if (in_array($kind, AssemblyRules::TYPES, true)) {
            AssemblyRules::check($kind, $c, $path, $resolved);
        }
        if (in_array($kind, MathWorkbenchRules::TYPES, true)) {
            MathWorkbenchRules::check($kind, $c, $path);
        }
        if ($kind === 'creative') {
            CreativeRules::creative($c, $path);
        }
        if ($kind === 'trace_path' && (isset($c['story']) || !self::dynamic($c['strokes']))) {
            CreativeRules::trace($c, $path);
        }
        if ($kind === 'dialog') {
            SceneViewportRules::dialog($c, $path);
        }
        if ($kind === 'image_search') {
            SearchSceneRules::check($c, $path);
        }
        if ($kind === 'image_search' && !isset($c['targets']['$bind'])) {
            $required = array_filter($c['targets'], static fn (array $target): bool => ($target['required'] ?? true) !== false);
            if ((($c['mode'] ?? 'search') !== 'explore' && count($required) < 1) || (is_int($c['find_count'] ?? null) && $c['find_count'] > count($required))) {
                throw new DraftError('invalid_count', "$path/targets", hint: 'Genügend Pflichtziele für den Suchauftrag angeben.');
            }
            if (($c['mode'] ?? '') === 'explore' && str_contains($path, '/variants/')) {
                throw new DraftError('invalid_value', "$path/mode", hint: 'Freies Erkunden direkt als Missionsschritt anlegen.');
            }
            foreach ($c['targets'] as $i => $target) {
                if (isset($target['motion']) && !isset($target['layer'])) {
                    throw new DraftError('missing_value', "$path/targets/$i/layer", hint: 'Ein bewegliches Motiv als separate Sprite-Ebene aufnehmen.');
                }
                if (($target['shape'] ?? '') === 'rectangle' && (!isset($target['width'], $target['height']))) {
                    throw new DraftError('missing_value', "$path/targets/$i/width", hint: 'Rechteckbreite und -höhe angeben.');
                }
                if (($target['shape'] ?? '') === 'polygon' && !isset($target['polygon'])) {
                    throw new DraftError('missing_value', "$path/targets/$i/polygon");
                }
            }
        }
        if ($kind === 'squad_battle') {
            SquadRules::config($c, $path);
        }
        if ($kind === 'strategy_simulation') {
            if ($c['sandbox'] ?? false) {
                throw new DraftError('invalid_value', "$path/sandbox", hint: 'Sandbox ist ein direktes Einzelspiel ohne Missionsabschluss.');
            }
            StrategyRules::check($c, $path);
        }
        if ($kind === 'lane_tower') {
            LaneTowerRules::check($c, $path);
        }
        if ($kind === 'storybook') {
            self::unique($c['pages'], 'id', "$path/pages");
            CinematicStageRules::check($c, $path);
        }
        PresentationRules::config($kind, $c, $path);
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
            if ($kind === 'sorting') {
                foreach ($c['categories'] as $i => $entry) {
                    if (isset($entry['container_front']) && !isset($entry['container_image'])) {
                        throw new DraftError('missing_value', "$path/categories/$i/container_image");
                    }
                }
            }
            if ($kind === 'sorting' && ($c['presentation'] ?? null) === 'scene') {
                foreach (['categories', 'items'] as $group) {
                    foreach ($c[$group] as $i => $entry) {
                        if (!isset($entry['image']) || !is_string($entry['image']) || trim($entry['image']) === '') {
                            throw new DraftError('missing_value', "$path/$group/$i/image");
                        }
                    }
                }
            }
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
        $isContinue = $c['mode'] === 'continue';
        $legacy = $isRepeat || $isContinue;
        if ($c['mode'] === 'free_play' && str_contains($path, '/variants/')) {
            throw new DraftError('invalid_value', "$path/mode", hint: 'Freies Spiel direkt als Missionsschritt anlegen.');
        }
        if (!$isContinue && isset($c['hidden'])) {
            throw new DraftError('invalid_value', "$path/hidden", hint: 'hidden gilt nur für mode "continue". Feld entfernen.');
        }
        if (!$isRepeat && isset($c['start_length'])) {
            throw new DraftError('invalid_value', "$path/start_length", hint: 'start_length gilt nur für mode "repeat". Feld entfernen.');
        }
        if ($isContinue && !isset($c['hidden'])) {
            throw new DraftError('missing_value', "$path/hidden", hint: 'mode "continue" braucht hidden mit 1 bis 3.');
        }
        $keys = [];
        foreach ($c['signals'] as $i => $signal) {
            $polygon = $signal['hit_polygon'] ?? null;
            if (($signal['hit_shape'] ?? '') === 'polygon') {
                if ($polygon === null) {
                    throw new DraftError('missing_value', "$path/signals/$i/hit_polygon");
                }
                $area = 0;
                foreach ($polygon as $j => [$x, $y]) {
                    [$nextX, $nextY] = $polygon[($j + 1) % count($polygon)];
                    $area += $x * $nextY - $y * $nextX;
                }
                if (abs($area) <= 1) {
                    throw new DraftError('invalid_value', "$path/signals/$i/hit_polygon", hint: 'Ein Polygon mit nichtleerer Fläche angeben.');
                }
            } elseif ($polygon !== null) {
                throw new DraftError('invalid_value', "$path/signals/$i/hit_polygon", hint: 'Nur mit hit_shape polygon verwenden.');
            }
            if (isset($signal['height']) && (!isset($c['instrument_background'], $signal['x'], $signal['y'], $signal['size'])
                || ($signal['hit_shape'] ?? '') !== 'rectangle'
                || $signal['x'] - $signal['size'] / 2 < 0 || $signal['x'] + $signal['size'] / 2 > 100
                || $signal['y'] - $signal['height'] / 2 < 0 || $signal['y'] + $signal['height'] / 2 > 100)) {
                throw new DraftError('invalid_value', "$path/signals/$i/height", hint: 'Rechteckige Instrumententaste vollständig innerhalb des Bildes platzieren.');
            }
            if (isset($signal['key'])) {
                $key = mb_strtolower($signal['key']);
                if (isset($keys[$key])) {
                    throw new DraftError('duplicate', "$path/signals/$i/key");
                }
                $keys[$key] = true;
            }
            if (isset($signal['x']) !== isset($signal['y']) || (isset($c['instrument_background']) && !isset($signal['x'], $signal['y']))) {
                throw new DraftError('missing_value', "$path/signals/$i/x", hint: 'Instrument mit vollständigen Padpositionen definieren.');
            }
        }
        if (($c['mode'] === 'count_taps' && count($c['signals']) !== 1) || ($c['mode'] !== 'count_taps' && count($c['signals']) < 2)) {
            throw new DraftError('invalid_count', "$path/signals");
        }
        if ($legacy && count($c['signals']) > 5) {
            throw new DraftError('invalid_count', "$path/signals", hint: 'Alte Lichterfolgen nutzen höchstens fünf Signale.');
        }
        if (isset($c['music_studio'])) {
            $studio = $c['music_studio'];
            if ($c['mode'] !== 'free_play' || count($ids) !== 13 || !isset($c['instrument_background']) || $c['sequence'] !== []) {
                throw new DraftError('invalid_value', "$path/music_studio");
            }
            foreach ($c['signals'] as $i => $signal) {
                if (($signal['hit_shape'] ?? '') !== 'rectangle' || !isset($signal['height'], $signal['key'])) {
                    throw new DraftError('invalid_value', "$path/signals/$i");
                }
            }
            foreach ($studio['black_keys'] as $i => $id) {
                if (!isset($ids[$id])) {
                    throw new DraftError('missing_reference', "$path/music_studio/black_keys/$i");
                }
            }
            $white = array_values(array_filter($c['signals'], static fn (array $s): bool => !in_array($s['id'], $studio['black_keys'], true)));
            $black = array_values(array_filter($c['signals'], static fn (array $s): bool => in_array($s['id'], $studio['black_keys'], true)));
            $byX = static fn (array $a, array $b): int => $a['x'] <=> $b['x'];
            usort($white, $byX);
            usort($black, $byX);
            $overlap = static fn (array $a, array $b): float => min($a['x'] + $a['size'] / 2, $b['x'] + $b['size'] / 2) - max($a['x'] - $a['size'] / 2, $b['x'] - $b['size'] / 2);
            foreach ([$white, $black] as $keysAtLevel) {
                for ($i = 1; $i < count($keysAtLevel); ++$i) {
                    if ($overlap($keysAtLevel[$i - 1], $keysAtLevel[$i]) > .05) {
                        throw new DraftError('invalid_value', "$path/music_studio/black_keys");
                    }
                }
            }
            $gaps = [];
            foreach ($black as $b) {
                $covered = [];
                foreach ($white as $i => $w) {
                    if ($overlap($w, $b) <= .05) {
                        continue;
                    }
                    if ($b['height'] >= $w['height'] || $b['y'] + $b['height'] / 2 >= $w['y'] + $w['height'] / 2 || $b['y'] + $b['height'] / 2 <= $w['y'] - $w['height'] / 2) {
                        throw new DraftError('invalid_value', "$path/music_studio/black_keys");
                    }
                    $covered[] = $i;
                }
                if (count($covered) !== 2 || $covered[1] !== $covered[0] + 1) {
                    throw new DraftError('invalid_value', "$path/music_studio/black_keys");
                }
                $gaps[] = $covered[0];
            }
            if ($gaps !== [0, 1, 3, 4, 5]) {
                throw new DraftError('invalid_value', "$path/music_studio/black_keys");
            }
            if (isset($studio['art_controls'])) {
                StudioArtRules::validate($studio['art_controls'], $c['signals'], "$path/music_studio/art_controls");
            }
            self::unique($studio['banks'], 'id', "$path/music_studio/banks");
            self::unique($studio['beats'], 'id', "$path/music_studio/beats");
            foreach ($studio['banks'] as $i => $bank) {
                $samples = self::unique($bank['samples'], 'signal_id', "$path/music_studio/banks/$i/samples");
                if (array_diff_key($ids, $samples) || array_diff_key($samples, $ids)) {
                    throw new DraftError('missing_reference', "$path/music_studio/banks/$i/samples");
                }
            }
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
        if (($legacy && ($length < 3 || $length > 10)) || (!$legacy && $c['mode'] !== 'free_play' && $length < 1)) {
            throw new DraftError('invalid_count', "$path/sequence");
        }
        if (isset($c['timing_ms'])) {
            if (count($c['timing_ms']) !== $length) {
                throw new DraftError('invalid_count', "$path/timing_ms");
            }
            $previous = -1;
            foreach ($c['timing_ms'] as $i => $time) {
                if ($time <= $previous) {
                    throw new DraftError('invalid_value', "$path/timing_ms/$i", hint: 'Zeitpunkte streng aufsteigend angeben.');
                }
                $previous = $time;
            }
        }
        if ($isRepeat && ($c['start_length'] ?? 1) > $length) {
            throw new DraftError('out_of_bounds', "$path/start_length", hint: "Die Folge hat nur $length Lichter.");
        }
        if ($isContinue && $length - $c['hidden'] < 3) {
            throw new DraftError('out_of_bounds', "$path/hidden", hint: 'Vor den leeren Plätzen mindestens drei sichtbare lassen.');
        }
    }

    private static function memoryPairs(array $pairs, string $path): void
    {
        $owners = [];
        foreach ($pairs as $index => $pair) {
            foreach (['first', 'first_image', 'second', 'second_image', 'first_sound_asset_id', 'second_sound_asset_id'] as $field) {
                $value = $pair[$field] ?? null;
                if ($value === null || is_array($value)) {
                    continue;
                }
                $pointer = "$path/$index/$field";
                if (str_ends_with($field, '_image')) {
                    $key = 'image:' . $value;
                } elseif (str_ends_with($field, '_sound_asset_id')) {
                    $key = 'sound:' . $value;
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
