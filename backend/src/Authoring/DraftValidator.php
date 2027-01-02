<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Scopes;
use App\Database\Connection;
use DomainException;

final readonly class DraftValidator
{
    public function __construct(private Access $access)
    {
    }

    public function validate(string $draft, int $revision, string $level, bool $detailed = true): array
    {
        $report = $this->inspect($draft, $revision, $level)['report'];
        return $detailed ? $report : array_intersect_key($report, array_fill_keys(['revision', 'level', 'hash', 'blockers', 'warnings'], true));
    }

    public function inspect(string $draft, int $revision, string $level): array
    {
        $this->access->requireScope(Scopes::READ);
        if (!in_array($level, ['fast', 'full'], true)) {
            throw new DraftError('invalid_level', '/level');
        }
        $query = Connection::pdo()->prepare('SELECT world_id, revision, base_release_id FROM drafts WHERE draft_id = ? AND created_by = ?');
        $params = [$draft, $this->access->accountId];
        $query->execute($params);
        $row = $query->fetch() ?: throw new DomainException('not_found');
        $world = $row['world_id'];
        $context = ['draft_id' => $draft];
        $objects = (new DraftReader($this->access))->snapshot($world, $context);
        $version = 1;
        $definitions = $blockers = $warnings = $media = [];
        $steps = array_fill_keys(['schema', 'references', 'progression', 'required_path', 'media'], 'skipped');
        // Separate Karten ersetzen die eingebetteten Startwerte auch im exportierten Weltobjekt.
        if (isset($objects["world/$world"])) {
            $root = $objects["world/$world"]['definition'];
            try {
                $version = DefinitionSchema::version($root, "/world/$world");
            } catch (DraftError $error) {
                $blockers[] = self::issue($error->getMessage(), $error->path);
            }
            if (WorldTypeRules::type($root) !== WorldTypeRules::SINGLE_GAME) {
                $maps = array_column($root['maps'], null, 'id');
                if (count($maps) === count($root['maps'])) {
                    foreach ($objects as $item) {
                        if ($item['kind'] === 'area') {
                            $maps[$item['id']] = $item['definition'];
                        }
                    }
                    $root['maps'] = array_values($maps);
                }
                $root['arc_overview'] = $objects["arc_overview/$world"]['definition'] ?? $root['arc_overview'];
            }
            $objects["world/$world"]['definition'] = $root;
        }
        foreach ($objects as $key => $object) {
            try {
                DefinitionSchema::check(
                    $object['kind'],
                    StoryCanon::withoutMarker($object['definition'], "/$key"),
                    "/$key",
                    $version,
                );
                $definitions[$object['kind']][$object['id']] = $object['definition'];
                if ($object['kind'] === 'world' && isset($object['definition']['presentation'])) {
                    PresentationRules::world($object['definition'], "/$key");
                }
                if ($object['kind'] === 'world' && isset($object['definition']['look'])) {
                    foreach (LookRules::check($object['definition']['look'], "/$key/look") as $error) {
                        $blockers[] = self::issue($error->getMessage(), $error->path, $error->hint);
                    }
                }
            } catch (DraftError $error) {
                $blockers[] = self::issue($error->getMessage(), $error->path, $error->hint);
            }
        }
        $presentationDefinitions = [];
        if (isset($objects["world/$world"]['definition']['presentation'])) {
            try {
                $presentationDefinitions = PresentationRules::definitions($objects["world/$world"]['definition']);
            } catch (DraftError) {
                // Der Schema-Blocker zur Weltdefinition nennt bereits den Pfad.
            }
        }
        foreach ($objects as $key => $object) {
            if ($object['kind'] !== 'mission') {
                continue;
            }
            foreach ($object['definition']['events'] ?? [] as $eventIndex => $event) {
                if (!is_array($event['config'] ?? null)) {
                    continue;
                }
                try {
                    PresentationRules::config((string) ($event['type'] ?? ''), $event['config'], "/$key/events/$eventIndex/config", $presentationDefinitions);
                } catch (DraftError $error) {
                    $blockers[] = self::issue($error->getMessage(), $error->path, $error->hint);
                }
            }
        }
        $full = $level === 'full';
        $steps['schema'] = $blockers ? 'failed' : 'passed';
        if (!$blockers) {
            try {
                $warnings = DraftGraph::check($definitions, $world, $full, $this->legacyMissions($world, $row['base_release_id']));
                if ($full && ($definitions['world'][$world]['spoken_everything'] ?? false) === true) {
                    SpokenEverything::check($definitions);
                    array_push($warnings, ...SpokenEverything::instructionWarnings($definitions));
                }
                StoryCanon::deprecatedReferences($objects);
                $steps['references'] = 'passed';
                if ($full) {
                    if (PlatformerPresentationRules::present($definitions)) {
                        foreach (PlatformerPresentationRules::draft($definitions, $this->platformerBase($world, $row['base_release_id']), $world) as $error) {
                            $blockers[] = self::issue($error->getMessage(), $error->path, $error->hint);
                        }
                    }
                    foreach ($definitions[DataPools::KIND] ?? [] as $id => $pool) {
                        array_push($warnings, ...TaskChecks::check($pool, "/data_pool/$id", false));
                    }
                    try {
                        array_push($warnings, ...VisualReadiness::check($definitions));
                    } catch (\Throwable) {
                        // The visual inventory is advisory, never a release gate or an aesthetic certification.
                        $warnings[] = ['code' => 'visual_check_unavailable', 'path' => '/', 'message' => 'Grafische Ersatzdarstellungen konnten nicht vollständig geprüft werden.'];
                    }
                    try {
                        ProgressionValidator::release($objects, $world);
                    } catch (DraftError $error) {
                        // Nur ein Hinweis: Vorschau und Beiträge gehen auch ohne Stadtbeitrag.
                        $warnings[] = self::issue($error->getMessage(), $error->path, "Veröffentlichen scheitert: {$error->hint}");
                    }
                }
                if (isset($definitions['world'][$world]['base_id'])) {
                    $steps['progression'] = 'passed';
                    $steps['required_path'] = $full ? 'passed' : 'skipped';
                }
            } catch (DraftError $error) {
                $blockers[] = self::issue($error->getMessage(), $error->path, $error->hint);
                $steps['references'] = 'failed';
            }
            $assets = new Assets($this->access);
            $count = count($blockers);
            foreach ($objects as $key => $object) {
                foreach (self::media($object['definition'], "/$key", $object['kind']) as [$path, $id, $role]) {
                    try {
                        $media[$id][$role] ??= $assets->reference($world, $context, $id, $role, $full);
                    } catch (DomainException) {
                        $blockers[] = self::issue('invalid_asset', $path, "Freigegebenes Medium dieser Welt mit Rolle $role wählen.");
                    }
                }
            }
            // All alternatives are complete registered raster illustrations with
            // the authored board ratio; automatic strip crops never stretch
            // images or mix assets from different selected alternatives.
            foreach ($objects as $key => $object) {
                if ($object['kind'] !== 'mission') {
                    continue;
                }
                foreach ($object['definition']['events'] ?? [] as $eventIndex => $event) {
                    if (($event['type'] ?? null) !== 'puzzle') {
                        continue;
                    }
                    $config = $event['config'];
                    foreach ($config['image_sets'] ?? [] as $setIndex => $set) {
                        $item = $media[$set['illustration']]['illustration'] ?? null;
                        if ($item === null) {
                            continue;
                        }
                        $width = $item['metadata']['width'] ?? 0;
                        $height = $item['metadata']['height'] ?? 0;
                        if ($width <= 0 || $height <= 0 || abs($width / $height - ($config['ratio'] ?? 0)) > .002) {
                            $blockers[] = self::issue('invalid_asset', "/$key/events/$eventIndex/config/image_sets/$setIndex/illustration", 'Vollständiges Rasterbild im Seitenverhältnis des Bildstreifenpuzzles wählen.');
                        }
                    }
                }
            }
            if ($full) {
                $checkedMasks = [];
                foreach ($objects as $key => $object) {
                    foreach (InteractionRules::sparseMasks($object['definition'], "/$key") as [$path, $id, $cells]) {
                        if (!isset($media[$id]['sprite'])) {
                            continue; // missing/wrong role already reported above
                        }
                        $sorted = $cells;
                        sort($sorted);
                        $signature = $id . ':' . implode(',', $sorted);
                        if (isset($checkedMasks[$signature])) {
                            continue;
                        }
                        try {
                            InteractionRules::validateMaskCells(Assets::bytes($media[$id]['sprite']), $sorted, $path);
                            $checkedMasks[$signature] = true;
                        } catch (DraftError $error) {
                            $blockers[] = self::issue($error->getMessage(), $error->path, $error->hint);
                        } catch (DomainException) {
                            $blockers[] = self::issue('invalid_asset', $path);
                        }
                    }
                }
            }
            $steps['media'] = count($blockers) > $count ? 'failed' : 'passed';
        }
        $this->access->draft($world, $draft);
        $query->execute($params);
        $current = (int) $query->fetch()['revision'];
        if ($current !== $revision || (int) $row['revision'] !== $revision) {
            throw new DraftError('revision_conflict', '/revision', $current);
        }
        // Reihenfolge der Varianten ist für die Ersatzstufe relevant. Snapshot ist nach Art und ID sortiert.
        $hash = hash('sha256', json_encode([$version, $world, $draft, $revision, $level, $objects, $media, $blockers], JSON_THROW_ON_ERROR));
        $hashes = [];
        foreach ($media as $id => $roles) {
            $hashes[$id] = reset($roles)['sha256'];
        }
        ksort($hashes, SORT_STRING);
        // Der Bericht gilt nur dieser Revision. Einreichen, Vorschau und Übernahme prüfen neu und vergleichen den Hash.
        $report = compact('revision', 'level', 'blockers', 'warnings', 'hash') + [
            'minimum_engine_version' => $version,
            'asset_hashes' => (object) $hashes,
            'steps' => array_map(static fn (string $step, string $status): array => compact('step', 'status'), array_keys($steps), $steps),
            'preview_ref' => $full && !$blockers ? ['tool' => Scopes::local() ? 'export_draft' : 'preview_draft', 'draft_id' => $draft, 'revision' => $revision] : null,
            'city' => $steps['references'] === 'passed' ? CityRules::overview($definitions, $world) : null,
        ];
        return compact('report', 'objects', 'media', 'world');
    }

    /**
     * Missionen des Ausgangsrelease, wenn dieser noch keine Basis hatte. Profile können sie schon gespielt
     * haben und brauchen beim Wechsel einen Übergang statt des Erstbonus.
     *
     * @return list<string>
     */
    private function legacyMissions(string $world, ?string $release): array
    {
        if ($release === null) {
            return [];
        }
        $query = Connection::pdo()->prepare(
            "SELECT kind, object_id, definition FROM release_objects WHERE world_id = ? AND release_id = ? AND kind IN ('world', 'mission')",
        );
        $query->execute([$world, $release]);
        $missions = [];
        foreach ($query as $row) {
            if ($row['kind'] === 'world' && isset(json_decode($row['definition'], true, flags: JSON_THROW_ON_ERROR)['base_id'])) {
                return [];
            }
            if ($row['kind'] === 'mission') {
                $missions[] = $row['object_id'];
            }
        }
        return $missions;
    }

    private function platformerBase(string $world, ?string $release): array
    {
        if ($release === null) {
            return [];
        }
        $query = Connection::pdo()->prepare(
            "SELECT kind, object_id, definition FROM release_objects WHERE world_id = ? AND release_id = ? AND kind IN ('mission', 'platformer')",
        );
        $query->execute([$world, $release]);
        $definitions = [];
        foreach ($query as $row) {
            $definitions[$row['kind']][$row['object_id']] = json_decode($row['definition'], true, flags: JSON_THROW_ON_ERROR);
        }
        return $definitions;
    }

    private static function issue(string $code, string $path, ?string $hint = null): array
    {
        return compact('code', 'path') + [
            'message' => match ($code) {
                'invalid_asset' => 'Medium für diese Rolle nicht verfügbar.',
                'low_contrast' => 'Auf dieser Fläche ist keine Schrift lesbar.',
                'unreachable_answer', 'unreachable_goal_tile', 'level_dead_end', 'gate_bypass' => 'So ist das Kletterlevel nicht zu schaffen.',
                'loot_mismatch' => 'Level und loot passen nicht zusammen.',
                'unreachable_goal' => 'Dieses Ziel ist nicht zu erreichen.',
                'unreachable_find' => 'Dieses Fundstück ist nicht zu holen.',
                'invalid_star_mode' => 'Die Sterne dieser Mission lassen sich so nicht werten.',
                'unreachable_collectible' => 'Diese Mission gibt ihr Sammelziel nicht her.',
                'unreachable_achievement' => 'Dieser Erfolg ist nicht zu erreichen.',
                'animation_too_long' => 'Diese Bilderfolge dauert zu lange.',
                'overlap', 'outside', 'city_gap', 'no_open_district', 'district_without_road' => 'Der Stadtplan geht nicht auf.',
                'ruin_incomplete', 'ruin_unaffordable' => 'Diese Ruine lässt sich nicht aufbauen.',
                'water', 'rock', 'needs_water', 'closed_district', 'needs_road', 'occupied' => 'An dieser Stelle lässt sich nicht bauen.',
                'needs_residents' => 'Dafür wohnen zu wenige Leute in der Stadt.',
                'insufficient_funds', 'exceeds_capacity', 'no_repeatable_source' => 'Das lässt sich an dieser Stelle nicht bezahlen.',
                'storage_full' => 'Das Lager ist voll.',
                'missing_city', 'missing_legendary', 'legendary_chapter' => 'Der Beitrag zur gemeinsamen Stadt ist unvollständig.',
                'missing_voice' => 'Dieser Text hat keine Aufnahme für eine Welt, in der alles hörbar ist.',
                'platformer_presentation_required' => 'Das Plattformlevel erfüllt den verbindlichen Bühnen- und Physikvertrag noch nicht.',
                default => 'Ungültige Definition oder Referenz.',
            },
            'hint' => $hint ?? 'Feld am angegebenen Pfad mit Schema und Weltinhalt abgleichen.',
        ];
    }

    public static function media(array $data, string $path, string $kind): iterable
    {
        yield from self::mediaInContext($data, $path, $kind, $kind === 'light_sequence');
    }

    private static function mediaInContext(array $data, string $path, string $kind, bool $lightSequence): iterable
    {
        if ($kind === DataPools::KIND) {
            yield from DataPools::media($data, $path);
            return;
        }
        foreach ($data as $key => $value) {
            $pointer = "$path/$key";
            if ($key === 'names' || $key === 'target_counts') {
                continue;
            }
            if ($key === '$asset' && $kind === 'mission' && isset($value['id'], $value['role'])) {
                yield [$pointer . '/id', $value['id'], $value['role']];
                continue;
            }
            // Die Schlüssel sind Ereignisse, die Rolle hängt an der Liste.
            if ($key === 'sounds' && $kind === 'world' && is_array($value)) {
                foreach ($value as $event => $id) {
                    yield ["$pointer/$event", $id, 'sfx'];
                }
                continue;
            }
            if (is_array($value) && in_array($key, ['rest_frames', 'blink_frames', 'react_frames'], true) && str_ends_with($path, '/figure')) {
                foreach ($value as $index => $assetId) {
                    if (is_string($assetId)) {
                        yield ["$pointer/$index", $assetId, 'sprite'];
                    }
                }
                continue;
            }
            // Exact number-memory hand poses are reusable protected sprite media.
            if ($key === 'finger_assets' && is_array($value) && str_ends_with($path, '/number_groups')) {
                foreach ($value as $index => $assetId) {
                    if (is_string($assetId)) {
                        yield ["$pointer/$index", $assetId, 'sprite'];
                    }
                }
                continue;
            }
            if (in_array($key, ['quantity_asset_id', 'card_back_asset_id', 'card_face_asset_id'], true) && is_string($value) && str_ends_with($path, '/number_groups')) {
                yield [$pointer, $value, 'sprite'];
                continue;
            }
            // Registered high-resolution course tiles are protected background assets.
            if (in_array($key, ['background_base_tiles', 'background_detail_tiles'], true) && is_array($value)) {
                foreach ($value as $index => $tile) {
                    if (is_array($tile) && is_string($tile['asset_id'] ?? null)) {
                        yield ["$pointer/$index/asset_id", $tile['asset_id'], 'background'];
                    }
                }
                continue;
            }
            // World theme kit: protected reusable artwork, not arbitrary external URLs.
            if ($kind === 'world' && $key === 'ui_art' && str_ends_with($path, '/look') && is_array($value)) {
                foreach ($value as $surface => $assetId) {
                    if (is_string($assetId)) {
                        yield ["$pointer/$surface", $assetId, 'sprite'];
                    }
                }
                continue;
            }
            // Shared visual-only strategy surface textures; same protected background role as map material.
            if ($key === 'terrain_art' && is_array($value)) {
                foreach ($value as $surface => $assetId) {
                    if (is_string($assetId)) {
                        yield ["$pointer/$surface", $assetId, 'background'];
                    }
                }
                continue;
            }
            // Configurable HUD raster assets use the same sprite role as game art.
            if (in_array($key, ['control_art', 'tile_art'], true) && is_array($value)) {
                foreach ($value as $control => $assetId) {
                    if (is_string($assetId)) {
                        yield ["$pointer/$control", $assetId, 'sprite'];
                    }
                }
                continue;
            }
            // Strategy poses contain directional frame lists rather than named asset fields.
            if ($key === 'sprite_animation' && is_array($value)) {
                foreach ($value as $motion => $facings) {
                    if (!is_array($facings)) {
                        continue;
                    }
                    foreach ($facings as $facing => $frames) {
                        if (!is_array($frames)) {
                            continue;
                        }
                        foreach ($frames as $index => $assetId) {
                            if (is_string($assetId)) {
                                yield ["$pointer/$motion/$facing/$index", $assetId, 'sprite'];
                            }
                        }
                    }
                }
                continue;
            }
            if (is_array($value)) {
                // Ein Suchbild in der Mission braucht dieselbe Bildrolle wie ein ausgelagertes.
                $isInlineSearch = $kind === 'mission' && ($value['type'] ?? null) === 'image_search';
                $isDirectRally = $kind === 'world' && $key === 'single_game' && ($value['kind'] ?? null) === 'micro_rally';
                $isInlineLight = $kind === 'mission' && ($value['type'] ?? null) === 'light_sequence'
                    && preg_match('~/events/[0-9]+$~D', $pointer);
                yield from self::mediaInContext($value, $pointer, $isInlineSearch ? 'image_search' : ($isDirectRally ? 'micro_rally' : $kind), $lightSequence || $isInlineLight);
                continue;
            }
            if (is_string($value) && str_ends_with($path, '/painting_art')
                && in_array($key, ['palette', 'dab', 'brush', 'erase', 'undo'], true)) {
                yield [$pointer, $value, 'sprite'];

                continue;
            }
            // The logic-path art set is role-checked independently of symbolic board data.
            if (is_string($value) && preg_match('~/(?:events/[0-9]+/config)/(?:art|network_art)$~D', $path)
                && in_array($key, ['command_block', 'floor', 'wall', 'goal', 'key', 'door_closed', 'door_open', 'switch_off', 'switch_on', 'source', 'connector'], true)) {
                yield [$pointer, $value, 'sprite'];

                continue;
            }
            // The authored light-sequence swing is an enum, not a media ID.
            // Other reaction fields (including phoneme artwork) remain protected sprite references.
            if ($lightSequence && $key === 'reaction' && $value === 'swing'
                && preg_match('~/(?:config/)?(?:pool/[0-9]+/)?signals/[0-9]+$~D', $path)) {
                continue;
            }
            if (is_string($value) && str_ends_with($path, '/rigid_vehicle_art')
                && in_array($key, ['body_asset_id', 'rear_tire_asset_id', 'front_tire_asset_id', 'suspension_asset_id'], true)) {
                yield [$pointer, $value, 'sprite'];

                continue;
            }
            if (is_string($value) && str_ends_with($path, '/rigid_trailer')
                && in_array($key, ['body_asset_id', 'tire_asset_id', 'suspension_asset_id'], true)) {
                yield [$pointer, $value, 'sprite'];

                continue;
            }
            $role = AssetValidator::ECONOMY_ROLES[$key] ?? match ($key) {
                'background' => in_array($kind, ['mission', 'dialog', ClimbRules::TYPE, 'micro_rally', 'assembly_composer'], true) ? 'background' : 'map',
                'illustration', 'cover', 'sprite' => $key,
                'race_sprite', 'rally_body_sprite', 'rally_tire_sprite', 'rally_suspension_sprite', 'result_sprite', 'reaction' => 'sprite',
                'paper' => str_ends_with($path, '/story') && isset($data['pages']) ? 'sprite' : null,
                'logo' => 'cover',
                'atelier_asset_id', 'background_asset_id', 'wardrobe_background' => 'background',
                'node_icon_asset_id', 'question_image' => 'illustration',
                'ground_asset_id', 'road_asset_id', 'paving_asset_id', 'water_asset_id', 'shore_asset_id', 'surface_asset_id' => 'texture',
                'texture_asset_id' => preg_match('~/(?:ground_texture|road_texture|edge_texture|ramp_texture|side_texture|terrain_texture)$~D', $path) && ($data['role'] ?? null) === 'background' ? 'background' : 'texture',
                'music_asset_id' => 'music',
                'wardrobe_sprite', 'coin_sprite_asset_id', 'goal_sprite_asset_id', 'container_image', 'container_front', 'frame_asset_id', 'ruin_sprite_asset_id', 'still_asset_id', 'detail_asset_id', 'player_sprite', 'projectile_sprite_asset_id', 'impact_sprite_asset_id', 'vehicle_asset_id', 'carrier_sprite_asset_id' => 'sprite',
                'ambience_asset_id', 'sound_asset_id', 'prompt_sound_asset_id', 'turn_sound_asset_id', 'stimulus_sound_asset_id', 'first_sound_asset_id', 'second_sound_asset_id', 'loop_asset_id', 'step_asset_id', 'brake_asset_id', 'landing_asset_id', 'crash_asset_id', 'impact_sound_asset_id', 'slide_sound_asset_id', 'joint_sound_asset_id' => 'sfx',
                'instrument_background' => 'background',
                'audio_path', 'intro_audio_path', 'question_audio_path', 'description_audio_path', 'feedback_correct_audio_path', 'feedback_wrong_audio_path', 'remember_audio_path', 'recall_audio_path' => 'voice',
                'ball', 'ball_blink', 'prop' => 'prop',
                'asset' => 'card',
                'wall', 'trim', 'roof' => $kind === 'generator_preset' && str_ends_with($path, '/materials') ? 'texture' : null,
                'icon' => 'achievement',
                'first_image', 'second_image' => 'answer',
                'image' => match ($kind) {
                    'world' => 'level',
                    'image_search' => 'background',
                    default => 'answer',
                },
                default => null,
            };
            // Some gameplay fields (e.g. numeric terrain cover) deliberately share
            // names with media roles. The schema validates typed references; a
            // numeric simulation value is never a media asset ID.
            if ($role !== null && is_string($value)) {
                yield [$pointer, $value, $role];
            }
        }
    }
}
