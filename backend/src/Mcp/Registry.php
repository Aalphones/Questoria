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
        $authors = new AuthorTools($grant);
        $category = Schema::object(['category' => ['type' => 'string', 'enum' => ['events', 'schemas', 'limits']]]);
        $category['required'] = [];
        $this->tools = [
            ...(Scopes::local() ? $authors->tools() : []),
            new Tool(
                'get_capabilities',
                'Engine-Funktionen',
                'Listet verfügbare Eventtypen und Content-Schemata.',
                $category,
                Tool::annotations('Engine-Funktionen', 'R'),
                Scopes::READ,
                $authors->capabilities(...),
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
            ...(in_array(Scopes::UPLOAD, $grant['scopes'], true) ? [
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
            ] : []),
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
            if (!is_array($args) || array_diff(array_keys($args), array_keys((array) $tool->inputSchema['properties'])) !== []) {
                return ToolResult::error('INVALID_ARGUMENT', 'Ungültige Parameter.', 'Schema aus tools/list beachten.', '/arguments');
            }

            foreach ($tool->inputSchema['properties'] as $name => $property) {
                if (!array_key_exists($name, $args) && !in_array($name, $tool->inputSchema['required'], true)) {
                    continue;
                }
                if (!self::valid($property, $args[$name] ?? null)) {
                    return ToolResult::error(
                        'INVALID_ARGUMENT',
                        'Fehlender oder ungültiger Parameter.',
                        'Schema aus tools/list beachten.',
                        '/arguments/' . $name,
                    );
                }
            }

            try {
                if ($tool->scope === 'draft:write') {
                    self::checkSource($args, '');
                }
                return ($tool->handler)($args);
            } catch (\DomainException $error) {
                $code = $error->getMessage();
                $hint = match ($code) {
                    'revision_conflict' => 'Entwurf neu lesen und Änderungen abgleichen.',
                    'not_found' => 'Eigene IDs und Kontext prüfen.',
                    default => 'Eingaben und Berechtigungen prüfen.',
                };
                $result = ToolResult::error($code, 'Auftrag abgelehnt.', $hint, $error->path ?? '');
                if (isset($error->currentRevision)) {
                    $result['current_revision'] = $error->currentRevision;
                }
                return $result;
            }
        }

        return ToolResult::error('UNKNOWN_CAPABILITY', 'Unbekanntes Werkzeug.', 'tools/list abrufen.');
    }

    private static function checkSource(array $args, string $path): void
    {
        foreach ($args as $key => $value) {
            $pointer = $path . '/' . strtr((string) $key, ['~' => '~0', '/' => '~1']);
            if (in_array($key, ['owner_id', 'file_path', 'path'], true)
                || (is_string($value) && preg_match('~^(?:[a-zA-Z]:[\\\\/]|[\\\\/]|\.\.?[\\\\/]|file:)~i', $value))) {
                throw new \App\Authoring\DraftError('invalid_source', $pointer);
            }
            if (is_array($value)) {
                self::checkSource($value, $pointer);
            }
        }
    }

    private static function valid(array $rule, mixed $value): bool
    {
        if (isset($rule['enum']) && !in_array($value, $rule['enum'], true)) {
            return false;
        }
        if (isset($rule['oneOf'])) {
            return self::valid($rule['oneOf'][0], $value) || self::valid($rule['oneOf'][1], $value);
        }
        if (isset($rule['properties'])) {
            $fields = (array) $rule['properties'];
            if (!is_array($value) || array_diff($rule['required'], array_keys($value)) || array_diff_key($value, $fields)) {
                return false;
            }
            foreach ($value as $key => $item) {
                if (!self::valid($fields[$key], $item)) {
                    return false;
                }
            }
            return true;
        }
        return match ($rule['type']) {
            'array' => is_array($value) && array_is_list($value) && count($value) >= ($rule['minItems'] ?? 0)
                && array_all($value, static fn ($item) => self::valid($rule['items'], $item)),
            'object' => is_array($value) && !array_is_list($value),
            'string' => is_string($value),
            'integer' => is_int($value) && $value >= ($rule['minimum'] ?? PHP_INT_MIN),
        };
    }
}
