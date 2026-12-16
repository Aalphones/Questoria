<?php

declare(strict_types=1);

namespace App\Mcp;

use App\Auth\McpAuth;
use App\Auth\Scopes;

final readonly class Registry
{
    private array $tools;

    public function __construct(McpAuth $auth, private array $grant, string $issuer)
    {
        $this->tools = [
            new Tool(
                'get_capabilities',
                'Engine-Funktionen',
                'Listet verfügbare Eventtypen und Content-Schemata.',
                Schema::object(),
                Tool::annotations('Engine-Funktionen', 'R'),
                Scopes::READ,
                static fn () => [
                    'ok' => true, 'engine_version' => '2.0.0-m0', 'authoring_write_tools' => false,
                    ...ContentSchemaCatalog::capabilities(),
                ],
            ),
            new Tool(
                'get_schema',
                'Content-Schema lesen',
                'Liefert Schema, Beispiele und Referenzregeln für einen Typ und eine Version.',
                Schema::object(['type' => ['type' => 'string'], 'version' => ['type' => 'integer']]),
                Tool::annotations('Content-Schema lesen', 'R'),
                Scopes::READ,
                static fn (array $args) => ContentSchemaCatalog::describe($args['type'], $args['version']),
            ),
            new Tool(
                'probe_image_transfer',
                'Bild prüfen',
                'Überträgt ein Testbild bis 256 KiB ohne Content-Änderung.',
                Schema::object(['image_base64' => ['type' => 'string', 'description' => 'Reines Base64 ohne Daten-URL']]),
                Tool::annotations('Bild prüfen', ''),
                Scopes::UPLOAD,
                static fn (array $args) => ImageProbe::inline($args['image_base64']),
            ),
            new Tool(
                'probe_upload_url',
                'Testupload vorbereiten',
                'Einmaliges PUT eines Testbildes bis 5 MiB. URL vertraulich behandeln.',
                Schema::object(),
                Tool::annotations('Testupload vorbereiten', ''),
                Scopes::UPLOAD,
                static fn () => [
                    'ok' => true, 'method' => 'PUT', 'expires_in' => 600, 'max_bytes' => ImageProbe::PUT_LIMIT,
                    'url' => $issuer . '/probe/' . $auth->issue($grant, 'upload', Scopes::UPLOAD, 600),
                ],
            ),
        ];
    }

    public function visible(): array
    {
        $result = [];
        foreach ($this->tools as $tool) {
            if (in_array($tool->scope, $this->grant['scopes'], true)) {
                $result[] = $tool->describe();
            }
        }

        return $result;
    }

    public function call(array $params): array
    {
        foreach ($this->tools as $tool) {
            if ($tool->name !== ($params['name'] ?? null)) {
                continue;
            }
            if (!in_array($tool->scope, $this->grant['scopes'], true)) {
                return ToolResult::denied();
            }
            $args = $params['arguments'] ?? [];
            if (!is_array($args) || array_diff(array_keys($args), $tool->inputSchema['required']) !== []) {
                return ToolResult::error('INVALID_ARGUMENT', 'Ungültige Parameter.', 'Schema aus tools/list beachten.', '/arguments');
            }

            foreach ($tool->inputSchema['properties'] as $name => $property) {
                $value = $args[$name] ?? null;
                $valid = match ($property['type']) {
                    'string' => is_string($value),
                    'integer' => is_int($value),
                };
                if (!$valid) {
                    return ToolResult::error(
                        'INVALID_ARGUMENT',
                        'Fehlender oder ungültiger Parameter.',
                        'Schema aus tools/list beachten.',
                        '/arguments/' . $name,
                    );
                }
            }

            return ($tool->handler)($args);
        }

        return ToolResult::error('UNKNOWN_CAPABILITY', 'Unbekanntes Werkzeug.', 'tools/list abrufen.');
    }
}
