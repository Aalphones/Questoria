<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Audit;
use App\Auth\Scopes;
use App\Database\Connection;
use DomainException;
use PDO;
use PDOStatement;
use Throwable;

/**
 * Freigaben und Sichtbarkeit einer Welt (ADR-028). Nur der Owner teilt, widerruft und schaltet die
 * Sichtbarkeit um; nur der Empfänger verlässt eine Freigabe. Spielbar wird eine Welt dadurch erst über
 * `Access::visibleRelease`, das jede Anfrage neu prüft.
 */
final readonly class Sharing
{
    private PDO $db;

    public function __construct(private Access $access)
    {
        $this->db = Connection::pdo();
    }

    private function query(string $sql, array $params): PDOStatement
    {
        $statement = $this->db->prepare($sql);
        $statement->execute($params);
        return $statement;
    }

    private function transaction(callable $action): array
    {
        $this->db->beginTransaction();
        try {
            $result = $action();
            $this->db->commit();
            return $result;
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $error;
        }
    }

    // MySQL ignoriert bei ascii_bin und unicode_ci nachgestellte Leerzeichen.
    private static function checkName(string $value): void
    {
        if ($value === '' || rtrim($value) !== $value) {
            throw new DomainException('not_found');
        }
    }

    private function owned(string $world, bool $lock): array
    {
        self::checkName($world);
        return $this->query(
            "SELECT policy_revision, active_release_id FROM worlds WHERE world_id = ? AND owner_id = ? AND blocked = 0
             AND status IN ('reserved','active')" . ($lock ? ' FOR UPDATE' : ''),
            [$world, $this->access->accountId],
        )->fetch() ?: throw new DomainException('not_found');
    }

    /** @return array{id: int, username: string} */
    private function user(string $username): array
    {
        self::checkName($username);
        $row = $this->query('SELECT id, username FROM users WHERE username = ?', [$username])->fetch()
            ?: throw new DomainException('not_found');
        return ['id' => (int) $row['id'], 'username' => $row['username']];
    }

    private function audit(string $action, string $target, ?string $reason = null): void
    {
        (new Audit($this->db))->record($this->access->accountId, $action, $target, $reason);
    }

    public function describe(string $world): array
    {
        self::checkName($world);
        $role = $this->access->role($world);
        $row = $this->query('SELECT visibility, policy_revision, blocked FROM worlds WHERE world_id = ?', [$world])->fetch();
        $result = ['world_id' => $world, 'role' => $role, 'visibility' => $row['visibility']];
        if ($role !== 'owner') {
            return $result;
        }
        $result['blocked'] = (bool) $row['blocked'];
        if ($result['blocked']) {
            $reason = $this->query(
                "SELECT reason FROM moderation_actions WHERE world_id = ? AND asset_id IS NULL
                 AND action = 'block_world' ORDER BY id DESC LIMIT 1",
                [$world],
            )->fetchColumn();
            $result['block_reason'] = $reason === false ? null : $reason;
        }
        $count = $this->query(
            "SELECT COUNT(*) FROM world_grants WHERE world_id = ? AND permission = 'play' AND status = 'active'",
            [$world],
        )->fetchColumn();
        return $result + ['policy_revision' => (int) $row['policy_revision'], 'share_count' => (int) $count];
    }

    public function share(string $world, string $username, string $key): array
    {
        $this->access->requireScope('world:share');
        $owner = $this->access->accountId;
        return $this->transaction(function () use ($world, $username, $key, $owner) {
            $this->owned($world, true);
            return OwnerRequests::once($owner, $world, $key, ['share', $username], function () use ($world, $username, $owner) {
                $target = $this->user($username);
                if ($target['id'] === $owner) {
                    throw new DraftError('self_share', '/username');
                }
                // created_at vor status zuweisen: MySQL wertet die Zuweisungen von links nach rechts aus.
                $this->query(
                    "INSERT INTO world_grants (world_id, user_id, permission, status) VALUES (?, ?, 'play', 'active')
                     ON DUPLICATE KEY UPDATE created_at = IF(status = 'active', created_at, CURRENT_TIMESTAMP),
                     revoked_at = NULL, status = 'active'",
                    [$world, $target['id']],
                );
                $since = $this->query(
                    "SELECT created_at FROM world_grants WHERE world_id = ? AND user_id = ? AND permission = 'play'",
                    [$world, $target['id']],
                )->fetchColumn();
                $this->audit('world.share', "$world:{$target['id']}");
                return ['world_id' => $world, 'username' => $target['username'], 'since' => $since];
            });
        });
    }

    public function shares(string $world, ?string $cursor): array
    {
        $this->access->requireScope('world:share');
        $this->owned($world, false);
        $items = $this->query(
            "SELECT u.username, g.created_at AS since FROM world_grants g JOIN users u ON u.id = g.user_id
             WHERE g.world_id = ? AND g.permission = 'play' AND g.status = 'active' ORDER BY g.created_at, u.username",
            [$world],
        )->fetchAll();
        return (new DraftReader($this->access))->page($items, ['list_world_shares', $world], $cursor);
    }

    public function revoke(string $world, string $username): array
    {
        $this->access->requireScope('world:share:revoke');
        return $this->transaction(function () use ($world, $username) {
            $this->owned($world, true);
            $target = $this->user($username);
            $status = $this->query(
                "SELECT status FROM world_grants WHERE world_id = ? AND user_id = ? AND permission = 'play' FOR UPDATE",
                [$world, $target['id']],
            )->fetchColumn() ?: throw new DomainException('not_found');
            if ($status === 'active') {
                $this->query(
                    "UPDATE world_grants SET status = 'revoked', revoked_at = CURRENT_TIMESTAMP
                     WHERE world_id = ? AND user_id = ? AND permission = 'play'",
                    [$world, $target['id']],
                );
                $this->audit('world.share.revoke', "$world:{$target['id']}");
            }
            return ['world_id' => $world, 'username' => $target['username'], 'status' => 'revoked'];
        });
    }

    public function leave(string $world): array
    {
        $this->access->requireScope(Scopes::READ);
        self::checkName($world);
        return $this->transaction(function () use ($world) {
            $left = $this->query(
                "UPDATE world_grants SET status = 'revoked', revoked_at = CURRENT_TIMESTAMP
                 WHERE world_id = ? AND user_id = ? AND permission = 'play' AND status = 'active'",
                [$world, $this->access->accountId],
            )->rowCount();
            if ($left === 0) {
                throw new DomainException('not_found');
            }
            $this->audit('world.leave', $world);
            return ['world_id' => $world, 'status' => 'left'];
        });
    }

    public function visibility(string $world, int $expected, string $visibility, string $title): array
    {
        $this->access->requireScope('community:publish');
        if (!in_array($visibility, ['private', 'community'], true)) {
            throw new DraftError('invalid_visibility', '/visibility');
        }
        return $this->transaction(function () use ($world, $expected, $visibility, $title) {
            $row = $this->owned($world, true);
            $revision = (int) $row['policy_revision'];
            if ($revision !== $expected) {
                throw new DraftError('REVISION_CONFLICT', '/expected_policy_revision', $revision);
            }
            if ($row['active_release_id'] === null) {
                throw new DraftError('not_published', '/world_id');
            }
            $definition = $this->query(
                "SELECT definition FROM release_objects WHERE world_id = ? AND release_id = ? AND kind = 'world' AND object_id = ?",
                [$world, $row['active_release_id'], $world],
            )->fetchColumn();
            $published = json_decode($definition ?: '{}', true, flags: JSON_THROW_ON_ERROR)['title'] ?? null;
            if (!is_string($published) || $title !== $published) {
                throw new DraftError('title_mismatch', '/confirm_title');
            }
            if ($visibility === 'community') {
                CommunityGate::admit($world, $row['active_release_id']);
            }
            $this->query(
                "UPDATE worlds SET visibility = ?, policy_revision = policy_revision + 1,
                 community_since = IF(? = 'community', COALESCE(community_since, CURRENT_TIMESTAMP), NULL)
                 WHERE world_id = ?",
                [$visibility, $visibility, $world],
            );
            CommunityGate::record($world);
            $this->audit('world.visibility', $world, $visibility);
            return ['world_id' => $world, 'visibility' => $visibility, 'policy_revision' => $revision + 1];
        });
    }
}
