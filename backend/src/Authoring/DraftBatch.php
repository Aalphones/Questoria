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

    public function __construct(private string $world, private array $operations, array $root = [])
    {
        if (!$operations || !array_is_list($operations)) {
            throw new DraftError('invalid_batch', '/operations');
        }
        $aliases = [];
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
            if (array_key_exists('local_id', $operation)) {
                $alias = $operation['local_id'];
                if (!is_string($alias) || !preg_match('/^@[a-zA-Z0-9_-]+$/D', $alias) || isset($aliases[$alias])) {
                    throw new DraftError('invalid_alias', "/operations/$i/local_id");
                }
                $aliases[$alias] = ($operation['op'] ?? '') === 'create_world'
                    || in_array($operation['kind'] ?? '', self::SINGLETONS, true)
                    ? $world : bin2hex(random_bytes(16));
            }
        }
        $this->aliases = $aliases;
        $this->version = DefinitionSchema::version($root, $rootPath);
    }

    public function entries(): Generator
    {
        foreach ($this->operations as $i => $operation) {
            $path = "/operations/$i";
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
            $field = match ($kind) {
                'world' => 'theme_id',
                'area', 'galaxy_entry', 'story_arc', 'story_fact', 'generator_preset' => 'id',
                'base', 'progression', 'resource', 'item', 'medal', 'blueprint', 'building', DataPools::KIND => 'id',
                'mission' => 'episode_id',
                'cards', 'arc_overview', 'world_bible', 'dialog', 'reward', 'pokemon_catch' => null,
                default => 'event_id',
            };
            $definition = $operation['definition'];
            $fixed = $kind === 'world' || in_array($kind, self::SINGLETONS, true);
            $alias = $operation['local_id'] ?? null;
            $existing = $field === null ? ($definition['object_id'] ?? null) : ($definition[$field] ?? null);
            if ($field === null) {
                unset($definition['object_id']);
            }
            if ($fixed && is_string($existing) && ($this->aliases[$existing] ?? null) === $this->world) {
                $existing = $alias ?? $this->world;
            }
            if ($existing !== null && (($fixed && $existing !== $this->world && $existing !== $alias)
                || ($alias !== null && $existing !== $alias))) {
                throw new DraftError('invalid_id', "$path/definition");
            }
            $id = $fixed ? $this->world : ($this->aliases[$alias ?? ''] ?? $existing ?? bin2hex(random_bytes(16)));
            if (!is_string($id) || !preg_match('/^[a-zA-Z0-9_-]{1,100}$/D', $id)) {
                throw new DraftError('invalid_id', "$path/definition");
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
            yield [$kind, $id, $definition, $path, $fixed || $alias !== null || $existing === null, $slug];
        }
    }

    private function resolve(array &$definition, string $path, bool $routes = false, string $list = ''): void
    {
        foreach ($definition as $key => &$value) {
            if (is_array($value)) {
                $this->resolve($value, "$path/$key", $routes || $key === 'routes', (string) $key);
            } elseif (is_string($value) && str_starts_with($value, '@')
                && ($routes || EconomyCatalog::reference($key, $list) !== null
                    || $key === 'pool'
                    || in_array($list, ['area_ids', 'mission_ids'], true)
                    || in_array($key, ['id', 'episode_ref', 'episode_id', 'map_id', 'active_map_id', 'stage_id', 'ref', 'revealed_by_mission'], true))) {
                $value = $this->aliases[$value] ?? throw new DraftError('unknown_alias', "$path/$key");
            }
        }
    }
}
