<?php

declare(strict_types=1);

namespace App\Authoring;

final class DraftGraph
{
    /** Lernstufen und Karten für die Missionsprüfung in Entwurf und Release. */
    public static function missionContext(array $objects, string $world): array
    {
        return [
            VariantRules::unique($objects['world'][$world]['difficulty_levels'], 'id', "/world/$world/difficulty_levels"),
            VariantRules::unique($objects['cards'][$world]['cards'] ?? [], 'id', "/cards/$world/cards"),
        ];
    }

    /** @param list<string> $legacy Missionen eines Ausgangsrelease ohne Basis, siehe ProgressionValidator */
    public static function check(array $objects, string $world, bool $full, array $legacy = []): array
    {
        $root = $objects['world'][$world] ?? throw new DraftError('missing_world', '/world');
        if ($root['theme_id'] !== $world) {
            throw new DraftError('wrong_world', "/world/$world/theme_id");
        }
        if (isset($objects['galaxy_entry'][$world]) && $objects['galaxy_entry'][$world]['id'] !== $world) {
            throw new DraftError('wrong_world', "/galaxy_entry/$world/id");
        }
        $base = "/world/$world";
        if (WorldTypeRules::type($root) === WorldTypeRules::SINGLE_GAME) {
            WorldTypeRules::single($objects, $world);
            $cards = VariantRules::unique($objects['cards'][$world]['cards'] ?? [], 'id', "/cards/$world/cards");
            VariantRules::unique($root['achievements'] ?? [], 'key', "$base/achievements");
            foreach ($root['achievements'] ?? [] as $i => $achievement) {
                if (isset($achievement['condition']['episode_id']) || isset($achievement['condition']['stage_id'])) {
                    throw new DraftError('wrong_world_type', "$base/achievements/$i/condition", hint: 'Single-Game-Welten haben keine Missionen oder Etappen.');
                }
            }
            $warnings = EconomyCatalog::check($objects, $world, [], $cards);
            $progress = ProgressionValidator::check($objects, $world, [], [], $full, $legacy);
            return [...$warnings, ...$progress['warnings']];
        }
        if (WorldTypeRules::type($root) === WorldTypeRules::HERO_RPG) {
            HeroRpgRules::check($objects, $world);
        }
        $gameStages = array_values(array_filter(array_column($root['difficulty_levels'], 'game_stage'), static fn ($value) => $value !== null));
        if ($gameStages !== []) {
            sort($gameStages);
            if ($gameStages !== [1, 2, 3]) {
                throw new DraftError('invalid_game_stage', "$base/difficulty_levels", hint: 'Die unabhängige Spielstufe braucht genau eine Variante je Stufe 1, 2 und 3.');
            }
        }
        [$levels, $cards] = self::missionContext($objects, $world);
        $maps = VariantRules::unique($root['maps'], 'id', "$base/maps");
        $paths = [];
        foreach ($root['maps'] as $i => $map) {
            $paths[$map['id']] = "$base/maps/$i";
        }
        // create_world ist einmalig. Separate Upserts ersetzen eingebettete Startwerte.
        foreach ($objects['area'] ?? [] as $id => $map) {
            $maps[$id] = $map;
            $paths[$id] = "/area/$id";
        }
        $arc = $objects['arc_overview'][$world] ?? $root['arc_overview'];
        $arcPath = isset($objects['arc_overview'][$world]) ? "/arc_overview/$world" : "$base/arc_overview";
        $stages = self::map($arc, $arcPath, true, $full);
        foreach ($arc['stages'] as $i => $stage) {
            if (!isset($maps[$stage['map_id']])) {
                throw new DraftError('missing_area', "$arcPath/stages/$i/map_id");
            }
        }
        $missions = $objects['mission'] ?? [];
        $packages = array_filter($objects['reward'] ?? [], static fn (array $row): bool => isset($row['package']));
        $visited = [];
        foreach ($maps as $id => $map) {
            $path = $paths[$id];
            self::map($map, $path, false, $full);
            // Abgelöste Gebiete stehen bewusst außerhalb der Etappenübersicht.
            if ($full && !isset($stages[$id]) && !isset($map[StoryCanon::DEPRECATED])) {
                throw new DraftError('unreachable_area', "$path/id");
            }
            foreach ($map['nodes'] as $i => $node) {
                if (!isset($node['episode_ref'])) {
                    continue;
                }
                $ref = $node['episode_ref'];
                $pointer = "$path/nodes/$i/episode_ref";
                $mission = $missions[$ref] ?? throw new DraftError('missing_mission', $pointer);
                if (isset($visited[$ref])) {
                    throw new DraftError('prerequisite_cycle', $pointer);
                }
                if ($mission['active_map_id'] !== $map['id']) {
                    throw new DraftError('wrong_area', "/mission/$ref/active_map_id");
                }
                if ($mission['node_id'] !== $node['id']) {
                    throw new DraftError('wrong_node', "/mission/$ref/node_id");
                }
                $visited[$ref] = true;
            }
        }
        if ($full) {
            foreach ($maps as $id => $map) {
                self::nodeKinds($map['nodes'], $missions, $paths[$id]);
            }
        }
        foreach ($missions as $id => $mission) {
            if (!isset($visited[$id]) && !isset($mission[StoryCanon::DEPRECATED])) {
                $field = isset($maps[$mission['active_map_id']]) ? 'node_id' : 'active_map_id';
                throw new DraftError('unreachable_mission', "/mission/$id/$field");
            }
            foreach ($mission['events'] as $i => $event) {
                $path = "/mission/$id/events/$i/config";
                $config = $event['config'];
                if (isset($config['ref']) && !isset($objects[$event['type']][$config['ref']])) {
                    throw new DraftError('missing_event', "$path/ref");
                }
                if ($event['type'] === 'card_duel') {
                    foreach ($config['cards'] ?? [] as $cardIndex => $card) {
                        if (isset($card['unlock_item_id']) && !isset($objects['item'][$card['unlock_item_id']])) {
                            throw new DraftError('missing_item', "$path/cards/$cardIndex/unlock_item_id");
                        }
                    }
                }
                if ($event['type'] === 'reward') {
                    AwardRules::check($config, $path, $cards, $packages);
                }
            }
        }
        foreach ($objects['reward'] ?? [] as $id => $reward) {
            $card = $reward['config']['card_id'] ?? null;
            if ($card !== null && !isset($cards[$card])) {
                throw new DraftError('missing_card', "/reward/$id/config/card_id");
            }
        }
        $warnings = [];
        $reach = [];
        if (isset($root['schema_version'])) {
            $warnings = [...EconomyCatalog::check($objects, $world, $maps, $cards), ...self::dynamics($objects)];
            $progress = ProgressionValidator::check($objects, $world, $maps, $arc, $full, $legacy);
            array_push($warnings, ...$progress['warnings']);
            $reach = $progress['reach'];
            array_push($warnings, ...MissionRewards::check($objects, $world, $maps, $cards, $full));
        }
        array_push($warnings, ...StoryCanon::check($objects, $world, $maps, $missions, $reach));
        VariantRules::unique($root['achievements'] ?? [], 'key', "$base/achievements");
        foreach ($root['achievements'] ?? [] as $i => $achievement) {
            $condition = $achievement['condition'];
            $path = "$base/achievements/$i/condition";
            if (isset($condition['episode_id']) && !isset($missions[$condition['episode_id']])) {
                throw new DraftError('missing_mission', "$path/episode_id");
            }
            if (isset($condition['stage_id']) && !isset($stages[$condition['stage_id']])) {
                throw new DraftError('missing_stage', "$path/stage_id");
            }
        }
        foreach ($objects as $kind => $rows) {
            foreach ($rows as $id => $row) {
                if (!isset($row['variants'])) {
                    continue;
                }
                $path = "/$kind/$id/variants";
                foreach ($row['variants'] as $level => $variant) {
                    if (!isset($levels[$level])) {
                        throw new DraftError('unknown_level', "$path/$level");
                    }
                    if ($full) {
                        VariantRules::check($kind, $variant, "$path/$level", $root['schema_version'] ?? 1);
                    }
                }
                foreach (array_diff_key($levels, $row['variants']) as $level => $_) {
                    $warnings[] = ['code' => 'first_variant_fallback', 'path' => "$path/$level"];
                }
            }
        }
        if ($full && isset($root['schema_version'])) {
            foreach ($missions as $id => $mission) {
                array_push($warnings, ...MissionFlow::check($mission, "/mission/$id", $objects, array_keys($levels), $cards));
            }
        }
        return $warnings;
    }

