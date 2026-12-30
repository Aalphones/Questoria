<?php

declare(strict_types=1);

namespace App\Authoring;

/** Semantic authoring checks for the shared puzzle, arrangement and assembly board. */
final class AssemblyRules
{
    public const TYPES = ['puzzle', 'assembly_composer', 'arrangement'];

    public static function check(string $type, array $config, string $path): void
    {
        $mode = $config['mode'];
        if (isset($config['restore']) && is_string($config['restore'])) {
            $saved = json_decode($config['restore'], true);
            if (!is_array($saved) || ($saved['schema_version'] ?? null) !== 1
                || ($saved['definition_id'] ?? null) !== ($config['definition_id'] ?? '')
                || ($saved['definition_revision'] ?? null) !== ($config['definition_revision'] ?? 1)
                || !is_array($saved['instances'] ?? null) || count($saved['instances']) > 96) {
                throw new DraftError('invalid_value', "$path/restore", hint: 'Zusammensetzung und Definitionsrevision müssen zur Werkstatt passen.');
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
        // Find an injective placement for every required slot; quantities cannot be reused.
        if ($mode !== 'free_design') {
            $supply = [];
            foreach ($parts as $part) {
                for ($i = 0; $i < ($part['quantity'] ?? 1); ++$i) {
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

    private static function matches(array $part, array $slot): bool
    {
        return (empty($slot['accept']) || in_array($part['id'], $slot['accept'], true))
            && (empty($slot['tags']) || array_intersect($part['tags'] ?? [], $slot['tags']))
            && (!isset($slot['angle']) || in_array($slot['angle'], $part['angles'] ?? [0], true));
    }
}
