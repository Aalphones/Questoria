<?php

declare(strict_types=1);

namespace App\Mcp;

final class ToolResult
{
    public static function error(string $code, string $message, string $action, string $path = ''): array
    {
        return ['ok' => false, 'code' => $code, 'path' => $path, 'message' => $message, 'hint' => $action, 'issues' => [[
            'severity' => 'error', 'code' => $code, 'path' => $path,
            'message' => $message, 'suggested_action' => $action,
        ]]];
    }

    public static function denied(): array
    {
        return self::error('NOT_AUTHORIZED', 'Zugriff verweigert.', 'Mit den benötigten Rechten neu verbinden.');
    }

    public static function wrap(array $data): array
    {
        return [
            'content' => [['type' => 'text', 'text' => json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES)]],
            'structuredContent' => $data, 'isError' => !$data['ok'],
        ];
    }
}
