<?php

declare(strict_types=1);

namespace App\Mcp;

final class Schema
{
    public static function object(array $properties = []): array
    {
        return ['type' => 'object', 'properties' => (object) $properties,
            'additionalProperties' => false, 'required' => array_keys($properties)];
    }
}
