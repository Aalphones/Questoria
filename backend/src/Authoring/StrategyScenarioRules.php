<?php

declare(strict_types=1);

namespace App\Authoring;

/** Semantic checks for data-authored objectives and bounded deterministic triggers. */
final class StrategyScenarioRules
{
    public static function check(array $config, string $path): void
    {
        $scenario = $config['scenario'] ?? null;
        if ($scenario === null) {
            return;
        }
        $where = "$path/scenario";
        $goals = VariantRules::unique($scenario['goals'], 'id', "$where/goals");
        $triggers = VariantRules::unique($scenario['triggers'] ?? [], 'id', "$where/triggers");
        $resources = array_column($config['resources'], null, 'id');
        $units = array_column($config['units'], null, 'id');
        $sites = array_column($config['starting_buildings'], null, 'id');
        $entities = $sites + array_column($config['starting_units'], null, 'id');
        $research = array_column($config['research'] ?? [], null, 'id');
        $ensure = static function (bool $valid, string $p): void {
            if (!$valid) {
                throw new DraftError('invalid_definition', $p, hint: 'Bekanntes, erreichbares Ziel bzw. gültige Aktion wählen.');
            }
        };
        $inside = static fn (array $p): bool => $p['x'] >= 0 && $p['y'] >= 0 && $p['x'] < $config['columns'] && $p['y'] < $config['rows'];
        $ensure(isset($goals[$scenario['win']]), "$where/win");
        $ensure(!isset($scenario['lose']) || isset($goals[$scenario['lose']]), "$where/lose");
        $refs = [];
        foreach ($goals as $key => $g) {
            $p = "$where/goals/$key";
            $ensure(!in_array($key, ['constructor', 'prototype'], true), "$p/id");
            switch ($g['kind']) {
                case 'all':
                case 'any':
                case 'sequence':
                    $refs[$key] = $g['items'];
                    $ensure(count($g['items']) === count(array_unique($g['items'])), "$p/items");
                    break;
                case 'hold':
                    $refs[$key] = [$g['item']];
                    $ensure($g['amount'] <= $config['duration_ticks'], "$p/amount");
                    break;
                case 'stockpile':
                    $ensure(isset($resources[$g['resource']]) && $g['amount'] <= $resources[$g['resource']]['capacity'], "$p/resource");
                    break;
                case 'delivery':
                case 'production':
                    $ensure(isset($config['logistics'], $resources[$g['resource']], $sites[$g['site']]), "$p/site");
                    $ensure($g['kind'] !== 'production' || isset($config['economy']) || ($config['logistics']['track_production'] ?? false), "$p/kind");
                    break;
                case 'time':
                    $ensure($g['amount'] <= $config['duration_ticks'], "$p/amount");
                    break;
                case 'population':
                    $ensure(isset($config['civic']), "$p/kind");
                    break;
                case 'explored':
                    $ensure((isset($config['development']['fog']) || isset($config['factions']['vision'])) && $g['amount'] <= $config['columns'] * $config['rows'], "$p/amount");
                    break;
                case 'alive':
                case 'destroyed':
                    $ensure(isset($entities[$g['entity']]), "$p/entity");
                    break;
                case 'research':
                    $ensure(isset($research[$g['target']]), "$p/target");
                    break;
                case 'era':
                    $ensure(in_array($g['target'], array_column($config['development']['eras'] ?? [], 'id'), true), "$p/target");
                    break;
                case 'waves_resolved':
                    $total = 0;
                    foreach ($g['triggers'] as $trigger) {
                        $ensure(isset($triggers[$trigger]) && $triggers[$trigger]['action']['kind'] === 'reinforce', "$p/triggers");
                        $total += $triggers[$trigger]['max'];
                    }
                    $ensure(count($g['triggers']) === count(array_unique($g['triggers'])) && $g['amount'] <= $total, "$p/amount");
                    break;
                case 'production_window':
                    $ensure(isset($config['logistics'], $resources[$g['resource']], $sites[$g['site']]) && (isset($config['economy']) || ($config['logistics']['track_production'] ?? false)), "$p/site");
                    $ensure($g['start_tick'] < $g['end_tick'] && $g['end_tick'] <= $config['duration_ticks'], "$p/end_tick");
                    break;
                case 'deadline':
                    $refs[$key] = [$g['item']];
                    $ensure($g['end_tick'] <= $config['duration_ticks'], "$p/end_tick");
                    break;
                case 'score':
                    $refs[$key] = array_column($g['items'], 'goal');
                    $ensure(count($refs[$key]) === count(array_unique($refs[$key])) && $g['amount'] <= array_sum(array_column($g['items'], 'points')), "$p/amount");
                    break;
                case 'arrive':
                    $ensure(in_array($g['entity'], array_column($config['starting_units'], 'id'), true), "$p/entity");
                    // same area validation as occupy
                    // no break
                case 'occupy':
                    $a = $g['area'];
                    $ensure($inside($a) && $a['x'] + $a['width'] <= $config['columns'] && $a['y'] + $a['height'] <= $config['rows'], "$p/area");
                    break;
                default:
                    break;
            }
        }
        $visiting = $seen = [];
        $visit = static function (string $key) use (&$visit, &$visiting, &$seen, $refs, $goals, $where, $ensure): void {
            $ensure(isset($goals[$key]) && !isset($visiting[$key]), "$where/goals/$key");
            if (isset($seen[$key])) {
                return;
            }
            $visiting[$key] = true;
            foreach ($refs[$key] ?? [] as $child) {
                $visit($child);
            }
            unset($visiting[$key]);
            $seen[$key] = true;
        };
        foreach (array_keys($goals) as $key) {
            $visit((string) $key);
        }
        foreach ($triggers as $key => $t) {
            $p = "$where/triggers/$key";
            $ensure($t['at'] <= $config['duration_ticks'] && !in_array($key, ['constructor', 'prototype'], true), "$p/at");
            $ensure(!isset($t['condition']) || isset($goals[$t['condition']]), "$p/condition");
            $ensure($t['max'] === 1 || isset($t['repeat']) && $t['repeat'] <= $config['duration_ticks'], "$p/repeat");
            $action = $t['action'];
            if ($action['kind'] === 'reinforce') {
                $ensure(isset($units[$action['type']]) && $inside($action['at']), "$p/action");
            } elseif ($action['kind'] === 'grant') {
                $ensure(isset($resources[$action['resource']]) && $action['amount'] <= $resources[$action['resource']]['capacity'], "$p/action");
            } elseif ($action['kind'] === 'hazard') {
                $a = $action['area'];
                $ensure($inside($a) && $a['x'] + $a['width'] <= $config['columns'] && $a['y'] + $a['height'] <= $config['rows'], "$p/action/area");
                $length = $action['warning_ticks'] + $action['duration'];
                $ensure($t['at'] + $length <= $config['duration_ticks'] && ($t['max'] === 1 || $t['repeat'] > $length), "$p/action/duration");
                $ensure(trim($action['active_label']) !== '' && trim($action['clear_label']) !== '', "$p/action/active_label");
                $ensure(match ($action['hazard']) {
                    'weather' => $action['power'] <= 90 && !isset($action['interval_ticks']),
                    'fire' => isset($action['interval_ticks']) && $action['interval_ticks'] <= $action['duration'],
                    'outage' => $action['power'] === 1 && !isset($action['interval_ticks']),
                    default => false,
                }, "$p/action/power");
            } elseif ($action['kind'] === 'block') {
                $cells = [];
                foreach ($action['cells'] as $cell) {
                    $cellKey = $cell['x'] . ':' . $cell['y'];
                    $ensure($inside($cell) && !isset($cells[$cellKey]), "$p/action/cells");
                    $cells[$cellKey] = true;
                }
            }
        }
    }
}
