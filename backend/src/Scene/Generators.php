<?php

declare(strict_types=1);

namespace App\Scene;

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use stdClass;

final class Generators
{
    public const ID = 'building_modular_v1';
    public const VERSION = 1;
    public const LIMIT = 50000;
    private const COST = ['none' => 0, 'square' => 64, 'arched' => 640];

    private static function schema(): stdClass
    {
        $path = '/v1/generators/' . self::ID . '.json';
        $local = dirname(__DIR__, 3) . '/data/_authoring/schemas' . $path;
        $file = is_file($local) ? $local : dirname(__DIR__, 2) . '/resources' . $path;
        return json_decode(file_get_contents($file), false, flags: JSON_THROW_ON_ERROR);
    }

    public static function describe(string $id, int $version): array
    {
        if ($id !== self::ID || $version !== self::VERSION) {
            throw new DraftError('not_found', '/generator_id');
        }
        $schema = self::schema();
        return [
            'generator_id' => $id, 'version' => $version, 'category' => 'building',
            'schema' => $schema, 'example' => $schema->examples[0],
            'budget' => [
                'max_triangles' => self::LIMIT, 'timeout_seconds' => 60,
                'estimate' => '64 + 2 * (bays_x + bays_z) * floors * cost[window_style]',
                'cost' => self::COST,
            ],
        ];
    }

    public static function listing(?string $category, ?string $cursor): array
    {
        if ($cursor !== null) {
            throw new DraftError('invalid_cursor', '/cursor');
        }
        $items = $category === null || $category === 'building' ? [self::describe(self::ID, self::VERSION)] : [];
        return ['items' => $items, 'next_cursor' => null];
    }

    public static function validate(array $params, string $path = '/params'): void
    {
        $schema = self::schema();
        $defs = $schema->{'$defs'};
        unset($schema->{'$defs'});
        $defs->params = $schema;
        DefinitionSchema::validate($defs, 'params', $params, $path);
    }

    public static function estimate(array $params): int
    {
        // Konservative Obergrenze je Fassadenfeld, einschließlich des Felds mit der Tür.
        $fields = 2 * ($params['bays_x'] + $params['bays_z']) * $params['floors'];
        return (int) (64 + $fields * self::COST[$params['window_style']]);
    }

    public static function manifest(array $input, array $result, int $triangles): string
    {
        $vector = ['type' => 'array', 'minItems' => 3, 'maxItems' => 3, 'items' => (object) ['type' => 'number']];
        $pair = static fn (string $a, string $b) => (object) [
            'type' => 'object', 'additionalProperties' => false, 'required' => [$a, $b],
            'properties' => (object) [$a => (object) $vector, $b => (object) $vector],
        ];
        $fields = [
            'input_hash' => (object) ['const' => $input['input_hash']],
            'compiler_version' => (object) ['const' => self::VERSION],
            'triangles' => (object) ['const' => $triangles],
            'bounds' => $pair('min', 'max'), 'anchors' => $pair('door', 'roof_top'),
        ];
        DefinitionSchema::validate((object) ['result' => (object) [
            'type' => 'object', 'additionalProperties' => false, 'required' => array_keys($fields),
            'properties' => (object) $fields,
        ]], 'result', $result, '/result');
        if ($triangles < 1 || $triangles > self::LIMIT) {
            throw new DraftError('BUDGET_EXCEEDED', '/result/triangles');
        }
        return json_encode($result, JSON_THROW_ON_ERROR);
    }
}
