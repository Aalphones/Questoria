<?php

declare(strict_types=1);

namespace App\Repositories;

use App\Auth\Scopes;
use App\Database\Connection;
use App\Exceptions\ApiException;
use PDOException;
use Throwable;

final class UserRepository
{
    private const COLUMNS = 'id, username, email, password_hash, role, disabled_scopes, blocked_at, sessions_from';

    public function transaction(callable $operation): mixed
    {
        $db = Connection::pdo();
        $db->beginTransaction();
        try {
            $result = $operation();
            $db->commit();
            return $result;
        } catch (Throwable $failure) {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
            if ($failure instanceof PDOException && ($failure->errorInfo[1] ?? null) === 1062) {
                throw new ApiException(409, 'Anmeldename oder E-Mail ist schon vergeben', $failure);
            }
            throw $failure;
        }
    }

    public function findByEmail(string $email): ?array
    {
        return $this->findByLogin($email);
    }

    public function findByLogin(string $login): ?array
    {
        $column = str_contains($login, '@') ? 'email' : 'username';
        $query = Connection::pdo()->prepare('SELECT ' . self::COLUMNS . " FROM users WHERE $column = ? LIMIT 1");
        $query->execute([$login]);
        return $query->fetch() ?: null;
    }

    public function findById(int $userId, bool $lock = false): ?array
    {
        $query = Connection::pdo()->prepare(
            'SELECT ' . self::COLUMNS . ' FROM users WHERE id = ?' . ($lock ? ' FOR UPDATE' : ''),
        );
        $query->execute([$userId]);
        return $query->fetch() ?: null;
    }

    public function lock(int $userId): array
    {
        return $this->findById($userId, true) ?? throw new ApiException(404, 'Nutzer nicht gefunden');
    }

    public function managedUsers(?int $id = null): array
    {
        $query = Connection::pdo()->prepare(
            'SELECT u.id, p.id AS profile_id, u.username, u.email, COALESCE(p.display_name, u.username) AS display_name,
             p.avatar, u.role, u.disabled_scopes, u.blocked_at IS NOT NULL AS blocked, u.created_at, u.last_login FROM users u
             LEFT JOIN player_profiles p ON p.id = (SELECT MIN(id) FROM player_profiles WHERE user_id = u.id)'
            . ($id === null ? ' ORDER BY u.username' : ' WHERE u.id = ?'),
        );
        $query->execute($id === null ? [] : [$id]);
        $users = [];
        foreach ($query as $row) {
            $row['id'] = (int) $row['id'];
            $row['profile_id'] = $row['profile_id'] === null ? null : (int) $row['profile_id'];
            $row['blocked'] = (bool) $row['blocked'];
            $row['is_admin'] = Scopes::isOperator($row['id']);
            $row['role'] = Scopes::role($row['id'], $row['role']);
            $row['disabled_scopes'] = array_values(array_filter(explode(' ', $row['disabled_scopes'])));
            $users[] = $row;
        }
        return $users;
    }

    public function createAccount(array $data): int
    {
        $id = $this->create($data['email'], $data['username'], password_hash($data['password'], PASSWORD_DEFAULT), $data['role']);
        $this->update($id, ['disabled_scopes' => $data['disabled_scopes']]);
        (new ProfileRepository())->create($id, $data['display_name'], null);
        return $id;
    }

    public function update(int $id, array $fields): void
    {
        $set = [];
        $values = [];
        foreach (['username', 'email', 'password_hash', 'role', 'disabled_scopes'] as $key) {
            if (array_key_exists($key, $fields)) {
                $set[] = "$key = ?";
                $values[] = $fields[$key];
            }
        }
        if (isset($fields['blocked'])) {
            $set[] = $fields['blocked'] ? 'blocked_at = COALESCE(blocked_at, UTC_TIMESTAMP())' : 'blocked_at = NULL';
        }
        if ($set) {
            Connection::pdo()->prepare('UPDATE users SET ' . implode(', ', $set) . ' WHERE id = ?')->execute([...$values, $id]);
        }
    }

    /** Die Kontenzeile ist bereits gesperrt. Auch zwei Widerrufe in derselben Sekunde müssen unterscheidbar sein. */
    public function endSessions(int $id): int
    {
        $previous = (int) $this->lock($id)['sessions_from'];
        while ($previous === time()) {
            usleep(max(1, (int) (($previous + 1 - microtime(true)) * 1000000)));
        }
        $now = time();
        Connection::pdo()->prepare('UPDATE users SET sessions_from = ? WHERE id = ?')->execute([$now, $id]);
        return $now;
    }

    public function endAccess(int $id): void
    {
        $this->endSessions($id);
        $db = Connection::pdo();
        $db->prepare("UPDATE oauth_codes SET status = 'denied' WHERE user_id = ? AND status IN ('pending', 'approved')")
            ->execute([$id]);
        $db->prepare('UPDATE mcp_tokens SET revoked = 1 WHERE user_id = ?')->execute([$id]);
    }

    public function delete(int $id): void
    {
        $db = Connection::pdo();
        $db->prepare('DELETE FROM world_grants WHERE user_id = ?')->execute([$id]);
        try {
            $db->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
        } catch (PDOException $failure) {
            if ($failure->getCode() === '23000') {
                throw new ApiException(409, 'Dieser Nutzer hat eigene Welten oder Beiträge. Sperre ihn stattdessen.', $failure);
            }
            throw $failure;
        }
    }

    public function create(?string $email, string $username, string $passwordHash, string $role): int
    {
        $statement = Connection::pdo()->prepare(
            'INSERT INTO users (username, email, password_hash, role)'
            . ' VALUES (:username, :email, :password_hash, :role)',
        );
        $statement->execute([
            'username' => $username,
            'email' => $email,
            'password_hash' => $passwordHash,
            'role' => $role,
        ]);

        return (int) Connection::pdo()->lastInsertId();
    }

    public function touchLastLogin(int $userId): void
    {
        $statement = Connection::pdo()->prepare(
            'UPDATE users SET last_login = NOW() WHERE id = :id',
        );
        $statement->execute(['id' => $userId]);
    }
}
