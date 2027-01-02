<?php

declare(strict_types=1);

namespace App\Mcp;

use App\Authoring\PlatformerMechanisms;
use App\Authoring\RegisteredPhysicsComponents;
use RuntimeException;
use stdClass;

final readonly class ContentSchemaCatalog
{
    // Seit der spielbaren Basis (Phase 14) überall freigegeben.
    public static function versions(): array
    {
        return [1, 2];
    }

    private function __construct(
        private stdClass $schema,
        private stdClass $catalog,
        /** Ab Version 2 */
        private ?stdClass $mechanics,
    ) {
    }

    public static function capabilities(): array
    {
        $versions = self::versions();
        $catalog = self::load(max($versions));
        $eventTypes = [];
        foreach ($catalog->schema->{'$defs'}->event->properties->type->enum as $type) {
            $mechanic = $catalog->mechanics?->$type;
            $eventTypes[$type] = ['status' => 'available'] + ($mechanic === null ? [] : [
                'schema_versions' => array_values(array_filter($versions, static fn (int $version): bool => $version >= $mechanic->since)),
                'summary' => $mechanic->summary,
            ] + (isset($mechanic->profiles) ? ['profiles' => $mechanic->profiles] : []));
        }
        $hashes = [];
        foreach ($versions as $version) {
            $hashes[(string) $version] = self::load($version)->hash();
        }

        return [
            'event_types' => $eventTypes,
            'world_types' => [
                'adventure' => ['schema_versions' => $versions, 'summary' => 'Kampagne mit Kapiteln und Missionen'],
                'single_game' => ['schema_versions' => [2], 'summary' => 'Eigenständiges Spiel, wiederholbare Partien mit direktem Einstieg; card_duel, micro_rally, hill_climb, strategy_simulation (Echtzeit oder Runden, optionale Sandbox ohne Belohnung)'],
                'hero_rpg' => ['schema_versions' => [2], 'summary' => 'Helden-RPG mit Sammlung, Team-Hub und Kampagne'],
            ],
            'schema_versions' => $versions,
            // Gleiche Werte bedeuten gleiche Schemas, unabhängig von Zeilenenden und Einrückung.
            'schema_hashes' => (object) $hashes,
            'schema_types' => array_keys(get_object_vars($catalog->catalog->kinds)),
            'physics_components' => ['schema' => 'platformer', 'search' => 'search_physics_components', 'get' => 'get_physics_component', 'register' => 'register_physics_component', 'scope' => 'content:read', 'register_scope' => 'assets:write', 'import' => 'physics_profile.mechanisms in apply_changes'],
            'animation_recipes' => ['schema' => 'motion','search' => 'search_animation_recipes','get' => 'get_animation_recipe','register' => 'register_animation_recipe','builtins' => array_column($catalog->schema->{'x-motion-builtins'}, 'id'),'scope' => 'assets:write','import' => 'upsert_content motion (registered recipes)'],
        ];
    }

    private function hash(): string
    {
        return hash('sha256', json_encode([$this->schema, $this->catalog, $this->mechanics], JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION));
    }

    /** Wie `describe`, zusätzlich mit Mechanikbeschreibung und auch für Schritte, die es nur innerhalb einer Mission gibt. */
    public static function guide(string $type, int $version): array
    {
        $entry = self::describe($type, $version);
        $catalog = in_array($version, self::versions(), true) ? self::load($version) : null;
        $mechanic = $catalog?->mechanics?->{$type} ?? null;
        if ($mechanic === null) {
            return $entry;
        }
        $guide = MechanicGuide::describe($catalog->schema->{'$defs'}, $type, $mechanic);
        if (!isset($entry['schema'])) {
            $paths = array_flip(array_column($guide['fields'], 'path'));
            $rules = $examples = [];
            foreach (get_object_vars($catalog->catalog->kinds->mission->reference_rules) as $path => $rule) {
                $field = substr($path, strlen('/events/*/config'));
                if (str_starts_with($path, '/events/*/config/') && isset($paths[$field])) {
                    $rules[$field] = $rule;
                }
            }
            foreach (get_object_vars($mechanic->examples) as $example) {
                foreach (end($example->operations)->definition->events as $event) {
                    if ($event->type === $type) {
                        $examples[] = $event->config;
                    }
                }
            }
            $entry = [
                'ok' => true, 'type' => $type, 'version' => $version,
                'schema' => $catalog->schemaFor($type, $type === 'reveal' ? 'presentation_reveal' : $type . '_config'),
                'examples' => $examples, 'reference_rules' => (object) $rules,
            ];
        }

        if ($type === 'platformer' && $version === 2) {
            $guide['authoring_mechanisms'] = [
                'search' => 'search_physics_components', 'get' => 'get_physics_component',
                'input' => 'physics_profile.mechanisms (nur apply_changes; wird vor Schemavalidierung in normale Körper, Gelenke und Regeln expandiert)',
                'components' => PlatformerMechanisms::catalog(),
                'register' => 'register_physics_component',
                'registered_fragment' => RegisteredPhysicsComponents::format(),
            ];
        }
        return $entry + ['mechanic' => $guide];
    }

    private function schemaFor(string $type, string $definition): stdClass
    {
        $schema = clone $this->schema;
        $schema->{'$id'} = str_replace('content.schema.json', $type . '.schema.json', $schema->{'$id'});
        $schema->{'$ref'} = '#/$defs/' . $definition;

        return $schema;
    }

    public static function describe(string $type, int $version): array
    {
        if (!in_array($version, self::versions(), true)) {
            return ToolResult::error(
                'UNKNOWN_SCHEMA_VERSION',
                'Unbekannte Schemaversion.',
                'Eine Version aus get_capabilities verwenden.',
                '/arguments/version',
            );
        }

        $catalog = self::load($version);
        $kind = $catalog->catalog->kinds->{$type} ?? null;
        if ($kind === null) {
            return ToolResult::error(
                'UNKNOWN_SCHEMA_TYPE',
                'Unbekannter Schematyp.',
                'Einen Typ aus get_capabilities verwenden.',
                '/arguments/type',
            );
        }

        $schema = $catalog->schemaFor($type, $type);

        return [
            'ok' => true,
            'type' => $type,
            'version' => $version,
            'schema' => $schema,
            'examples' => $schema->{'$defs'}->{$type}->examples,
            'reference_rules' => $kind->reference_rules,
        ];
    }

    private static function load(int $version): self
    {
        static $cache = [];
        if (isset($cache[$version])) {
            return $cache[$version];
        }
        $directory = dirname(__DIR__, 3) . '/data/_authoring/schemas/v' . $version;
        if (!is_dir($directory)) {
            $directory = dirname(__DIR__, 2) . '/resources/v' . $version;
        }

        return $cache[$version] = new self(
            self::readObject($directory . '/content.schema.json'),
            self::readObject($directory . '/catalog.json'),
            $version > 1 ? self::readObject($directory . '/mechanics.json')->mechanics : null,
        );
    }

    private static function readObject(string $path): stdClass
    {
        $json = is_file($path) && is_readable($path) ? file_get_contents($path) : false;
        $value = $json === false ? null : json_decode($json, false, 512, JSON_THROW_ON_ERROR);
        if (!$value instanceof stdClass) {
            throw new RuntimeException('Content schema catalog is unavailable.');
        }

        return $value;
    }
}
