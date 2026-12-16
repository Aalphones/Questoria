<?php

declare(strict_types=1);

namespace App\Auth;

final class Scopes
{
    public const READ = 'content:read';
    public const UPLOAD = 'probe:upload';
    public const ALL = [
        self::READ, 'draft:write', 'assets:write', 'preview:read', 'release:submit',
        'release:publish', 'release:rollback', 'world:share', 'world:share:revoke',
        'community:publish', 'contribution:create', 'contribution:submit', 'contribution:review',
        'contribution:merge', 'world:report', self::UPLOAD,
    ];

    public static function available(): array
    {
        return empty($_ENV['MCP_PROBE_USER_IDS']) ? [self::READ] : [self::READ, self::UPLOAD];
    }

    public static function allowed(int $userId, array $requested): array
    {
        $testers = array_map('trim', explode(',', $_ENV['MCP_PROBE_USER_IDS'] ?? ''));
        $allowed = in_array((string) $userId, $testers, true) ? self::available() : [self::READ];

        return array_values(array_intersect($allowed, $requested));
    }
}
