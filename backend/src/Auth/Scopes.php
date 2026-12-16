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

    public static function local(): bool
    {
        return ($_ENV['APP_ENV'] ?? '') === 'local'
            && (PHP_SAPI === 'cli' || in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true))
            && ($_ENV['DB_HOST'] ?? '') === '127.0.0.1'
            && ($_ENV['DB_PORT'] ?? '3306') === '3306'
            && ($_ENV['DB_NAME'] ?? '') === 'questoria_m1_local'
            && ($_ENV['DB_USER'] ?? '') === 'questoria_m1_local'
            && preg_match('~^https?://(?:localhost|127\.0\.0\.1)(?::\d+)?/?$~D', $_ENV['MCP_ISSUER'] ?? '')
            && \App\Database\Connection::pdo()->query('SELECT DATABASE()')->fetchColumn() === 'questoria_m1_local';
    }

    public static function available(): array
    {
        if (self::local()) {
            return [self::READ, 'draft:write', 'preview:read'];
        }

        return empty($_ENV['MCP_PROBE_USER_IDS']) ? [self::READ] : [self::READ, self::UPLOAD];
    }

    public static function allowed(int $userId, array $requested): array
    {
        $testers = array_map('trim', explode(',', $_ENV['MCP_PROBE_USER_IDS'] ?? ''));
        $allowed = self::available();
        if (!in_array((string) $userId, $testers, true)) {
            $allowed = array_diff($allowed, [self::UPLOAD]);
        }

        return array_values(array_intersect($allowed, $requested));
    }
}
