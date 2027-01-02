<?php

declare(strict_types=1);

namespace App\Mcp;

use App\Authoring\DataFlow;
use App\Authoring\RoundRules;
use stdClass;

/**
 * Beschreibt eine Mechanik für Autoren. Felder und Grenzen kommen aus dem Schema, Ausgaben und bindbare Stellen aus
 * der Flussprüfung. Nur Zweck, Zusammenspiel, Standardwerte und Beispiele stehen in `mechanics.json`.
 */
final readonly class MechanicGuide
{
    private const LIMITS = [
        'minimum' => 'minimum', 'maximum' => 'maximum', 'exclusiveMinimum' => 'exclusive_minimum', 'minItems' => 'min_items',
        'maxItems' => 'max_items', 'minLength' => 'min_length', 'pattern' => 'pattern', 'enum' => 'enum', 'const' => 'const',
    ];
    /** Rekursive oder eigenständig beschriebene Definitionen. Das Schema selbst enthält sie vollständig. */
    private const OPAQUE = ['data_type', 'data_value', 'data_object', 'data_output', 'event', 'requirement', 'presentation_value'];

    private function __construct(private stdClass $defs)
    {
    }

    public static function describe(stdClass $defs, string $type, stdClass $entry): array
    {
        $guide = new self($defs);
        $isEvent = $entry->placement !== 'object';
        $schema = match (true) {
            !$isEvent => $type,
            $type === 'reveal' => 'presentation_reveal',
            // Das Missionsschema erlaubt hier zusätzlich eine gebundene Karte.
            $type === 'reward' => $guide->inline('reward'),
            default => $type . '_config',
        };
        $rows = [];
        $guide->walk(is_string($schema) ? $defs->$schema : $schema, '', true, $rows);
        foreach (get_object_vars($entry->defaults ?? new stdClass()) as $path => $default) {
            $rows[$path]['default'] = $default;
        }
        foreach (self::bindable($type) as $path => $accepts) {
            $rows[$path]['accepts'] = explode('|', $accepts);
        }
        $result = [
            'summary' => $entry->summary,
            'since' => $entry->since,
            'placement' => $isEvent ? array_map(
                static fn (string $place): string => $place === 'inline' ? 'mission.events[].config' : 'mission.events[].config.ref',
                explode('|', $entry->placement),
            ) : [$type],
        ];
        if ($isEvent) {
            $result['scored'] = in_array($type, RoundRules::SCORABLE, true);
            $result['outputs'] = (object) match ($type) {
                'generate' => ['type' => 'list'],
                'compose' => ['concatenate' => 'text', 'join' => 'text', 'template' => 'text', 'sum' => 'number', 'product' => 'number', 'group' => 'list', 'lookup' => '*'],
                default => DataFlow::outcomeFields($type, $result['scored']),
            };
        }

        return $result + array_filter([
            'combines' => $entry->combines,
            'notes' => $entry->notes,
            'profiles' => $entry->profiles ?? null,
        ], static fn (mixed $value): bool => $value !== null) + [
            'fields' => array_map(static fn (string $path, array $row): array => ['path' => $path] + $row, array_keys($rows), $rows),
            'examples' => $entry->examples,
            'example_usage' => 'operations mit apply_changes anwenden. Vorher erste_runde, dock, start, kompass und die Mediennamen durch IDs der eigenen Welt ersetzen. Aliase mit @ bleiben.',
        ];
    }

    /** Inline-Konfiguration eines Eventtyps aus der Missionsdefinition. */
    private function inline(string $type): stdClass
    {
        foreach ($this->defs->event->allOf as $rule) {
            if ($rule->if->properties->type->const === $type) {
                return $rule->then->properties->config;
            }
        }

        return new stdClass();
    }

    /** @return array<string, string> */
    private static function bindable(string $type): array
    {
        $fields = DataFlow::FIELDS[$type] ?? [];
        if ($type !== 'reveal' && $type !== 'generate') {
            return $fields;
        }
        $result = [];
        foreach (DataFlow::FIELDS['reveal'] as $path => $accepts) {
            foreach (['covered', 'visible'] as $side) {
                $result[($type === 'generate' ? '/presentation' : '') . "/$side$path"] = $accepts;
            }
        }

        return $result;
    }

    /** Flache Feldliste in Schemareihenfolge. `required` gilt, sobald das Elternfeld gesetzt ist. */
    private function walk(stdClass $rule, string $path, bool $isRequired, array &$rows): void
    {
        $name = null;
        while (isset($rule->{'$ref'})) {
            $name = substr($rule->{'$ref'}, strlen('#/$defs/'));
            $rule = $this->defs->$name;
        }
        $isDynamic = false;
        $parts = [];
        foreach ($rule->anyOf ?? $rule->oneOf ?? [] as $part) {
            if (($part->{'$ref'} ?? '') === '#/$defs/text_binding') {
                $isDynamic = true;
            } else {
                $parts[] = $part;
            }
        }
        if (count($parts) === 1) {
            $rows[$path]['dynamic'] = true;
            $this->walk($parts[0], $path, $isRequired, $rows);
            return;
        }
        if ($path !== '') {
            $row = array_filter(['type' => $rule->type ?? null, 'required' => $isRequired, 'schema' => $name], static fn (mixed $value): bool => $value !== null);
            foreach (self::LIMITS as $keyword => $label) {
                if (isset($rule->$keyword) && $rule->$keyword !== false) {
                    $row[$label] = $rule->$keyword;
                }
            }
            $rows[$path] = $row + ($rows[$path] ?? []) + ($isDynamic ? ['dynamic' => true] : []);
        }
        if (in_array($name, self::OPAQUE, true)) {
            return;
        }
        foreach ($parts as $part) {
            // Alternativen teilen sich die Zeile. Ihre Felder gelten nur in der jeweiligen Form.
            $forms = [];
            $this->walk($part, $path, $isRequired, $forms);
            $form = $forms[$path] ?? [];
            unset($forms[$path]);
            if ($path !== '' && ($summary = array_diff_key($form, ['required' => true])) !== []) {
                $rows[$path]['any_of'][] = $summary;
            }
            foreach ($forms as $pointer => $row) {
                if (isset($rows[$pointer])) {
                    $rows[$pointer]['any_of'] ??= [array_diff_key($rows[$pointer], ['required' => true])];
                    $rows[$pointer]['any_of'][] = array_diff_key($row, ['required' => true]);
                    unset($rows[$pointer]['const']);
                } else {
                    $rows[$pointer] = $row;
                }
            }
        }
        foreach ($rule->properties ?? [] as $key => $child) {
            if ($child instanceof stdClass) {
                $this->walk($child, "$path/$key", in_array($key, $rule->required ?? [], true), $rows);
            }
        }
        if (($rule->items ?? null) instanceof stdClass) {
            $this->walk($rule->items, "$path/*", true, $rows);
        }
    }
}
