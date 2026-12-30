<?php

declare(strict_types=1);

namespace App\Authoring;

final class EconomyCatalog
{
    public const KINDS = ['resource', 'item', 'medal', 'blueprint', 'building', 'base', 'progression', 'animation', 'motion'];

    /** Gemeinsame Fremdschlüssel für Batch-Aliase, Diff und Graph. */
    public static function reference(string|int $key, string $list): ?string
    {
        return match ($list) {
            'first_clear_reward_ids', 'repeat_reward_ids', 'second_trophy_reward_ids', 'third_trophy_reward_ids',
            'reward_ids' => 'reward',
            'starting_blueprint_ids', 'blueprint_ids' => 'blueprint',
            'card_ids' => 'card',
            'medal_ids' => 'medal',
            'data_pool_ids' => DataPools::KIND,
            'episode_ids' => 'mission',
            'celebration' => 'animation',
            'loot' => 'resource',
            'names' => null,
            default => match ($key) {
                'base_id' => 'base',
                'progression_id' => 'progression',
                'building_id', 'hq_building_id', 'build', 'restore' => 'building',
                'resource_id', 'train_resource_id', 'rank_resource_id' => 'resource',
                'item_id', 'fragment_item_id', 'rank_item_id', 'unlock_item_id', 'item_owned', 'repair' => 'item',
                'reward_id' => 'reward',
                'blueprint_owned', 'idea' => 'blueprint',
                'mission', 'mission_completed', 'episode_id' => 'mission',
                'area_id' => 'area',
                'card_id' => 'card',
                'medal_id' => 'medal',
                'animation_id' => 'animation',
                'motion_id' => 'motion',
                default => null,
            },
        };
    }

    /** @return list<array{code: string, path: string, hint: string}> Warnungen */
    public static function check(array $objects, string $world, array $maps, array $cards): array
    {
        MotionRules::catalog($objects, $world);
        $root = $objects['world'][$world];
        $targets = $objects;
        $targets['area'] = $maps;
        $targets['card'] = $cards;
        $targets['reward'] = array_filter($objects['reward'] ?? [], static fn ($row) => isset($row['package']));
        foreach (['base', 'progression'] as $kind) {
            $field = $kind . '_id';
            if (isset($root[$field]) || isset($objects[$kind])) {
                if (($root[$field] ?? null) !== $world || !isset($objects[$kind][$world])) {
                    throw new DraftError('missing_' . $kind, "/world/$world/$field", hint: "Welt-ID und $kind mit derselben ID angeben.");
                }
            }
        }
        foreach ([...self::KINDS, 'reward', 'mission'] as $kind) {
            foreach ($objects[$kind] ?? [] as $id => $row) {
                $path = "/$kind/$id";
                if ($kind === 'mission') {
                    self::climbs($row['events'], $objects, $targets, "$path/events");
                    foreach ($row['objectives'] ?? [] as $index => $goal) {
                        self::goal($goal, $row, $objects, "$path/objectives/$index");
                    }
                    unset($row['episode_id'], $row['events']);
                }
                self::resolve($row, $targets, $path);
            }
        }
        self::climbs(array_map(
            static fn (string|int $id): array => ['type' => ClimbRules::TYPE, 'config' => ['ref' => $id]],
            array_keys($objects[ClimbRules::TYPE] ?? []),
        ), $objects, $targets, '');
        foreach ($objects[DataPools::KIND] ?? [] as $id => $pool) {
            foreach (DataPools::contents($pool, "/data_pool/$id") as $reference) {
                self::known($targets, $reference['kind'], $reference['id'], $reference['path']);
            }
        }
        foreach ($objects['building'] ?? [] as $id => $building) {
            foreach ($building['levels'] as $i => $level) {
                if ($level['level'] !== $i + 1) {
                    throw new DraftError('invalid_level', "/building/$id/levels/$i/level", hint: 'Stufen ab 1 lückenlos nummerieren.');
                }
            }
        }
        $base = $objects['base'][$world] ?? null;
        foreach ($objects['item'] ?? [] as $id => $item) {
            if (isset($item['power']) && !isset($item['costs'])) {
                throw new DraftError('power_without_costs', "/item/$id/power", hint: 'Eine Kraft entsteht durch Flicken. costs mit mindestens einem Rohstoff angeben.');
            }
            if (isset($item['costs']) && $base === null) {
                throw new DraftError('power_without_base', "/item/$id/" . (isset($item['power']) ? 'power' : 'costs'), hint: 'Geflickt wird im Atelier der Basis. Der Welt base und progression geben.');
            }
        }
        if ($base !== null) {
            $hq = $objects['building'][$base['hq_building_id']];
            if ($base['hq_x'] + $hq['width'] > $base['columns'] || $base['hq_y'] + $hq['height'] > $base['rows']) {
                throw new DraftError('invalid_position', "/base/$world/hq_building_id", hint: 'HQ vollständig im Raster platzieren.');
            }
            CityRules::waterAccess($hq, CityRules::footprint($hq, $base['hq_x'], $base['hq_y']), $base['city']['water'] ?? [], "/base/$world/hq_x");
        }

        return CityRules::check($objects, $world);
    }