    /** @return list<array> Warnungen */
    private static function dynamics(array $objects): array
    {
        $warnings = [];
        foreach ($objects['mission'] ?? [] as $id => $mission) {
            DataPools::unique($mission['data_pool_ids'] ?? [], "/mission/$id/data_pool_ids", 'Jeden Pool nur einmal nennen.');
            $steps = [];
            foreach ($mission['events'] as $index => $event) {
                if (!isset($event['config']['ref']) && in_array($event['type'], [...RoundRules::SCORABLE, 'gesture', 'interaction_scene', 'dress_up', 'assembly_composer', 'storybook', 'squad_battle', 'card_duel', 'lane_tower', 'strategy_simulation', 'runner', 'micro_rally', 'hill_climb', 'grid_puzzle'], true)) {
                    VariantRules::check($event['type'], $event['config'], "/mission/$id/events/$index/config", 2);
                }
                if ($event['type'] === 'hill_climb' && ($event['config']['mode'] ?? 'distance') === 'endless') {
                    throw new DraftError('invalid_value', "/mission/$id/events/$index/config/mode", hint: 'Endlose Bergfahrt bitte als Single-Game-Welt verwenden.');
                }
                $steps["/mission/$id/events/$index"] = $event;
            }
            RoundRules::check($mission, "/mission/$id", $objects);
            array_push($warnings, ...ClimbRules::mission($mission, $objects, "/mission/$id"));
            DataFlow::check($steps, $objects, $mission['data_pool_ids'] ?? [], $mission['rounds'] ?? null);
        }
        SquadRules::catalogs($objects);
        AssemblyRules::projects($objects['mission'] ?? []);
        // Eigenständige Dialoge haben keinen Missionskontext, aus dem sie lesen könnten.
        foreach ($objects['dialog'] ?? [] as $id => $dialog) {
            DataFlow::check(["/dialog/$id" => $dialog]);
        }

        // Dasselbe Level kann in mehreren Missionen stehen.
        return array_values(array_unique($warnings, SORT_REGULAR));
    }

