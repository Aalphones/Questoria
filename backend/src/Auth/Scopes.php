<?php

declare(strict_types=1);

namespace App\Auth;

final class Scopes
{
    public const READ = 'content:read';
    public const UPLOAD = 'probe:upload';
    private const REMOTE = [self::READ, 'draft:write', 'preview:read', 'release:submit', 'release:publish', 'release:rollback'];
    public const PRESELECTED = [
        self::READ, 'draft:write', 'assets:write', 'preview:read', 'release:submit',
        'contribution:create', 'contribution:submit', 'world:report',
    ];
    public const ALL = [
        self::READ, 'draft:write', 'assets:write', 'preview:read', 'release:submit',
        'release:publish', 'release:rollback', 'world:share', 'world:share:revoke',
        'community:publish', 'contribution:create', 'contribution:submit', 'contribution:review',
        'contribution:merge', 'world:report', 'jobs:work', 'moderation:decide', self::UPLOAD,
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

        $available = self::REMOTE;
        if (!empty($_ENV['MCP_PROBE_USER_IDS'])) {
            $available[] = self::UPLOAD;
        }
        if (!empty($_ENV['OPERATOR_USER_IDS'])) {
            $available[] = 'moderation:decide';
        }

        return $available;
    }

    public static function allowed(int $userId, array $requested): array
    {
        $testers = array_map('trim', explode(',', $_ENV['MCP_PROBE_USER_IDS'] ?? ''));
        $allowed = self::available();
        $operators = array_map('trim', explode(',', $_ENV['OPERATOR_USER_IDS'] ?? ''));
        if (!in_array((string) $userId, $operators, true)) {
            $allowed = array_diff($allowed, ['moderation:decide']);
        }
        if (!in_array((string) $userId, $testers, true)) {
            $allowed = array_diff($allowed, [self::UPLOAD]);
        }

        return array_values(array_intersect($allowed, $requested));
    }
}