    /** Rohstoffe, die Kletterlevel hergeben. */
    private static function climbs(array $events, array $objects, array $targets, string $path): void
    {
        foreach ($events as $step => $event) {
            if ($event['type'] === 'runner') {
                $config = $event['config'];
                $groups = isset($config['course']) ? array_map(static fn (array $chunk): array => $chunk['rows'], $config['course']['chunks']) : [$config['rows']];
                foreach ($groups as $group => $rows) {
                    $base = isset($config['course']) ? "$path/$step/config/course/chunks/$group/rows" : "$path/$step/config/rows";
                    foreach ($rows as $i => $row) {
                        foreach ($row['pieces'] as $j => $piece) {
                            if (isset($piece['resource_id'])) {
                                self::known($targets, 'resource', $piece['resource_id'], "$base/$i/pieces/$j/resource_id");
                            }
                        }
                    }
                }
                continue;
            }
            if ($event['type'] !== ClimbRules::TYPE) {
                continue;
            }
            foreach (DataFlow::configs($event, $objects, "$path/$step") as $base => $config) {
                self::resolve($config['loot'] ?? [], $targets, "$base/loot", 'loot');
            }
        }
    }

    /** Ein unerreichbares Ziel macht die Mission unlösbar. */
    private static function goal(array $goal, array $mission, array $objects, string $path): void
    {
        if ($goal['type'] === 'collected_at_least') {
            $isFound = array_any($mission['events'], static fn (array $event): bool => $event['type'] === ClimbRules::TYPE
                && isset(ClimbRules::rule($event, $objects)['loot'][$goal['id']])
                || ($event['type'] === 'runner' && RunnerRules::yield($event['config'], $goal['id']) > 0));
            if (!$isFound) {
                throw new DraftError('unreachable_goal', "$path/id", hint: 'Kein Kletter- oder Runnerlevel dieser Mission gibt diesen Rohstoff her.');
            }
        }
        if ($goal['type'] !== 'correct') {
            return;
        }
        $step = $goal['step'];
        $event = $mission['events'][$step] ?? throw new DraftError('missing_step', "$path/step", hint: 'Schritte in Spielreihenfolge ab 0 zählen.');
        if (!RoundRules::isScored($event, $objects)) {
            throw new DraftError('unreachable_goal', "$path/step", hint: "{$event['type']} wird hier nicht bewertet. Eine Aufgabe nennen.");
        }
        $rounds = $mission['rounds'] ?? null;
        $count = $rounds && $step >= $rounds['start'] && $step <= $rounds['end'] ? $rounds['count'] : 1;
        if ($count !== 'free' && ($goal['round'] ?? 0) >= $count) {
            throw new DraftError('unreachable_goal', "$path/round", hint: "Der Schritt läuft $count-mal. Runden ab 0 zählen.");
        }
    }

    private static function resolve(array $row, array $targets, string $path, string $list = ''): void
    {
        foreach ($row as $key => $value) {
            if (is_array($value)) {
                if (in_array($key, ['starting_resources', 'resources', 'costs', 'cost_step', 'storage_bonus'], true)) {
                    VariantRules::unique($value, 'resource_id', "$path/$key");
                } elseif ($key === 'items') {
                    VariantRules::unique($value, 'item_id', "$path/$key");
                }
                self::resolve($value, $targets, "$path/$key", (string) $key);
                continue;
            }
            $kind = self::reference($key, $list);
            if ($kind !== null) {
                self::known($targets, $kind, $value, "$path/$key");
            }
        }
    }

    private static function known(array $targets, string $kind, string|int $id, string $path): void
    {
        if (!isset($targets[$kind][$id])) {
            throw new DraftError('missing_' . $kind, $path, hint: "Vorhandene ID der Art $kind aus dieser Welt einsetzen.");
        }
    }
}