    /** Belohnungsknoten sind freiwillige Geschenke, der Boss schließt den Hauptweg eines Gebiets ab. */
    private static function nodeKinds(array $nodes, array $missions, string $path): void
    {
        $boss = null;
        $lastMain = null;
        foreach ($nodes as $i => $node) {
            $mission = $missions[$node['episode_ref'] ?? ''] ?? null;
            $kind = $node['kind'] ?? 'level';
            $pointer = "$path/nodes/$i/kind";
            if ($mission !== null && !($mission['optional'] ?? false)) {
                $lastMain = $i;
            }
            if ($kind === 'reward') {
                $types = array_unique(array_column($mission['events'] ?? [], 'type'));
                if ($types !== ['reward'] || !($mission['optional'] ?? false)) {
                    throw new DraftError('invalid_reward_node', $pointer, hint: 'Ein Belohnungsknoten braucht eine Mission nur aus reward-Schritten mit optional: true.');
                }
            }
            if ($kind === 'boss') {
                if ($boss !== null) {
                    throw new DraftError('second_boss', $pointer, hint: 'Je Gebiet gibt es höchstens einen Boss.');
                }
                $boss = $i;
            }
        }
        if ($boss !== null && $boss !== $lastMain) {
            throw new DraftError('boss_not_last', "$path/nodes/$boss/kind", hint: 'Der Boss ist die letzte Hauptmission des Gebiets: nicht optional und hinter allen anderen Hauptmissionen.');
        }
    }

    private static function map(array $map, string $path, bool $overview, bool $full): array
    {
        $tiles = VariantRules::unique($map['tiles'], 'id', "$path/tiles");
        $order = array_flip(array_column($tiles, 'id'));
        $list = $overview ? 'stages' : 'nodes';
        $points = VariantRules::unique($map[$list], $overview ? 'map_id' : 'id', "$path/$list");
        $previous = -1;
        foreach ($map[$list] as $i => $point) {
            $pointer = "$path/$list/$i/tile_id";
            $index = $order[$point['tile_id']] ?? throw new DraftError('missing_tile', $pointer);
            // Die nächste Kachel wartet auf alle Missionen der vorherigen. Hinweise sind immer erledigt.
            if ($full && ($overview || isset($point['episode_ref']))) {
                if ($index < $previous) {
                    throw new DraftError('prerequisite_cycle', $pointer);
                }
                $previous = $index;
            }
        }
        foreach ($map['routes'] ?? [] as $i => $pair) {
            foreach ($pair as $j => $id) {
                if (!isset($points[$id])) {
                    throw new DraftError('missing_point', "$path/routes/$i/$j");
                }
            }
        }
        return $points;
    }
}
