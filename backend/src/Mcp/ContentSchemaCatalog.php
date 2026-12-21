<?php

declare(strict_types=1);

namespace App\Mcp;

use App\Auth\Scopes;
use RuntimeException;
use stdClass;

final readonly class ContentSchemaCatalog
{
    // Erst mit spielbarer Basis auch auf dem Host freigeben.
    public static function versions(): array
    {
        return Scopes::local() ? [1, 2] : [1];
    }

    private function __construct(
        private stdClass $schema,
        private stdClass $catalog,
    ) {
    }

    public static function capabilities(): array
    {
        $versions = self::versions();
        $catalog = self::load(max($versions));
        $eventTypes = $catalog->schema->{'$defs'}->event->properties->type->enum;

        return [
            'event_types' => array_fill_keys($eventTypes, ['status' => 'available']),
            'schema_versions' => $versions,
            'schema_types' => array_keys(get_object_vars($catalog->catalog->kinds)),
        ];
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

        $schema = clone $catalog->schema;
        $schema->{'$id'} = str_replace('content.schema.json', $type . '.schema.json', $schema->{'$id'});
        $schema->{'$ref'} = '#/$defs/' . $type;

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
