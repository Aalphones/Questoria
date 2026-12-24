<?php

declare(strict_types=1);

namespace App\Auth;

final class Scopes
{
    public const READ = 'content:read';
    private const REMOTE = [
        self::READ, 'draft:write', 'assets:write', 'preview:read', 'release:submit', 'release:publish', 'release:rollback',
        'jobs:work', 'world:share', 'world:share:revoke', 'community:publish', 'contribution:create', 'contribution:submit',
        'contribution:review', 'contribution:merge', 'world:report', 'moderation:decide', 'concept:read', 'concept:write', 'guide:propose',
    ];
    public const PRESELECTED = [
        self::READ, 'draft:write', 'assets:write', 'preview:read', 'release:submit',
        'contribution:create', 'contribution:submit', 'world:report', 'concept:read', 'concept:write', 'guide:propose',
    ];
    public const ALL = [
        self::READ, 'draft:write', 'assets:write', 'preview:read', 'release:submit',
        'release:publish', 'release:rollback', 'world:share', 'world:share:revoke',
        'community:publish', 'contribution:create', 'contribution:submit', 'contribution:review',
        'contribution:merge', 'world:report', 'jobs:work', 'moderation:decide', 'concept:read', 'concept:write', 'guide:propose',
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
            return [self::READ, 'draft:write', 'assets:write', 'preview:read', 'jobs:work', 'concept:read', 'concept:write', 'guide:propose'];
        }

        return empty($_ENV['OPERATOR_USER_IDS'])
            ? array_values(array_diff(self::REMOTE, ['moderation:decide']))
            : self::REMOTE;
    }

    public static function isOperator(int $userId): bool
    {
        return in_array((string) $userId, array_map('trim', explode(',', $_ENV['OPERATOR_USER_IDS'] ?? '')), true);
    }

    public static function allowed(int $userId, array $requested): array
    {
        $allowed = self::available();
        if (!self::isOperator($userId)) {
            $allowed = array_diff($allowed, ['moderation:decide']);
        }

        return array_values(array_intersect($allowed, $requested));
    }
}
