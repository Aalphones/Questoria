<?php

declare(strict_types=1);

namespace App\Authoring;

use Generator;

final readonly class DraftBatch
{
    // Objekte, die es je Welt genau einmal gibt. Ihre ID ist die Welt-ID.
    public const SINGLETONS = ['cards', 'galaxy_entry', 'arc_overview', 'world_bible', 'base', 'progression'];

    public array $aliases;
    private int $version;
    /** Weltdokument nach `upgrade_world`, sonst null. */
    private ?array $upgraded;

    public function __construct(private string $world, private array $operations, array $root = [], private ?int $accountId = null)
    {
        if (!$operations || !array_is_list($operations)) {
            throw new DraftError('invalid_batch', '/operations');
        }
        $aliases = [];
        $upgraded = null;
        $rootPath = "/world/$world";
        foreach ($operations as $i => $operation) {
            if (!is_array($operation) || !is_array($operation['definition'] ?? null)
                || array_diff(array_keys($operation), ['op', 'kind', 'definition', 'local_id'])) {
                throw new DraftError('invalid_operation', "/operations/$i");
            }
            if (($operation['op'] ?? '') === 'create_world') {
                $root = $operation['definition'];
                $rootPath = "/operations/$i/definition";
            }
            if (($operation['op'] ?? '') === 'upgrade_world') {
                if ($upgraded !== null) {
                    throw new DraftError('invalid_operation', "/operations/$i", hint: 'upgrade_world höchstens einmal je Batch.');
                }
                $root = $upgraded = $this->upgrade($root, $operation['definition'], "/operations/$i/definition");
                $rootPath = "/operations/$i/definition";
            }
            if (array_key_exists('local_id', $operation)) {
                $alias = $operation['local_id'];
                if (!is_string($alias) || !preg_match('/^@[a-zA-Z0-9_-]+$/D', $alias) || isset($aliases[$alias])) {
                    throw new DraftError('invalid_alias', "/operations/$i/local_id");
                }
                $aliases[$alias] = in_array($operation['op'] ?? '', ['create_world', 'upgrade_world'], true)
                    || in_array($operation['kind'] ?? '', self::SINGLETONS, true)
                    ? $world : bin2hex(random_bytes(16));
            }
        }
        $this->aliases = $aliases;
        $this->upgraded = $upgraded;
        $this->version = DefinitionSchema::version($root, $rootPath);
    }

    /**
     * Gezielte Änderung einer bestehenden Welt (ADR-041, ADR-049): nur `schema_version`, `base_id`,
     * `progression_id`, das Weltkleid `look`, der Bildstil `art_style`, `music_asset_id`, `sounds` und `achievements`,
     * die Version nie zurück.
     * Alle übrigen Felder und die Welt-ID bleiben, die Revisionssperre gilt wie bei jeder Änderung. `create_world` bleibt einmalig.
     */
    private function upgrade(array $root, array $patch, string $path): array
    {
        if ($root === []) {
            throw new DraftError('not_found', $path, hint: 'Erst create_world, dann upgrade_world.');
        }
        foreach ($patch as $key => $value) {
            if (!in_array($key, ['schema_version', 'base_id', 'progression_id', 'look', 'art_style', 'music_asset_id', 'sounds', 'achievements', 'spoken_everything', 'single_game', 'hero_rpg'], true)) {
                throw new DraftError('invalid_definition', "$path/$key", hint: 'upgrade_world ändert nur schema_version, base_id, progression_id, look, art_style, music_asset_id, sounds, achievements, spoken_everything und die Konfiguration des vorhandenen Welttyps.');
            }
            if (in_array($key, ['base_id', 'progression_id'], true) && $value !== $this->world && !(is_string($value) && str_starts_with($value, '@'))) {
                throw new DraftError('invalid_id', "$path/$key", hint: 'Basis und Fortschritt tragen die Welt-ID.');
            }
        }
        if (isset($patch['single_game']) && ($root['single_game']['kind'] ?? null) !== ($patch['single_game']['kind'] ?? null)) {
            throw new DraftError('wrong_world_type', "$path/single_game/kind", hint: 'Ein vorhandenes Single-Game wechselt sein Regelmodul nicht. Für ein anderes Spiel eine neue Welt anlegen.');
        }
        $before = DefinitionSchema::version($root, $path);
        $after = $patch['schema_version'] ?? $before;
        if (!is_int($after) || $after < $before) {
            throw new DraftError('invalid_version', "$path/schema_version", hint: 'Die Version einer Welt steigt nur.');
        }
        foreach (['base_id', 'progression_id'] as $key) {
            if (isset($patch[$key])) {
                $patch[$key] = $this->world;
            }
        }
        // Stammt die Wurzel aus create_world desselben Auftrags, trägt sie noch keine ID, aber vielleicht einen Slug.
        unset($root['slug']);
        return array_replace($root, $patch, ['theme_id' => $this->world]);
    }

    /** Feldname, in dem die Definition die Objekt-ID trägt; null bei Objekten mit object_id. */
    public static function idField(string $kind): ?string
    {
        return match ($kind) {
            'world' => 'theme_id',
            'area', 'galaxy_entry', 'story_arc', 'story_fact', 'generator_preset' => 'id',
            'base', 'progression', 'resource', 'item', 'medal', 'blueprint', 'building', 'animation', 'motion', DataPools::KIND => 'id',
            'mission' => 'episode_id',
            'cards', 'arc_overview', 'world_bible', 'dialog', 'reward', 'pokemon_catch' => null,
            default => 'event_id',
        };
    }

    public function entries(): Generator
    {
        foreach ($this->operations as $i => $operation) {
            $path = "/operations/$i";
            if (($operation['op'] ?? null) === 'upgrade_world') {
                if (array_key_exists('kind', $operation)) {
                    throw new DraftError('invalid_operation', $path);
                }
                // Erfolge dürfen auf Missionen aus demselben Batch zeigen.
                $root = $this->upgraded;
                $this->resolve($root, "$path/definition");
                DefinitionSchema::check('world', $root, "$path/definition", $this->version);
                yield ['world', $this->world, $root, $path, false, null, true];
                continue;
            }
            $kind = match ($operation['op'] ?? null) {
                'create_world' => 'world',
                'upsert_area' => 'area',
                'upsert_mission' => 'mission',
                'upsert_content' => $operation['kind'] ?? null,
                default => null,
            };
            if (!is_string($kind) || ($operation['op'] === 'upsert_content'
                ? in_array($kind, ['world', 'area', 'mission'], true) : array_key_exists('kind', $operation))) {
                throw new DraftError('invalid_operation', $path);
            }
            $field = self::idField($kind);
            $definition = $operation['definition'];
            $fixed = $kind === 'world' || in_array($kind, self::SINGLETONS, true);
            $alias = $operation['local_id'] ?? null;
            $existing = $field === null ? ($definition['object_id'] ?? null) : ($definition[$field] ?? null);
            if ($field === null) {
                unset($definition['object_id']);
            }
            if ($kind === 'world') {
                // Die reservierte Welt-ID steht fest; theme_id aus Vorlagen oder Beispielen wird darauf gesetzt.
                $existing = null;
            }
            if ($fixed && is_string($existing) && ($this->aliases[$existing] ?? null) === $this->world) {
                $existing = $alias ?? $this->world;
            }
            $idField = $field ?? 'object_id';
            if ($existing !== null && (($fixed && $existing !== $this->world && $existing !== $alias)
                || (!$fixed && $alias !== null && $existing !== $alias))) {
                throw new DraftError('invalid_id', "$path/definition/$idField", hint: $fixed
                    ? 'Das Objekt trägt die Welt-ID; Feld weglassen oder gleich der Welt-ID setzen.'
                    : 'ID bei Neuanlage weglassen oder mit local_id gleich halten.');
            }
            $id = $fixed ? $this->world : ($this->aliases[$alias ?? ''] ?? $existing ?? bin2hex(random_bytes(16)));
            if (!is_string($id) || !preg_match('/^[a-zA-Z0-9_-]{1,100}$/D', $id)) {
                throw new DraftError('invalid_id', "$path/definition/$idField", hint: 'IDs bestehen aus Buchstaben, Ziffern, Unterstrich und Bindestrich, höchstens 100 Zeichen.');
            }
            if ($field !== null) {
                $definition[$field] = $id;
            }
            $slug = null;
            if ($kind === 'world' && array_key_exists('slug', $definition)) {
                $slug = $definition['slug'];
                if (!is_string($slug) || !preg_match('/^[a-zA-Z0-9_-]{1,100}$/D', $slug)) {
                    throw new DraftError('invalid_slug', "$path/definition/slug");
                }
                unset($definition['slug']);
            }
            if ($kind === DataPools::KIND) {
                DataPools::resolveAliases($definition, $this->aliases, "$path/definition");
            } else {
                $this->resolve($definition, "$path/definition");
            }
            if ($kind === 'reward' && isset($definition['package'], $definition['config'])) {
                throw new DraftError('invalid_definition', "$path/definition/config", hint: 'Paket und Kartenereignis getrennt anlegen.');
            }
            if ($this->version === 2) {
                PlatformerMechanisms::expandDefinition($kind, $definition, "$path/definition", $this->accountId);
            }
            DefinitionSchema::check($kind, $definition, "$path/definition", $this->version);
            if ($kind === 'reward' && ($definition['config'] ?? null) === []) {
                $definition['config'] = (object) [];
            }
            if ($kind === 'mission') {
                foreach ($definition['events'] as &$event) {
                    if ($event['type'] === 'reward' && $event['config'] === []) {
                        $event['config'] = (object) [];
                    }
                }
                unset($event);
            }
            yield [$kind, $id, $definition, $path, $fixed || $alias !== null || $existing === null, $slug, false];
        }
    }

    private function resolve(array &$definition, string $path, bool $routes = false, string $list = ''): void
    {
        foreach ($definition as $key => &$value) {
            if (is_array($value)) {
                $this->resolve($value, "$path/$key", $routes || $key === 'routes', (string) $key);
            } elseif (is_string($value) && str_starts_with($value, '@')
                && ($routes || EconomyCatalog::reference($key, $list) !== null
                    || WorldTypeRules::rewardList($path)
                    || $key === 'pool'
                    || in_array($list, ['area_ids', 'mission_ids'], true)
                    || in_array($key, ['id', 'episode_ref', 'episode_id', 'map_id', 'active_map_id', 'stage_id', 'ref', 'revealed_by_mission', 'order', 'upgrade', 'collect'], true))) {
                $value = $this->aliases[$value] ?? throw new DraftError('unknown_alias', "$path/$key");
            }
        }
    }
}
