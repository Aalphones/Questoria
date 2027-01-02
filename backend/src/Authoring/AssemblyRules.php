<?php

declare(strict_types=1);

namespace App\Authoring;

/** Semantic authoring checks for the shared puzzle, arrangement and assembly board. */
final class AssemblyRules
{
    public const TYPES = ['puzzle', 'assembly_composer', 'arrangement'];

    public static function check(string $type, array $config, string $path, bool $resolved = false): void
    {
        $mode = $config['mode'];
        if (($config['shuffle_parts'] ?? false) && ($type !== 'arrangement' || $mode !== 'sequence')) {
            throw new DraftError('invalid_value', "$path/shuffle_parts");
        }
        if (isset($config['sequence_art'])) {
            $parts = $config['parts'] ?? [];
            $slots = $config['slots'] ?? [];
            if ($type !== 'arrangement' || $mode !== 'sequence'
                || isset($config['background']) || isset($config['illustration']) || count($parts) < 1 || count($parts) > 6
                || count($slots) < 2 || count($slots) > 4
                || array_filter($parts, static fn (array $part): bool => isset($part['image']) || isset($part['sprite']))
                || array_filter($slots, static fn (array $slot): bool => isset($slot['polygon']) || isset($slot['parent']) || abs($slot['y'] - .5) >= .2)) {
                throw new DraftError('invalid_value', "$path/sequence_art", hint: 'Illustrierte Lesefolge: zwei bis vier horizontale Plätze, bis zu sechs Textteile, Rahmen und Plättchen statt zweitem Hintergrund.');
            }
        }
        if ($mode === 'semantic_path') {
            if ($type !== 'arrangement') {
                throw new DraftError('invalid_value', "$path/mode");
            }
            SemanticPathRules::check($config, $path);
            return;
        }
        if (isset($config['chain']) || isset($config['phoneme_blend'])) {
            throw new DraftError('invalid_value', "$path/chain");
        }
        if ($type === 'assembly_composer') {
            if ((isset($config['store_slot']) || isset($config['restore_slot']))
                && !isset($config['definition_id'], $config['definition_revision'])) {
                throw new DraftError('missing_value', "$path/definition_id", hint: 'Gespeicherte Projekte brauchen eine feste Definition samt Revision.');
            }
            if (($config['allow_incomplete'] ?? false) && !isset($config['store_slot'])) {
                throw new DraftError('missing_value', "$path/store_slot", hint: 'Nur ein Projektplatz kann unvollständige Entwürfe sichern.');
            }
            foreach (['store_slot', 'restore_slot'] as $field) {
                if (isset($config[$field]) && in_array($config[$field], ['__proto__', 'constructor', 'prototype'], true)) {
                    throw new DraftError('invalid_value', "$path/$field");
                }
            }
        }

        if (str_contains($path, '/variants/') && $type === 'assembly_composer'
            && (isset($config['store_slot']) || isset($config['restore_slot']) || isset($config['restore']))) {
            throw new DraftError('invalid_value', "$path/store_slot", hint: 'Projektwerkstätten bleiben inline mit fester Definition.');
        }
        if (isset($config['target_counts']) && ($type !== 'assembly_composer'
            || ($mode !== 'configuration' && ($mode !== 'free_design' || !isset($config['composition'])))
            || isset($config['recipe']) || isset($config['restore']) || isset($config['store_slot']) || isset($config['restore_slot'])
            || !empty($config['initial']) || !empty($config['metrics']) || !empty($config['exclusions'])
            || !empty($config['solutions']) || !empty($config['allow_incomplete']))) {
            throw new DraftError('invalid_value', "$path/target_counts", hint: 'Exakte Bestellung ohne Projektablage, zusätzliche Kennzahlen oder Rezeptumbauregeln.');
        }

        if (isset($config['restore']) && is_string($config['restore'])) {
            $saved = json_decode($config['restore'], true);
            if (!is_array($saved) || ($saved['schema_version'] ?? null) !== 1
                || ($saved['definition_id'] ?? null) !== ($config['definition_id'] ?? '')
                || ($saved['definition_revision'] ?? null) !== ($config['definition_revision'] ?? 1)
                || !is_array($saved['instances'] ?? null) || count($saved['instances']) > 96) {
                throw new DraftError('invalid_value', "$path/restore", hint: 'Zusammensetzung und Definitionsrevision müssen zur Werkstatt passen.');
            }
        }

        if (isset($config['recipe']) && ($type !== 'assembly_composer' || $mode !== 'configuration'
            || isset($config['store_slot']) || isset($config['restore_slot']) || isset($config['restore'])
            || isset($config['composition']) || ($config['allow_incomplete'] ?? false))) {
            throw new DraftError('invalid_value', "$path/recipe", hint: 'Rezeptmontage ist eine einzelne Konfiguration ohne Projektablage.');
        }
        if (!isset($config['recipe']) && (isset($config['recipe_alternative']) || isset($config['recipe_output_slots']) || isset($config['recipe_witness']))) {
            throw new DraftError('invalid_value', "$path/recipe");
        }

        if (($config['labelled_pieces'] ?? false) && ($type !== 'puzzle' || $mode !== 'contour'
            || !isset($config['illustration']) || !empty($config['initial']) || !empty($config['metrics'])
            || !empty($config['exclusions']) || ($config['assistance'] ?? 'full') !== 'outline'
            || ($config['change_assistance'] ?? true))) {
            throw new DraftError('invalid_value', "$path/labelled_pieces", hint: 'Beschriftete Bildstreifen brauchen ein Konturenpuzzle mit sichtbaren Zielplätzen.');
        }

        if (isset($config['image_sets'])) {
            $pictures = array_column($config['image_sets'], 'illustration');
            if ($type !== 'puzzle' || $mode !== 'contour' || !($config['labelled_pieces'] ?? false)
                || count($pictures) < 2 || count($pictures) !== count(array_unique($pictures))
                || !in_array($config['illustration'] ?? null, $pictures, true)) {
                throw new DraftError('invalid_value', "$path/image_sets", hint: 'Bildstreifen: mindestens zwei unterschiedliche vollständige Illustrationen, einschließlich des Grundbilds.');
            }
        }

        if ($mode === 'grid') {
            if (!isset($config['grid'], $config['illustration'])) {
                throw new DraftError('missing_value', "$path/grid", hint: 'Bild und Raster angeben.');
            }
            if ($config['grid']['rows'] * $config['grid']['columns'] > 48) {
                throw new DraftError('out_of_bounds', "$path/grid", hint: 'Höchstens 48 Teile.');
            }
            return;
        }
        if ($mode === 'segment') {
            if (!isset($config['segments'], $config['cuts'])) {
                throw new DraftError('missing_value', "$path/cuts");
            }
            foreach ($config['cuts'] as $i => $cuts) {
                $sorted = $cuts;
                sort($sorted);
                if (count($cuts) !== count(array_unique($cuts)) || $cuts !== $sorted
                    || array_filter($cuts, fn ($cut) => $cut >= count($config['segments']))) {
                    throw new DraftError('invalid_value', "$path/cuts/$i", hint: 'Eindeutige aufsteigende Trennstellen zwischen Zeichen.');
                }
            }
            return;
        }
        if (!isset($config['parts'], $config['slots']) || (!$config['slots'] && $mode !== 'free_design')) {
            throw new DraftError('missing_value', "$path/slots", hint: 'Teile und Zielplätze angeben.');
        }
        $parts = VariantRules::unique($config['parts'], 'id', "$path/parts");
        $slots = VariantRules::unique($config['slots'], 'id', "$path/slots");
        if ($config['labelled_pieces'] ?? false) {
            $number = count($parts);
            if ($number < 2 || $number > 6 || ($config['ratio'] ?? 0) < .5 || $config['ratio'] * $number > 5.400001 || count($slots) !== $number
                || count(array_unique(array_map(static fn (array $part): ?string => self::stripLabel($part['label'] ?? null, 8, $resolved), $parts))) !== $number
                || count(array_unique(array_map(static fn (array $slot): ?string => self::stripLabel($slot['label'] ?? null, 24, $resolved), $slots))) !== $number) {
                throw new DraftError('invalid_value', "$path/labelled_pieces", hint: 'Zwei bis sechs Bildstreifen mit je einem Zielplatz.');
            }
            $sorted = array_values($slots);
            usort($sorted, static fn (array $a, array $b): int => $a['y'] <=> $b['y']);
            $seen = [];
            foreach ($sorted as $i => $slot) {
                $partId = $slot['accept'][0] ?? '';
                $part = $parts[$partId] ?? null;
                if ($part === null || isset($seen[$partId]) || count($slot['accept'] ?? []) !== 1
                    || self::stripLabel($slot['label'] ?? null, 24, $resolved) === null
                    || self::stripLabel($part['label'] ?? null, 8, $resolved) === null
                    || (!isset($part['image']) && !isset($part['sprite'])) || isset($part['image'], $part['sprite'])
                    || ($part['quantity'] ?? 1) !== 1 || ($slot['capacity'] ?? 1) !== 1 || !($slot['required'] ?? true)
                    || isset($slot['parent']) || !empty($slot['after']) || !empty($slot['tags'])
                    || !empty($part['mirror']) || array_diff($part['angles'] ?? [0], [0]) || array_diff($part['scales'] ?? [1], [1])
                    || ($slot['angle'] ?? 0) !== 0 || abs($slot['x'] - .5) > .000001
                    || abs($slot['y'] - ($i + .5) / $number) > .000001
                    || abs(($slot['w'] ?? 0) - 1) > .000001 || abs(($part['w'] ?? 0) - 1) > .000001
                    || abs(($slot['h'] ?? 0) - 1 / $number) > .000001 || abs(($part['h'] ?? 0) - 1 / $number) > .000001
                    || ($slot['polygon'] ?? null) != [[0, 0], [1, 0], [1, 1], [0, 1]]) {
                    throw new DraftError('invalid_value', "$path/labelled_pieces", hint: 'Passende beschriftete Teile, einmalig und lückenlos in horizontalen Bildstreifen registriert.');
                }
                $seen[$partId] = true;
            }
        }
        if (isset($config['recipe'])) {
            $r = $config['recipe'];
            $alternative = $config['recipe_alternative'] ?? 0;
            $out = $alternative === 0 ? $r['outputs'] : ($r['alternatives'][$alternative - 1] ?? null);
            $outputSlots = $config['recipe_output_slots'] ?? [];
            $required = array_values(array_filter($slots, static fn (array $slot): bool => $slot['required'] ?? true));
            if ($out === null || !$outputSlots || count($slots) - count($required) !== count($outputSlots)
                || array_sum(array_column($out, 'count')) !== count($outputSlots) || empty($config['recipe_witness'])
                || ($r['match'] === 'ordered' && array_filter($r['inputs'], static fn (array $a): bool => $a['count'] !== 1))) {
                throw new DraftError('invalid_value', "$path/recipe", hint: 'Rezeptausgaben und freie Ergebnisplätze sowie eine konkrete Eingabe-Beispiellösung angeben.');
            }
            $outputKinds = array_column(array_merge($r['outputs'], ...($r['alternatives'] ?? [])), 'kind');
            if (array_intersect(array_column($r['inputs'], 'kind'), $outputKinds)) {
                throw new DraftError('invalid_value', "$path/recipe", hint: 'Eingaben und Ergebnisstücke getrennt definieren.');
            }
            foreach ($required as $slot) {
                if (($slot['capacity'] ?? 1) !== 1 || isset($slot['parent']) || !empty($slot['after'])) {
                    throw new DraftError('invalid_value', "$path/recipe", hint: 'Eindeutige unabhängige Eingabeplätze verwenden.');
                }
            }
            $counts = [];
            $expected = [];
            foreach ($r['inputs'] as $amount) {
                $part = $parts[$amount['kind']] ?? null;
                if ($part === null || (isset($amount['value']) && ($part['properties']['value'] ?? null) !== $amount['value'])
                    || (($r['conserve_value'] ?? false) && !isset($part['properties']['value']))) {
                    throw new DraftError('invalid_value', "$path/recipe/inputs");
                }
                $counts[$amount['kind']] = ($counts[$amount['kind']] ?? 0) + $amount['count'];
                $expected = array_merge($expected, array_fill(0, min(49, $amount['count']), $amount['kind']));
            }
            foreach ($r['requires'] ?? [] as $amount) {
                if (($counts[$amount['kind']] ?? 0) < $amount['count'] || (isset($amount['value']) && ($parts[$amount['kind']]['properties']['value'] ?? null) !== $amount['value'])) {
                    throw new DraftError('invalid_value', "$path/recipe/requires");
                }
            }
            $weighted = [];
            foreach ($counts as $kind => $count) {
                $weighted[] = ['value' => $parts[$kind]['properties']['value'] ?? 0, 'coefficient' => $count];
            }
            $outCounts = [];
            $outIndex = 0;
            foreach ($out as $amount) {
                $kind = $amount['kind'];
                $part = $parts[$kind] ?? null;
                $outCounts[$kind] = ($outCounts[$kind] ?? 0) + $amount['count'];
                if ($part === null || $outCounts[$kind] > ($part['quantity'] ?? 1)
                    || ($amount['value'] ?? null) !== ($part['properties']['value'] ?? null)) {
                    throw new DraftError('invalid_value', "$path/recipe/outputs");
                }
                $weighted[] = ['value' => $amount['value'] ?? 0, 'coefficient' => -$amount['count']];
                for ($i = 0; $i < $amount['count']; ++$i) {
                    $slot = $slots[$outputSlots[$outIndex++]] ?? null;
                    if ($slot === null || ($slot['required'] ?? true) || isset($slot['parent']) || !empty($slot['after']) || !self::matches($part, $slot)) {
                        throw new DraftError('invalid_value', "$path/recipe_output_slots");
                    }
                }
            }
            if (($r['conserve_value'] ?? false) && !QuantityRules::evaluateIntegerRelation($weighted, 'equal', 0)) {
                throw new DraftError('invalid_value', "$path/recipe", hint: 'Die mathematische Mengeninvariante ist verletzt.');
            }
            foreach ([$config['recipe_witness']] as $solution) {
                $actual = array_count_values($solution);
                ksort($actual);
                $sorted = $counts;
                ksort($sorted);
                if (count($solution) !== count($required) || $actual !== $sorted || ($r['match'] === 'ordered' && $solution !== $expected)) {
                    throw new DraftError('invalid_value', "$path/recipe_witness", hint: 'Beispiel muss die vollständige Rezepteingabe treffen.');
                }
                foreach ($solution as $i => $kind) {
                    if (!self::matches($parts[$kind], $required[$i])) {
                        throw new DraftError('invalid_value', "$path/recipe_witness");
                    }
                }
            }
        }
        if (isset($config['composition'])) {
            $zone = $config['composition'];
            if ($type !== 'assembly_composer' || $mode !== 'free_design' || ($config['ratio'] ?? 0) != 1
                || !isset($config['background']) || $slots || !empty($config['initial']) || !empty($config['metrics'])
                || !empty($config['exclusions']) || !empty($config['solutions']) || !empty($config['allow_incomplete'])
                || isset($config['illustration']) || count($parts) > 8
                || $zone['x'] - $zone['radius'] < 0 || $zone['x'] + $zone['radius'] > 1
                || $zone['y'] - $zone['radius'] < 0 || $zone['y'] + $zone['radius'] > 1) {
                throw new DraftError('invalid_value', "$path/composition", hint: 'Quadratische freie Bildkomposition mit vollständig enthaltenem Zielkreis, ohne Steckplätze oder andere Ziele.');
            }
            $stock = 0;
            foreach ($parts as $part) {
                $stock += $part['quantity'] ?? 1;
                if ((!isset($part['image']) && !isset($part['sprite'])) || (isset($part['image'], $part['sprite']))
                    || !isset($part['w'], $part['h']) || ($part['quantity'] ?? 1) > 8
                    || !empty($part['mirror']) || array_diff($part['angles'] ?? [0], [0])
                    || array_diff($part['scales'] ?? [1], [1])
                    || hypot($part['w'], $part['h']) / 2 > $zone['radius']) {
                    throw new DraftError('invalid_value', "$path/parts", hint: 'Freigestellte Teile in fester Größe, vollständig innerhalb des Zielkreises.');
                }
            }
            if ($stock > 24) {
                throw new DraftError('out_of_bounds', "$path/parts", hint: 'Maximal 24 Teile pro Bildkomposition.');
            }
        }
        $quantity = 0;
        foreach ($parts as $part) {
            $quantity += $part['quantity'] ?? 1;
        }
        if ($quantity > 96) {
            throw new DraftError('out_of_bounds', "$path/parts", hint: 'Höchstens 96 Teilinstanzen.');
        }
        $parents = [];
        foreach ($config['slots'] as $i => $slot) {
            $base = "$path/slots/$i";
            if (isset($slot['polygon'])) {
                $points = $slot['polygon'];
                $area = 0.0;
                foreach ($points as $j => $a) {
                    $b = $points[($j + 1) % count($points)];
                    if ($a === $b) {
                        throw new DraftError('invalid_value', "$base/polygon", hint: 'Keine identischen angrenzenden Punkte.');
                    }
                    $area += $a[0] * $b[1] - $b[0] * $a[1];
                }
                if (abs($area) < 0.001) {
                    throw new DraftError('invalid_value', "$base/polygon", hint: 'Zielpolygon mit sichtbarer Fläche angeben.');
                }
            }
            foreach ($slot['accept'] ?? [] as $id) {
                if (!isset($parts[$id])) {
                    throw new DraftError('missing_reference', "$base/accept");
                }
            }
            foreach ($slot['after'] ?? [] as $id) {
                if (!isset($slots[$id])) {
                    throw new DraftError('missing_reference', "$base/after");
                }
            }
            if (isset($slot['parent'])) {
                if (!isset($parts[$slot['parent']]) || ($parts[$slot['parent']]['quantity'] ?? 1) !== 1) {
                    throw new DraftError('missing_reference', "$base/parent", hint: 'Elternteil muss eindeutig vorkommen.');
                }
                $parents[$slot['id']] = $slot['parent'];
            }
            if (($slot['required'] ?? true) && !array_filter($parts, fn (array $part): bool => self::matches($part, $slot))) {
                throw new DraftError('missing_reference', "$base/accept", hint: 'Pflichtplatz braucht mindestens ein passendes Teil.');
            }
        }
        // Voraussetzungsgraph und Elternteil-Slots müssen einen erreichbaren Wurzelplatz besitzen.
        $reachable = [];
        for ($i = 0; $i <= count($slots); ++$i) {
            foreach ($slots as $id => $slot) {
                if (array_diff($slot['after'] ?? [], array_keys($reachable))) {
                    continue;
                }
                $parent = $parents[$id] ?? null;
                if ($parent !== null && !array_filter($reachable, fn (array $candidate): bool => self::matches($parts[$parent], $candidate))) {
                    continue;
                }
                $reachable[$id] = $slot;
            }
        }
        if (count($reachable) !== count($slots)) {
            throw new DraftError('invalid_dependency', "$path/slots", hint: 'Steckplätze dürfen keine unauflösbaren Zyklen haben.');
        }
        // Exakte Mengen haben einen eigenen Vorrat. Fehlende Teil-IDs bedeuten null.
        $target = $config['target_counts'] ?? null;
        if ($target !== null) {
            if (array_intersect(array_keys($parts), ['__proto__', 'constructor', 'prototype'])) {
                throw new DraftError('invalid_value', "$path/parts");
            }
            $total = 0;
            foreach ($target as $id => $count) {
                if (!isset($parts[$id]) || !is_int($count) || $count < 0 || $count > ($parts[$id]['quantity'] ?? 1)
                    || in_array($id, ['__proto__', 'constructor', 'prototype'], true)) {
                    throw new DraftError('invalid_value', "$path/target_counts/$id");
                }
                $total += $count;
            }
            if ($total < 1 || $total >= $quantity) {
                throw new DraftError('invalid_count', "$path/target_counts", hint: 'Mindestens ein Zielteil und übriger Vorrat nötig.');
            }
            $unsupported = array_filter($slots, static fn (array $slot): bool => ($slot['capacity'] ?? 1) !== 1 || isset($slot['parent']) || !empty($slot['after']));
            if ($mode === 'configuration' && ($unsupported
                || $total < count(array_filter($slots, static fn (array $slot): bool => $slot['required'] ?? true))
                || $total > count($slots))) {
                throw new DraftError('invalid_count', "$path/target_counts", hint: 'Unabhängige Einzelplätze, genügend Platz für alle Zielteile.');
            }
        }
        // Find an injective placement for every required slot; quantities cannot be reused.
        if ($mode !== 'free_design') {
            $supply = [];
            foreach ($parts as $part) {
                for ($i = 0; $i < ($target !== null ? ($target[$part['id']] ?? 0) : ($part['quantity'] ?? 1)); ++$i) {
                    $supply[] = $part;
                }
            }
            $assigned = [];
            $search = function (array $slot, array &$visited) use (&$search, &$assigned, $supply): bool {
                foreach ($supply as $i => $part) {
                    if (isset($visited[$i]) || !self::matches($part, $slot)) {
                        continue;
                    }
                    $visited[$i] = true;
                    if (!isset($assigned[$i]) || $search($assigned[$i], $visited)) {
                        $assigned[$i] = $slot;
                        return true;
                    }
                }
                return false;
            };
            foreach ($slots as $slot) {
                $visited = [];
                if (($slot['required'] ?? true) && !$search($slot, $visited)) {
                    throw new DraftError('invalid_count', "$path/slots", hint: 'Nicht genug passende Teilinstanzen für alle Pflichtplätze.');
                }
            }
            if ($target !== null) {
                foreach ($slots as $slot) {
                    if ($slot['required'] ?? true) {
                        continue;
                    }
                    $visited = [];
                    $search($slot, $visited);
                }
                if (count($assigned) !== count($supply)) {
                    throw new DraftError('invalid_count', "$path/target_counts", hint: 'Alle geforderten Teilinstanzen müssen in die Zielplätze passen.');
                }
            }
        }
        if ($type === 'arrangement' && !isset($config['solutions']) && !array_filter($slots, fn ($slot) => !empty($slot['accept']) || !empty($slot['tags']))) {
            throw new DraftError('missing_value', "$path/solutions", hint: 'Mindestens eine Reihenfolge oder eindeutige Slotregeln angeben.');
        }
        if (isset($config['solutions'])) {
            foreach ($config['solutions'] as $index => $solution) {
                $counts = array_count_values($solution);
                foreach ($counts as $id => $count) {
                    if (!isset($parts[$id]) || $count > ($parts[$id]['quantity'] ?? 1)) {
                        throw new DraftError('invalid_value', "$path/solutions/$index", hint: 'Lösung mit verfügbaren Teilen bilden.');
                    }
                }
                $min = count(array_filter($slots, fn ($slot) => $slot['required'] ?? true));
                $max = array_sum(array_map(fn ($slot) => $slot['capacity'] ?? 1, $slots));
                if (count($solution) < $min || count($solution) > $max) {
                    throw new DraftError('invalid_count', "$path/solutions/$index");
                }
            }
        }
        foreach ($config['metrics'] ?? [] as $index => $metric) {
            if (($metric['min'] ?? -INF) > ($metric['max'] ?? INF)) {
                throw new DraftError('invalid_range', "$path/metrics/$index");
            }
        }
        foreach ($config['exclusions'] ?? [] as $index => $ids) {
            if (array_diff($ids, array_keys($parts))) {
                throw new DraftError('missing_reference', "$path/exclusions/$index");
            }
        }
        $initialParts = $initialSlots = [];
        foreach ($config['initial'] ?? [] as $i => $initial) {
            $id = $initial['part'];
            $slot = $initial['slot'];
            $initialParts[$id] = ($initialParts[$id] ?? 0) + 1;
            $initialSlots[$slot] = ($initialSlots[$slot] ?? 0) + 1;
            if (!isset($parts[$id], $slots[$slot]) || $initialParts[$id] > ($parts[$id]['quantity'] ?? 1) ||
                $initialSlots[$slot] > ($slots[$slot]['capacity'] ?? 1)
                || (isset($slots[$slot]['parent']) && empty($initialParts[$slots[$slot]['parent']]))
                || array_diff($slots[$slot]['after'] ?? [], array_keys($initialSlots))
                || !in_array($initial['angle'] ?? 0, $parts[$id]['angles'] ?? [0], true)
                || ($type !== 'arrangement' && !self::matches($parts[$id], $slots[$slot]))) {
                throw new DraftError('invalid_value', "$path/initial/$i");
            }
        }
    }

