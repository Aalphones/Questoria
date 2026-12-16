<?php

declare(strict_types=1);

namespace App\Mcp;

use App\Auth\McpAuth;
use App\Auth\Scopes;

final readonly class Registry
{
    // Quelle: frontend/src/app/features/episode/event-type-map.ts, EVENT_COMPONENTS
    private const EVENTS = [
        'dialog', 'multiple_choice', 'text_input', 'image_search', 'reward',
        'word_match', 'sorting', 'number_line', 'pokemon_catch',
    ];

    private array $tools;

    public function __construct(McpAuth $auth, private array $grant, string $issuer)
    {
        $this->tools = [
            new Tool(
                'get_capabilities',
                'Engine-Funktionen',
                'Listet verfügbare Eventtypen in Questoria M0.',
                Schema::object(),
                Tool::annotations('Engine-Funktionen', 'R'),
                Scopes::READ,
                static fn () => [
                    'ok' => true, 'engine_version' => '2.0.0-m0', 'authoring_write_tools' => false,
                    'event_types' => array_fill_keys(self::EVENTS, ['status' => 'available']),
                ],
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
            if (!is_array($args) || array_keys($args) !== $tool->inputSchema['required']
                || ($tool->inputSchema['required'] && !is_string($args['image_base64']))) {
                return ToolResult::error('INVALID_ARGUMENT', 'Ungültige Parameter.', 'Schema aus tools/list beachten.', '/arguments');
            }

            return ($tool->handler)($args);
        }

        return ToolResult::error('UNKNOWN_CAPABILITY', 'Unbekanntes Werkzeug.', 'tools/list abrufen.');
    }
}
