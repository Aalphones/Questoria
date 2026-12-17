<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Audit;
use App\Database\Connection;
use DomainException;
use PDOStatement;

final readonly class ReleaseWorkflow
{
    private Releases $releases;

    public function __construct(private Access $access)
    {
        $this->releases = new Releases($access);
    }

    private function query(string $sql, array $params): PDOStatement
    {
        $statement = Connection::pdo()->prepare($sql);
        $statement->execute($params);
        return $statement;
    }

    private static function checkText(string $value, string $path): void
    {
        if (trim($value) === '' || strlen($value) > 65535) {
            throw new DraftError('invalid_text', $path);
        }
    }

    public function submit(string $draft, int $revision, string $hash, string $summary): array
    {
        $this->access->requireScope('release:submit');
        self::checkText($summary, '/summary');
        return $this->releases->transaction(function () use ($draft, $revision, $hash, $summary) {
            $package = $this->releases->package($draft, $revision, $hash);
            $manifest = $package['manifest'];
            $review = bin2hex(random_bytes(16));
            $this->query(
                'INSERT INTO release_reviews (review_id, world_id, draft_id, revision, validation_hash, package_id, summary, created_by)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [$review, $manifest['world_id'], $draft, $revision, $hash, $package['package_id'], $summary, $this->access->accountId],
            );
            unset($manifest['draft_id'], $manifest['revision'], $manifest['validation_hash']);
            return ['review_id' => $review, 'manifest' => $manifest];
        });
    }

    public function publish(string $review, int $revision, string $key): array
    {
        $this->access->requireScope('release:publish');
        if (!preg_match('/^[a-f0-9]{32}$/D', $review)) {
            throw new DomainException('not_found');
        }
        $owner = $this->access->accountId;
        $draft = $this->query(
            'SELECT draft_id FROM release_reviews WHERE review_id = ? AND created_by = ?',
            [$review, $owner],
        )->fetchColumn() ?: throw new DomainException('not_found');

        return $this->releases->transaction(function () use ($review, $revision, $key, $owner, $draft) {
            // Gleiche Sperrreihenfolge wie bei Änderungen und Einreichung. Erst danach den Review lesen.
            $row = $this->query(
                'SELECT world_id, status, revision, base_release_id FROM drafts WHERE draft_id = ? AND created_by = ? FOR UPDATE',
                [$draft, $owner],
            )->fetch() ?: throw new DomainException('not_found');
            $world = $row['world_id'];
            $active = $this->releases->lockWorld($world);
            return $this->once($world, $key, ['publish', $review, $revision], function () use ($review, $revision, $draft, $row, $active, $owner) {
                $submission = $this->query(
                    'SELECT status, revision, package_id FROM release_reviews WHERE review_id = ? AND draft_id = ? AND created_by = ? FOR UPDATE',
                    [$review, $draft, $owner],
                )->fetch() ?: throw new DomainException('not_found');
                if ($submission['status'] !== 'pending' || $row['status'] !== 'open'
                    || $revision !== (int) $row['revision'] || $revision !== (int) $submission['revision']) {
                    throw new DraftError('REVISION_CONFLICT', '/approved_revision', (int) $row['revision']);
                }
                if ($row['base_release_id'] !== $active) {
                    throw new DraftError('base_conflict', '/review_id');
                }
                $result = $this->releases->activate($submission['package_id'], $active);
                $this->query(
                    "UPDATE release_reviews SET status = 'published', published_release_id = ? WHERE review_id = ?",
                    [$result['release_id'], $review],
                );
                $this->query("UPDATE drafts SET status = 'closed' WHERE draft_id = ?", [$draft]);
                $this->query("UPDATE release_reviews SET status = 'invalid' WHERE draft_id = ? AND status = 'pending'", [$draft]);
                (new Audit(Connection::pdo()))->record($owner, 'release.publish', $result['release_id']);
                return $result;
            });
        });
    }

    public function rollback(string $world, string $release, string $reason, string $key): array
    {
        $this->access->requireScope('release:rollback');
        self::checkText($reason, '/reason');
        if (rtrim($world) !== $world || !preg_match('/^[a-f0-9]{32}$/D', $release)) {
            throw new DomainException('not_found');
        }
        return $this->releases->transaction(function () use ($world, $release, $reason, $key) {
            if ($this->releases->lockWorld($world) === null) {
                throw new DomainException('not_found');
            }
            return $this->once($world, $key, ['rollback', $release, $reason], function () use ($world, $release, $reason) {
                $target = $this->query(
                    'SELECT 1 FROM world_releases WHERE world_id = ? AND release_id = ?',
                    [$world, $release],
                )->fetchColumn();
                if (!$target) {
                    throw new DomainException('not_found');
                }
                $this->query('UPDATE worlds SET active_release_id = ? WHERE world_id = ?', [$release, $world]);
                (new Audit(Connection::pdo()))->record($this->access->accountId, 'release.rollback', $release, $reason);
                return ['world_id' => $world, 'release_id' => $release];
            });
        });
    }

    // Die Welt ist bereits gesperrt. Wiederholungen dürfen auch nach einem weiteren Wechsel nichts umstellen.
    private function once(string $world, string $key, array $input, callable $action): array
    {
        if (trim($key) === '' || strlen($key) > 255) {
            throw new DraftError('invalid_key', '/idempotency_key');
        }
        $request = [$this->access->accountId, $world, $key];
        $hash = hash('sha256', json_encode($input, JSON_THROW_ON_ERROR), true);
        $previous = $this->query(
            'SELECT request_hash, response FROM release_requests WHERE user_id = ? AND world_id = ? AND idempotency_key = ?',
            $request,
        )->fetch();
        if ($previous) {
            if ($previous['request_hash'] !== $hash) {
                throw new DraftError('key_reused', '/idempotency_key');
            }
            return json_decode($previous['response'], true, flags: JSON_THROW_ON_ERROR);
        }
        $result = $action();
        $this->query(
            'INSERT INTO release_requests (user_id, world_id, idempotency_key, request_hash, response) VALUES (?, ?, ?, ?, ?)',
            [...$request, $hash, json_encode($result, JSON_THROW_ON_ERROR)],
        );
        return $result;
    }

    public function history(string $world, ?string $cursor): array
    {
        $this->access->ownWorld($world);
        $items = $this->query(
            'SELECT r.release_id, r.predecessor_id, r.created_at, r.release_id = w.active_release_id AS active
             FROM world_releases r JOIN worlds w ON w.world_id = r.world_id
             WHERE r.world_id = ? AND w.owner_id = ? AND w.blocked = 0 ORDER BY r.created_at DESC, r.release_id DESC',
            [$world, $this->access->accountId],
        )->fetchAll();
        foreach ($items as $index => $item) {
            $items[$index]['active'] = (bool) $item['active'];
        }
        return (new DraftReader($this->access))->page($items, ['list_releases', $world], $cursor);
    }
}