    public static function projects(array $missions): void
    {
        $slots = [];
        foreach ($missions as $id => $mission) {
            foreach ($mission['events'] as $index => $event) {
                if ($event['type'] !== 'assembly_composer') {
                    continue;
                }
                $config = $event['config'];
                if (!isset($config['store_slot'])) {
                    continue;
                }
                $slot = $config['store_slot'];
                $definition = [$config['definition_id'], $config['definition_revision']];
                if (isset($slots[$slot]) && $slots[$slot] !== $definition) {
                    throw new DraftError('invalid_value', "/mission/$id/events/$index/config/store_slot", hint: 'Ein Projektplatz hat genau eine Definitionsversion. Für incompatible Version einen neuen Platz wählen.');
                }
                $slots[$slot] = $definition;
            }
        }
        foreach ($missions as $id => $mission) {
            foreach ($mission['events'] as $index => $event) {
                if ($event['type'] !== 'strategy_simulation') {
                    continue;
                }
                foreach ($event['config']['operations']['products'] ?? [] as $product => $row) {
                    if (!isset($row['project_slot'])) {
                        continue;
                    }
                    $definition = [$row['board']['definition_id'], $row['board']['definition_revision']];
                    if (($slots[$row['project_slot']] ?? null) !== $definition) {
                        throw new DraftError('missing_reference', "/mission/$id/events/$index/config/operations/products/$product/project_slot", hint: 'Projektplatz und Definitionsversion müssen in derselben Welt gespeichert werden.');
                    }
                }
            }
        }
        if (count($slots) > 24) {
            throw new DraftError('out_of_bounds', '/mission', hint: 'Höchstens 24 Projektplätze je Welt.');
        }
    }

    /** Authored labels may use the existing typed binding; resolved labels must be unique visible text. */
    private static function stripLabel(mixed $label, int $max, bool $resolved): ?string
    {
        if (is_string($label)) {
            return trim($label) !== '' && mb_strlen($label) <= $max ? 'text:' . $label : null;
        }
        if (!$resolved && is_array($label) && array_keys($label) === ['$bind']
            && is_string($label['$bind']) && preg_match(DataValues::REFERENCE, $label['$bind'])) {
            return 'binding:' . $label['$bind'];
        }
        return null;
    }

    private static function matches(array $part, array $slot): bool
    {
        return (empty($slot['accept']) || in_array($part['id'], $slot['accept'], true))
            && (empty($slot['tags']) || array_intersect($part['tags'] ?? [], $slot['tags']))
            && (!isset($slot['angle']) || in_array($slot['angle'], $part['angles'] ?? [0], true));
    }
}
