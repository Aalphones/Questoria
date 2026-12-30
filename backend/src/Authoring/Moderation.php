<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Audit;
use App\Auth\Scopes;
use App\Database\Connection;
use DomainException;
use PDO;
use PDOStatement;

final readonly class Moderation
{
    public const CATEGORIES = ['rights', 'inappropriate', 'broken', 'spam', 'other'];
    public const STATUSES = ['open', 'actioned', 'dismissed'];
    public const ACTIONS = ['block_world', 'unblock_world', 'block_asset', 'unblock_asset', 'dismiss'];
    public const DAILY_LIMIT = 5;
    private PDO $db;

    public function __construct(private Access $access)
    {
        $this->db = Connection::pdo();
    }

    private function query(string $sql, array $params): PDOStatement
    {
        $query = $this->db->prepare($sql);
        $query->execute($params);
        return $query;
    }

    private function transaction(callable $operation): array
    {
        $this->db->beginTransaction();
        try {
            $result = $operation();
            $this->db->commit();
            return $result;
        } finally {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
        }
    }

    private static function reason(string $reason): string
    {
        if (!preg_match('/\S/u', $reason) || str_contains($reason, "\0") || mb_strlen($reason) > 1000) {
            throw new DraftError('INVALID_ARGUMENT', '/reason');
        }
        return trim($reason);
    }

    public function removeSharedAsset(string $asset, string $reason): array
    {
        $this->access->requireScope('assets:write');
        $reason = self::reason($reason);
        $account = $this->access->accountId;
        if (!preg_match(AssetValidator::ID, $asset)) {
            throw new DomainException('not_found');
        }
        return $this->transaction(function () use ($asset, $reason, $account): array {
            $update = $this->query(
                "UPDATE world_assets SET status = 'blocked' WHERE asset_id = ? AND shared = 1 AND status = 'ready'
                 AND (owner_id = ? OR ? = 1)",
                [$asset, $account, (int) Scopes::isOperator($account)],
            );
            if (!$update->rowCount()) {
                throw new DomainException('not_found');
            }
            $this->query(
                'DELETE c FROM task_set_checks c JOIN task_sets s ON s.set_id = c.set_id
                 JOIN world_assets a ON a.world_id = s.world_id WHERE a.asset_id = ?',
                [$asset],
            );
            (new Audit($this->db))->record($this->access->actorId, 'remove_shared_asset', $asset, $reason);
            return ['asset_id' => $asset, 'status' => 'blocked'];
        });
    }

    public function usedToday(): int
    {
        return (int) $this->query(
            'SELECT COUNT(*) FROM reports WHERE reporter_id = ? AND created_at >= UTC_DATE()',
            [$this->access->accountId],
        )->fetchColumn();
    }

    public function report(string $world, ?string $release, string $category, string $reason): array
    {
        if (!in_array($category, self::CATEGORIES, true)) {
            throw new DraftError('INVALID_ARGUMENT', '/category');
        }
        $reason = self::reason($reason);
        return $this->transaction(function () use ($world, $release, $category, $reason) {
            $user = $this->access->accountId;
            // Sitzung und alle MCP-Verbindungen teilen sich dieselbe Tagesgrenze.
            $this->query('SELECT id FROM users WHERE id = ? FOR UPDATE', [$user]);
            $this->access->reportable($world, $release);
            if ($this->usedToday() >= self::DAILY_LIMIT) {
                throw new DraftError('RATE_LIMITED', '', hint: 'Ab 00:00 UTC wieder melden.');
            }
            $id = bin2hex(random_bytes(16));
            $this->query(
                'INSERT INTO reports (report_id, reporter_id, world_id, release_id, category, reason, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(6))',
                [$id, $user, $world, $release, $category, $reason],
            );
            return ['report_id' => $id, 'status' => 'open'];
        });
    }

    private function requireOperator(): void
    {
        $this->access->requireScope('moderation:decide');
        if (!Scopes::isOperator($this->access->accountId)) {
            throw new DomainException('forbidden');
        }
    }

    public function list(string $status, ?string $cursor): array
    {
        $this->requireOperator();
        if (!in_array($status, self::STATUSES, true)) {
            throw new DraftError('INVALID_ARGUMENT', '/status');
        }
        // Der letzte Fall bleibt als Anker gültig, auch wenn er inzwischen entschieden wurde.
        $params = [$status];
        $after = '';
        if ($cursor !== null) {
            $time = $this->query('SELECT created_at FROM reports WHERE report_id = ?', [$cursor])->fetchColumn();
            if (!$time) {
                throw new DraftError('invalid_cursor', '/cursor');
            }
            $after = ' AND (r.created_at, r.report_id) > (?, ?)';
            $params = [$status, $time, $cursor];
        }
        $items = $this->query(
            "SELECT r.report_id, r.world_id, r.release_id, r.category, r.reason, r.status, r.created_at,
             a.action AS last_action, a.asset_id FROM reports r LEFT JOIN moderation_actions a
             ON a.id = (SELECT MAX(id) FROM moderation_actions WHERE report_id = r.report_id)
             WHERE r.status = ?$after ORDER BY r.created_at, r.report_id LIMIT 51",
            $params,
        )->fetchAll(PDO::FETCH_ASSOC);
        return ['items' => array_slice($items, 0, 50), 'next_cursor' => isset($items[50]) ? $items[49]['report_id'] : null];
    }

    public function decide(string $id, string $action, string $reason, ?string $asset): array
    {
        $this->requireOperator();
        $reason = self::reason($reason);
        if (!preg_match('/^[a-f0-9]{32}$/D', $id)) {
            throw new DomainException('not_found');
        }
        if (!in_array($action, self::ACTIONS, true)) {
            throw new DraftError('INVALID_ARGUMENT', '/action');
        }
        if (str_ends_with($action, '_asset') !== ($asset !== null) || ($asset !== null && !preg_match(AssetValidator::ID, $asset))) {
            throw new DraftError('INVALID_ARGUMENT', '/asset_id');
        }
        return $this->transaction(function () use ($id, $action, $reason, $asset) {
            $report = $this->query(
                'SELECT world_id, status FROM reports WHERE report_id = ? FOR UPDATE',
                [$id],
            )->fetch() ?: throw new DomainException('not_found');
            $world = $report['world_id'];
            $undo = str_starts_with($action, 'unblock_');
            if ($report['status'] !== ($undo ? 'actioned' : 'open')) {
                throw new DraftError('report_conflict', '/report_id');
            }
            $this->query('SELECT world_id FROM worlds WHERE world_id = ? FOR UPDATE', [$world]);
            if ($undo) {
                // Ein alter Fall darf keine neuere Sperre desselben Ziels aufheben.
                $last = $this->query(
                    "SELECT report_id FROM moderation_actions WHERE world_id = ? AND asset_id <=> ?
                     AND action <> 'dismiss' ORDER BY id DESC LIMIT 1 FOR UPDATE",
                    [$world, $asset],
                )->fetchColumn();
                if ($last !== $id) {
                    throw new DraftError('report_conflict', '/report_id');
                }
            }
            if ($action !== 'dismiss') {
                $this->changeBlock($world, $asset, $undo);
            }
            $status = $action === 'dismiss' ? 'dismissed' : 'actioned';
            $operator = $this->access->accountId;
            $this->query(
                'INSERT INTO moderation_actions (operator_id, report_id, action, world_id, asset_id, reason, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(6))',
                [$operator, $id, $action, $world, $asset, $reason],
            );
            $this->query('UPDATE reports SET status = ? WHERE report_id = ?', [$status, $id]);
            (new Audit($this->db))->record($this->access->actorId, $action, $id, $reason);
            return ['report_id' => $id, 'status' => $status, 'action' => $action];
        });
    }

    private function changeBlock(string $world, ?string $asset, bool $undo): void
    {
        $update = $asset === null
            ? $this->query('UPDATE worlds SET blocked = ? WHERE world_id = ? AND blocked = ?', [(int) !$undo, $world, (int) $undo])
            : $this->query(
                'UPDATE world_assets SET status = ? WHERE world_id = ? AND asset_id = ? AND status = ?',
                [$undo ? 'ready' : 'blocked', $world, $asset, $undo ? 'blocked' : 'ready'],
            );
        if (!$update->rowCount()) {
            throw new DraftError('report_conflict', $asset === null ? '/report_id' : '/asset_id');
        }
    }
}
