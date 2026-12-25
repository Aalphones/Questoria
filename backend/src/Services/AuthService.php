<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\Scopes;
use App\Database\Connection;
use App\Exceptions\ApiException;
use App\Http\SessionCookie;
use App\Middleware\JwtAuthMiddleware;
use App\Repositories\UserRepository;

final class AuthService
{
    // Feste Vergleichsgroesse fuer den Fall "Konto unbekannt". Der Klartext
    // spielt keine Rolle, nur die Rechenzeit von password_verify().
    private const DUMMY_HASH = '$2y$12$icmH3BfTbjt2qmFPgbrCpOcFd3WgyBfC..YbX3.OKYUg0QYXQJAp.';

    private const CREDENTIALS_REJECTED = 'Name oder Passwort stimmt nicht';

    private readonly UserRepository $users;
    private readonly JwtAuthMiddleware $tokens;

    public function __construct(?UserRepository $users = null, ?JwtAuthMiddleware $tokens = null)
    {
        $this->users = $users ?? new UserRepository();
        $this->tokens = $tokens ?? JwtAuthMiddleware::fromEnvironment();
    }

    /** Login und OAuth-Zustimmung verwenden dieselbe Sperre pro Name und Anschluss. */
    public function login(string $login, string $password, ?callable $onAuthenticated = null): array
    {
        $login = trim($login);
        $key = hash('sha256', mb_strtolower($login) . "\0" . ($_SERVER['REMOTE_ADDR'] ?? ''));
        $db = Connection::pdo();
        $result = $this->users->transaction(function () use ($db, $key, $login, $password, $onAuthenticated) {
            // Der Schreibzugriff serialisiert auch die ersten beiden gleichzeitigen Versuche.
            $db->prepare(
                'INSERT INTO login_failures (key_hash, window_start, failures) VALUES (?, UTC_TIMESTAMP(), 0)
                 ON DUPLICATE KEY UPDATE failures = IF(window_start <= UTC_TIMESTAMP() - INTERVAL 15 MINUTE, 0, failures),
                 window_start = IF(failures = 0, UTC_TIMESTAMP(), window_start)',
            )->execute([$key]);
            $count = $db->prepare('SELECT failures FROM login_failures WHERE key_hash = ?');
            $count->execute([$key]);
            if ((int) $count->fetchColumn() >= 10) {
                throw new ApiException(429, 'Zu viele Anmeldeversuche. Bitte nach 15 Minuten erneut versuchen.');
            }

            $user = $this->users->findByLogin($login);
            if (!password_verify($password, $user['password_hash'] ?? self::DUMMY_HASH) || !$user) {
                $db->prepare('UPDATE login_failures SET failures = failures + 1 WHERE key_hash = ?')->execute([$key]);
                // Erst nach dem Commit ablehnen, sonst ginge der Fehlversuch verloren.
                return null;
            }
            $id = (int) $user['id'];
            $current = $this->users->lock($id);
            $column = str_contains($login, '@') ? 'email' : 'username';
            if ($current['password_hash'] !== $user['password_hash'] || $current[$column] !== $user[$column]) {
                throw new ApiException(401, self::CREDENTIALS_REJECTED);
            }
            $db->prepare('DELETE FROM login_failures WHERE key_hash = ?')->execute([$key]);
            if ($current['blocked_at'] !== null) {
                return false;
            }
            $this->users->touchLastLogin($id);
            // Ein gleichzeitiger Widerruf muss die neu gebundene OAuth-Anfrage bereits sehen.
            if ($onAuthenticated !== null) {
                $onAuthenticated($id);
            }
            return $current;
        });
        $db->exec('DELETE FROM login_failures WHERE window_start <= UTC_TIMESTAMP() - INTERVAL 15 MINUTE');
        if ($result === null) {
            throw new ApiException(401, self::CREDENTIALS_REJECTED);
        }
        if ($result === false) {
            throw new ApiException(403, 'Dieses Konto ist gesperrt');
        }
        return [
            'user' => $this->publicUser($result),
            'token' => $this->issue((int) $result['id'], (int) $result['sessions_from']),
        ];
    }

    public function issue(int $id, int $sessionsFrom): string
    {
        $now = time();
        return $this->tokens->issue([
            'sub' => $id,
            'iat' => $now,
            'exp' => $now + SessionCookie::LIFETIME_SECONDS,
            // Auch vor dem Widerruf in derselben Sekunde ausgestellte Cookies verlieren ihre Gültigkeit.
            'sf' => $sessionsFrom,
        ]);
    }

    public function userFromToken(string $token): array
    {
        $claims = $this->tokens->verify($token);
        $user = $this->users->findById((int) ($claims['sub'] ?? 0));
        if (!$user || $user['blocked_at'] !== null || ($claims['iat'] ?? -1) < (int) $user['sessions_from']
            || ($claims['sf'] ?? 0) !== (int) $user['sessions_from']) {
            throw new ApiException(401, 'Nicht angemeldet');
        }
        return $this->publicUser($user);
    }

    public function publicUser(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'username' => (string) $row['username'],
            'email' => $row['email'],
            'is_admin' => Scopes::isOperator((int) $row['id']),
            'role' => Scopes::role((int) $row['id'], $row['role']),
        ];
    }
}
