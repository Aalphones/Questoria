<?php

declare(strict_types=1);

namespace App\Services;

use App\Authoring\ClimbRules;
use App\Authoring\DataPools;
use App\Authoring\EconomyCatalog;
use App\Authoring\MissionRewards;
use App\Authoring\RunnerRules;
use App\Authoring\WorldTypeRules;
use App\Exceptions\ApiException;

final readonly class ContentReader
{
    // Pakete teilen die Art reward mit dem bisherigen Kartenereignis.
    private const NOT_EVENTS = [
        'world', 'galaxy_entry', 'arc_overview', 'area', 'mission', 'cards',
        'world_bible', 'story_arc', 'story_fact', 'generator_preset',
        ...EconomyCatalog::KINDS, DataPools::KIND,
    ];

    public function __construct(private ContentSource $source)
    {
    }

    public function manifest(): array
    {
        $manifest = $this->source->manifest();
        unset($manifest['draft_id'], $manifest['revision'], $manifest['validation_hash']);

        return $manifest;
    }

    private function objects(): array
    {
        $manifest = $this->source->manifest();
        $bytes = $this->source->read('content.json', $manifest['content_hash']);

        return json_decode($bytes, true, flags: JSON_THROW_ON_ERROR);
    }

    /** @return array{0: string, 1: string} Inhalt und Medientyp */
    public function asset(string $file): array
    {
        $digest = $this->source->manifest()['asset_hashes'][$file] ?? null;
        if ($digest === null) {
            return $this->source instanceof ReleaseSource
                ? $this->source->sharedAsset($file)
                : throw new ApiException(404, 'Nicht gefunden');
        }
        $mime = $this->source->mime($file, $digest);

        return [$this->source->read($file, $digest), $mime === 'audio/x-wav' ? 'audio/wav' : $mime];
    }

    public function world(): array
    {
        $world = $this->source->manifest()['world_id'];
        $objects = $this->objects();
        $result = $objects["world/$world"]['definition'] ?? throw new ApiException(404, 'Nicht gefunden');
        $result = array_intersect_key($result, array_flip([
            'theme_id', 'title', 'subject', 'difficulty_levels', 'arc_overview', 'maps', 'achievements',
            'schema_version', 'base_id', 'progression_id', 'look', 'music_asset_id', 'sounds',
            'world_type', 'single_game', 'hero_rpg', 'spoken_everything',
        ]));
        if (WorldTypeRules::type($result) === WorldTypeRules::SINGLE_GAME) {
            // Leere Lesesicht für gemeinsame Auswertungen, keine Autoren-Platzhalter.
            $result['arc_overview'] = ['title' => $result['title'], 'tiles' => [], 'stages' => [], 'routes' => []];
            $result['difficulty_levels'] ??= [['id' => 'standard', 'label' => 'Standard']];
        }
        $result['maps'] = array_map(self::forPlayers(...), $result['maps'] ?? []);
        $result['cards'] = self::forPlayers($objects["cards/$world"]['definition'] ?? []);
        if (WorldTypeRules::type($result) === WorldTypeRules::HERO_RPG && isset($result['hero_rpg'])) {
            $result['hero_rpg']['rosterUnlocked'] = self::rosterUnlockMission($result, $objects, $result['hero_rpg']);
        }
        if (($result['schema_version'] ?? 1) === 2) {
            $result['economy'] = self::economy($objects);
        }

        return $result;
    }

    /** Die Pflichtmission am referenzierten Knoten schaltet den Kader frei; der Spieler leitet daraus seinen Stand ab. */
    private static function rosterUnlockMission(array $world, array $objects, array $config): ?string
    {
        $after = $config['campaign_policy']['roster_after_node'] ?? null;
        if (!is_array($after)) {
            return null;
        }
        $maps = $world['maps'] ?? [];
        foreach ($objects as $object) {
            if (($object['kind'] ?? '') === 'area') {
                $maps[] = $object['definition'];
            }
        }
        foreach ($maps as $map) {
            if (($map['id'] ?? null) !== ($after['map_id'] ?? null)) {
                continue;
            }
            foreach ($map['nodes'] ?? [] as $node) {
                if (($node['id'] ?? null) === ($after['node_id'] ?? null)) {
                    return is_string($node['episode_ref'] ?? null) ? $node['episode_ref'] : null;
                }
            }
        }

        return null;
    }

    private static function economy(array $objects): array
    {
        $fields = [
            'resource' => ['capacity'],
            'item' => ['description', 'description_audio_path', 'power', 'costs'],
            'medal' => ['rarity'],
            'blueprint' => ['building_id', 'level', 'description', 'costs', 'requires'],
            'building' => ['category', 'description', 'description_audio_path', 'needs_road', 'needs_water', 'style', 'tall', 'legendary', 'width', 'height', 'max_count', 'levels', 'opens'],
            'base' => ['columns', 'rows', 'hq_building_id', 'hq_x', 'hq_y', 'starting_resources', 'starting_blueprint_ids', 'atelier_asset_id', 'city'],
            // required_path bleibt privat, Übergänge braucht der Browser für Altprofile.
            'progression' => ['areas', 'missions', 'transitions'],
            'mission' => ['objectives', 'first_clear_reward_ids', 'repeat_reward_ids', 'second_trophy_reward_ids', 'third_trophy_reward_ids','star_mode', 'optional', 'collectible', 'celebration', 'discovery', 'encounter'],
            'motion' => ['tags','duration_ms','delay_ms','iterations','direction','easing','tracks'],
            'animation' => ['frames', 'still_asset_id', 'sound_asset_id', 'description', 'description_audio_path'],
            'reward' => ['resources', 'items', 'blueprint_ids', 'medal_ids', 'card_ids', 'image_asset_id', 'feedback_asset_id'],
        ];
        $levels = [];
        foreach ($objects as ['kind' => $kind, 'id' => $id, 'definition' => $row]) {
            if ($kind === ClimbRules::TYPE) {
                $levels[$kind][$id] = $row;
            }
        }
        $result = [];
        foreach ($objects as ['kind' => $kind, 'id' => $id, 'definition' => $row]) {
            if (!isset($fields[$kind]) || isset($row['deprecated'])) {
                continue;
            }
            if ($kind === 'reward') {
                if (!isset($row['package'])) {
                    continue;
                }
                $row = $row['package'];
            }
            $allowed = [...$fields[$kind], 'id', 'name', 'names', 'icon_asset_id'];
            $result[$kind][$id] = array_intersect_key($row, array_flip($allowed));
            if ($kind === 'progression') {
                // Wie viele Gebäude je Art der Weg braucht. Der Browser lässt sie nicht abreißen.
                $result[$kind][$id]['required_buildings'] = (object) array_count_values(array_column($row['required_path'] ?? [], 'build'));
            }
            if ($kind === 'mission') {
                $result[$kind][$id]['eventCount'] = count($row['events']);
                // Nur die Typen: daraus wählt die Karte das Symbol des Knotens.
                $result[$kind][$id]['eventTypes'] = array_column($row['events'], 'type');
                $battles = array_filter($row['events'], static fn (array $event): bool => $event['type'] === 'squad_battle');
                if ($battles) {
                    $result[$kind][$id]['heroBattles'] = (object) array_map(static fn (array $event): array => $event['config'], $battles);
                }
                $hills = array_filter($row['events'], static fn (array $event): bool => $event['type'] === 'hill_climb');
                if ($hills) {
                    $result[$kind][$id]['hillClimbs'] = (object) array_map(static fn (array $event): array => $event['config'], $hills);
                }
                $strategies = array_filter($row['events'], static fn (array $event): bool => $event['type'] === 'strategy_simulation');
                if ($strategies) {
                    $result[$kind][$id]['strategies'] = (object) array_map(static fn (array $event): array => $event['config'], $strategies);
                }
                $workshops = array_filter($row['events'], static fn (array $event): bool => $event['type'] === 'assembly_composer'
                    && isset($event['config']['store_slot']));
                if ($workshops) {
                    $result[$kind][$id]['assemblyProjects'] = (object) array_map(static function (array $event): array {
                        $config = $event['config'];
                        unset($config['restore'], $config['restore_slot'], $config['question_audio_path'], $config['audio_path']);
                        return $config;
                    }, $workshops);
                }
                // Vergabestellen nach Schritt. Der Browser prüft jede Vormerkung dagegen.
                $result[$kind][$id]['awards'] = (object) array_filter(array_map(
                    static fn (array $event): mixed => $event['type'] === 'reward' ? self::award($event['config']) : null,
                    $row['events'],
                ), static fn (mixed $award): bool => $award !== null);
                $presentations = array_filter(array_map(
                    static fn (array $event): mixed => $event['type'] === 'reward' ? ($event['config']['presentation'] ?? null) : null,
                    $row['events'],
                ), static fn (mixed $style): bool => in_array($style, ['chest', 'booster', 'spotlight'], true));
                if ($presentations) {
                    $result[$kind][$id]['rewardPresentations'] = (object) $presentations;
                }
                $climbs = array_filter($row['events'], static fn (array $event): bool => $event['type'] === ClimbRules::TYPE);
                $result[$kind][$id]['climbs'] = (object) array_map(static function (array $event) use ($levels): array {
                    $rule = ClimbRules::rule($event, $levels);

                    return ['loot' => (object) $rule['loot'], 'finds' => (object) $rule['finds']] + $rule;
                }, $climbs);
                $runners = array_filter($row['events'], static fn (array $event): bool => $event['type'] === 'runner');
                if ($runners) {
                    $result[$kind][$id]['runnerLoot'] = (object) array_map(
                        static fn (array $event): array => RunnerRules::loot($event['config']),
                        $runners,
                    );
                }
                $result[$kind][$id]['isRated'] = MissionRewards::isRated($row, $levels);
            }
        }
        foreach ($fields as $kind => $_) {
            $result[$kind] = (object) ($result[$kind] ?? []);
        }
        return $result;
    }

    /**
     * Was ein Schritt vergibt: nackte Karten-ID, Verweis auf einen Wert des Laufs, festes Paket oder Auswahl.
     * Der Browser prüft jede Vormerkung gegen genau diese Form.
     */
    private static function award(array $config): string|array|null
    {
        if (isset($config['card_id'])) {
            return $config['card_id'];
        }
        if (isset($config['reward_id'])) {
            return is_string($config['reward_id'])
                ? ['kind' => 'reward', 'id' => $config['reward_id']]
                : $config['reward_id'] + ['kind' => 'reward'];
        }
        if (isset($config['choice'])) {
            return ['choice' => array_intersect_key($config['choice'], array_flip(['card_ids', 'reward_ids', 'pick', 'exclude_owned']))];
        }

        return null;
    }

    public function episode(string $id): array
    {
        $mission = $this->objects()["mission/$id"]['definition'] ?? throw new ApiException(404, 'Nicht gefunden');

        return array_intersect_key($mission, array_flip([
            'episode_id', 'active_map_id', 'node_id', 'background', 'events',
            'objectives', 'first_clear_reward_ids', 'repeat_reward_ids', 'data_pool_ids', 'rounds', 'music_asset_id',
        ]));
    }

    /** Einmal je Release für alle Missionen, die den Pool nennen. Der Name bleibt Autorenwissen. */
    public function dataPool(string $id): array
    {
        $pool = $this->objects()[DataPools::KIND . "/$id"]['definition'] ?? throw new ApiException(404, 'Nicht gefunden');

        return array_intersect_key($pool, array_flip(['id', 'entries']));
    }

    public function event(string $id): array
    {
        foreach ($this->objects() as $object) {
            if (!in_array($object['kind'], self::NOT_EVENTS, true)
                && ($object['kind'] !== 'reward' || (isset($object['definition']['config']) && !isset($object['definition']['package'])))
                && $object['id'] === $id && ($object['definition']['event_id'] ?? null) === $id) {
                return self::forPlayers($object['definition']);
            }
        }

        throw new ApiException(404, 'Nicht gefunden');
    }

    // Autorenwissen (Kanon, Story-Bögen, Fakten) und der Ablösemarker verlassen das Paket nie.
    private static function forPlayers(array $definition): array
    {
        unset($definition['deprecated']);

        return $definition;
    }
}
