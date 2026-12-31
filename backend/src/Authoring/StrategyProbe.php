<?php

declare(strict_types=1);

namespace App\Authoring;

/** Only authoring input validation: the browser runs the original deterministic core. */
final class StrategyProbe
{
    /** @return array<string,mixed> */
    public static function schema(): array
    {
        $id = ['type' => 'string', 'pattern' => '^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$'];
        $coord = ['type' => 'integer', 'minimum' => 0, 'maximum' => 127];
        $forms = [
            'advance' => ['ticks' => ['type' => 'integer', 'minimum' => 1, 'maximum' => 400]],
            'build' => ['type' => $id, 'x' => $coord, 'y' => $coord],
            'train' => ['type' => $id, 'structure' => $id],
            'research' => ['type' => $id],
            'move' => ['troop' => $id, 'x' => $coord, 'y' => $coord],
            'moba_pick' => ['troop' => $id, 'type' => $id, 'position' => $id],
            'moba_direction' => ['troop' => $id, 'dx' => ['type' => 'integer', 'minimum' => -1, 'maximum' => 1], 'dy' => ['type' => 'integer', 'minimum' => -1, 'maximum' => 1]],
            'moba_buy' => ['troop' => $id, 'type' => $id],
            'moba_attack' => ['troop' => $id, 'target' => $id],
        ];
        $choices = [];
        foreach ($forms as $kind => $fields) {
            $properties = ['kind' => ['const' => $kind], ...$fields];
            $choices[] = ['type' => 'object', 'additionalProperties' => false, 'required' => array_keys($properties), 'properties' => $properties];
        }
        return [
            'type' => 'object', 'additionalProperties' => false, 'required' => ['steps'],
            'properties' => [
                'event_index' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 127],
                'steps' => ['type' => 'array', 'minItems' => 1, 'maxItems' => 32, 'items' => ['oneOf' => $choices]],
            ],
        ];
    }

    /** The MCP schema is also checked explicitly, without executing anything. */
    public static function check(mixed $plan, ?string $mission): array
    {
        $reject = static fn () => throw new DraftError('invalid_context', '/strategy_probe', hint: '1–32 Schritte, höchstens 600 Ticks insgesamt. Ohne Mission nur Direktpartie; event_index zählt ab 0.');
        if (!is_array($plan) || array_is_list($plan) || array_diff(array_keys($plan), ['event_index', 'steps'])) {
            $reject();
        }
        if (array_key_exists('event_index', $plan) && ($mission === null || !is_int($plan['event_index']) || $plan['event_index'] < 0 || $plan['event_index'] > 127)) {
            $reject();
        }
        $steps = $plan['steps'] ?? null;
        if (!is_array($steps) || !array_is_list($steps) || count($steps) < 1 || count($steps) > 32) {
            $reject();
        }
        $sum = 0;
        $schemas = self::schema()['properties']['steps']['items']['oneOf'];
        foreach ($steps as $step) {
            if (!is_array($step) || array_is_list($step)) {
                $reject();
            }
            $match = null;
            foreach ($schemas as $shape) {
                if (($step['kind'] ?? null) === $shape['properties']['kind']['const']) {
                    $match = $shape;
                    break;
                }
            }
            if ($match === null || array_diff(array_keys($step), $match['required']) || array_diff($match['required'], array_keys($step))) {
                $reject();
            }
            foreach ($match['properties'] as $name => $rule) {
                if ($name === 'kind') {
                    continue;
                }
                $value = $step[$name];
                if (($rule['type'] === 'integer' && (!is_int($value) || $value < $rule['minimum'] || $value > $rule['maximum']))
                    || ($rule['type'] === 'string' && (!is_string($value) || !preg_match('/' . $rule['pattern'] . '/D', $value) || in_array($value, ['__proto__', 'constructor', 'prototype'], true)))) {
                    $reject();
                }
            }
            if ($step['kind'] === 'advance') {
                $sum += $step['ticks'];
            }
        }
        if ($sum > 600) {
            $reject();
        }
        return $plan;
    }
}
