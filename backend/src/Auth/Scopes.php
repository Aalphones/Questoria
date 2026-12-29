<?php

declare(strict_types=1);

namespace App\Auth;

use App\Database\Connection;

/**
 * Einzige Stelle, die bestimmt, was ein Konto per MCP darf (ADR-054). Die Rolle setzt die Obergrenze, am Konto
 * abgeschaltete Rechte verkleinern sie. Zustimmung und Schalter der Verbindung kommen über `$requested` dazu.
 */
final class Scopes
{
    public const READ = 'content:read';
    public const LEARNING_READ = 'learning:read';
    public const LEARNING_WRITE = 'learning:write';
    public const ALL = [
        self::READ, 'draft:write', 'assets:write', 'preview:read', 'release:submit', 'release:publish', 'release:rollback',
        'jobs:work', 'world:share', 'world:share:revoke', 'community:publish', 'contribution:create', 'contribution:submit',
        'contribution:review', 'contribution:merge', 'world:report', 'moderation:decide', 'concept:read', 'concept:write', 'guide:propose',
        'development:read', 'development:propose', 'development:work', 'development:approve', 'users:manage', 'guide:manage',
        self::LEARNING_READ, self::LEARNING_WRITE,
    ];

    public const OPERATOR = 'betreiber';
    public const AUTHOR = 'autor';
    public const PLAYER = 'spieler';

    private const OPERATOR_ONLY = ['moderation:decide', 'development:work', 'development:approve', 'users:manage', 'guide:manage'];

    public static function local(): bool
    {
        return ($_ENV['APP_ENV'] ?? '') === 'local'
            && (PHP_SAPI === 'cli' || in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true))
            && ($_ENV['DB_HOST'] ?? '') === '127.0.0.1'
            && ($_ENV['DB_PORT'] ?? '3306') === '3306'
            && ($_ENV['DB_NAME'] ?? '') === 'questoria_m1_local'
            && ($_ENV['DB_USER'] ?? '') === 'questoria_m1_local'
            && preg_match('~^https?://(?:localhost|127\.0\.0\.1)(?::\d+)?/?$~D', $_ENV['MCP_ISSUER'] ?? '')
            && Connection::pdo()->query('SELECT DATABASE()')->fetchColumn() === 'questoria_m1_local';
    }

    public static function available(): array
    {
        $scopes = self::local()
            ? [self::READ, 'draft:write', 'assets:write', 'preview:read', 'jobs:work', 'concept:read', 'concept:write', 'guide:propose',
                'development:read', 'development:propose', 'development:work', 'development:approve', 'users:manage', 'guide:manage',
                self::LEARNING_READ, self::LEARNING_WRITE]
            : self::ALL;

        return empty($_ENV['OPERATOR_USER_IDS']) ? array_values(array_diff($scopes, self::OPERATOR_ONLY)) : $scopes;
    }

    /** Obergrenze der Rolle Autor, zugleich alle Rechte, die sich am Konto abschalten lassen. */
    public static function author(): array
    {
        return array_values(array_diff(self::ALL, self::OPERATOR_ONLY));
    }

    public static function isOperator(int $userId): bool
    {
        return in_array((string) $userId, array_map('trim', explode(',', $_ENV['OPERATOR_USER_IDS'] ?? '')), true);
    }

    /** Rolle aus der bereits gelesenen Kontenzeile. Betreiber stehen nicht in der Datenbank. */
    public static function role(int $userId, string $stored): string
    {
        return self::isOperator($userId) ? self::OPERATOR : $stored;
    }

    public static function roleOf(int $userId): string
    {
        $query = Connection::pdo()->prepare('SELECT role FROM users WHERE id = ?');
        $query->execute([$userId]);
        return self::role($userId, (string) $query->fetchColumn());
    }

    public static function allowed(int $userId, array $requested): array
    {
        $query = Connection::pdo()->prepare('SELECT role, disabled_scopes FROM users WHERE id = ? AND blocked_at IS NULL');
        $query->execute([$userId]);
        $account = $query->fetch();
        if (!$account) {
            return [];
        }
        $limit = match (self::role($userId, $account['role'])) {
            self::OPERATOR => self::ALL,
            self::AUTHOR => array_diff(self::author(), explode(' ', $account['disabled_scopes'])),
            default => [],
        };

        return array_values(array_intersect(self::available(), $limit, $requested));
    }
}
