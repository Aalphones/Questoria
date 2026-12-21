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
    private const PRODUCERS = [];
    /** Dynamische Felder je Eventtyp mit dem erwarteten Datentyp. */
    private const FIELDS = [
        'dialog' => ['/lines/*/text' => 'text', '/lines/*/text_simple' => 'text'],
    ];
    private const REFERENCE = '/\$\{([^{}]*)\}/';
    private const PATH = '/^(round|mission)\.[A-Za-z_][A-Za-z0-9_]{0,63}(?:\.(?:[A-Za-z_][A-Za-z0-9_]{0,63}|0|[1-9][0-9]{0,8}))*$/D';
    private const BLOCKED = ['__proto__', 'constructor', 'prototype'];
    private const PRINTABLE = ['text', 'number', 'boolean'];

    /** @param array<string, array> $steps Events in Spielreihenfolge nach ihrem Pfad */
    public static function check(array $steps): void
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
            foreach (self::bindings($event['config'] ?? [], '') as [$pointer, $template]) {
                self::binding($template, $event['type'], $pointer, "$path/config$pointer", $writers, $position);
            }
            ++$position;
        }
        foreach ($steps as $path => $event) {
            if (isset($event['outputs']) && !in_array($event['type'], self::PRODUCERS, true)) {
                throw new DraftError('unsupported_output', "$path/outputs", hint: "Der Eventtyp {$event['type']} erzeugt keine Ausgaben. outputs entfernen.");
            }
        }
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
            if ($isWhole ? $type['type'] !== $expected : !in_array($type['type'], self::PRINTABLE, true)) {
                throw new DraftError('type_mismatch', $path, hint: $isWhole
                    ? "$reference liefert {$type['type']}, das Feld erwartet $expected. Zahlen und Wahrheitswerte in Text einbetten."
                    : "$reference liefert {$type['type']}. In Text passen nur Text, Zahl und Wahrheitswert.");
            }
        }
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
