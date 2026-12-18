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
 * Beiträge zu fremden Welten: einreichen, auflisten, lesen und zurückziehen. Angelegt und bearbeitet wird der
 * Beitragsentwurf über `Drafts`, mit denselben Werkzeugen wie ein Owner-Entwurf.
 */
final readonly class Contributions
{
    public const STATUSES = ['draft', 'submitted', 'changes_requested', 'rejected', 'withdrawn', 'approved', 'merged'];
    private const SUBMITTABLE = ['draft', 'changes_requested'];
    private const FINAL = ['rejected', 'withdrawn', 'merged'];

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

    private static function checkText(string $value, string $path): void
    {
        if (trim($value) === '' || strlen($value) > 65535) {
            throw new DraftError('invalid_text', $path);
        }
    }

    /**
     * Friert eine vollständig geprüfte Revision samt Diff-Hash und Nutzungsfreigabe der neuen Medien ein.
     *
     * @param list<array{asset_id: string, license: string, grants_world_use: bool}> $rights
     */
    public function submit(string $id, int $revision, string $hash, string $summary, string $storyImpact, array $rights): array
    {
        $reader = $this->access->readerFor('contribution:submit');
        self::checkText($summary, '/summary');
        self::checkText($storyImpact, '/story_impact');
        $row = $this->access->contribution($id);
        return $this->transaction(function () use ($reader, $row, $revision, $hash, $summary, $storyImpact, $rights) {
            $id = $row['contribution_id'];
            $draft = $row['draft_id'];
            $world = $row['world_id'];
            // Sperrreihenfolge wie bei Entwurfsänderungen: zuerst der Entwurf, dann Beitrag und Welt.
            $this->query('SELECT 1 FROM drafts WHERE draft_id = ? AND created_by = ? FOR UPDATE', [$draft, $this->access->accountId]);
            $scope = $this->access->contributionDraft($world, $draft, true);
            $current = $this->query('SELECT * FROM contributions WHERE contribution_id = ?', [$id])->fetch();
            $response = ['contribution_id' => $id, 'status' => 'submitted', 'revision' => $revision];
            if ($current['status'] === 'submitted' && (int) $current['submitted_revision'] === $revision
                && hash_equals((string) $current['validation_hash'], $hash)) {
                return $response + ['diff_hash' => $current['diff_hash']];
            }
            if (!in_array($current['status'], self::SUBMITTABLE, true)) {
                throw new DraftError('contribution_closed', '/contribution_id');
            }
            $snapshot = (new DraftValidator($reader))->inspect($draft, $revision, 'full');
            if ($snapshot['report']['blockers'] || !hash_equals($snapshot['report']['hash'], $hash)) {
                throw new DraftError('validation_failed', '/validation_hash');
            }
            $diff = (new DraftReader($reader))->diff($draft, $revision);
            $touched = [...$diff['added'], ...$diff['changed'], ...$diff['removed']];
            if ($touched === []) {
                throw new DraftError('empty_contribution', '/contribution_id');
            }
            foreach ($touched as $key) {
                if (!in_array(explode('/', $key, 2)[0], $scope['allowed_kinds'], true)) {
                    throw new DraftError('kind_not_allowed', '/' . $key);
                }
            }
            $granted = self::rights($rights, $this->newAssets($id, array_keys($snapshot['media'])));
            $diffHash = hash('sha256', json_encode([
                $scope['base_release_id'],
                array_intersect_key($snapshot['objects'], array_flip([...$diff['added'], ...$diff['changed']])),
                $diff['removed'],
            ], JSON_THROW_ON_ERROR));
            $this->query(
                "UPDATE contributions SET status = 'submitted', submitted_revision = ?, diff_hash = ?, validation_hash = ?,
                 summary = ?, story_impact = ?, asset_rights = ?, validation_report = ?, updated_at = UTC_TIMESTAMP()
                 WHERE contribution_id = ?",
                [$revision, $diffHash, $hash, $summary, $storyImpact, json_encode($granted, JSON_THROW_ON_ERROR),
                    json_encode($snapshot['report'], JSON_THROW_ON_ERROR), $id],
            );
            (new Audit($this->db))->record($this->access->accountId, 'contribution.submit', $id, "revision $revision");
            return $response + ['diff_hash' => $diffHash];
        });
    }

    /**
     * Neue Medien eines Beitrags, die sein Entwurf tatsächlich verwendet. Medien des Basisreleases zählen nicht.
     *
     * @param list<string> $used
     * @return list<string>
     */
    private function newAssets(string $contribution, array $used): array
    {
        if ($used === []) {
            return [];
        }
        $marks = implode(',', array_fill(0, count($used), '?'));
        return $this->query(
            "SELECT asset_id FROM world_assets WHERE contribution_id = ? AND owner_id = ? AND asset_id IN ($marks) ORDER BY asset_id",
            [$contribution, $this->access->accountId, ...array_map('strval', $used)],
        )->fetchAll(PDO::FETCH_COLUMN);
    }

    /**
     * Für jedes neue Medium genau eine Freigabe mit Lizenz und ausdrücklicher Nutzung in dieser Welt.
     *
     * @param list<string> $assets
     * @return array<string, array{license: string, grants_world_use: true}>
     */
    private static function rights(array $rights, array $assets): array
    {
        $granted = [];
        foreach ($rights as $index => $entry) {
            $path = "/asset_rights/$index";
            $asset = $entry['asset_id'];
            if (!in_array($asset, $assets, true) || isset($granted[$asset])) {
                throw new DraftError('invalid_asset_rights', "$path/asset_id");
            }
            if (trim($entry['license']) === '' || strlen($entry['license']) > 65535) {
                throw new DraftError('invalid_asset_rights', "$path/license");
            }
            if ($entry['grants_world_use'] !== true) {
                throw new DraftError('invalid_asset_rights', "$path/grants_world_use");
            }
            $granted[$asset] = ['license' => $entry['license'], 'grants_world_use' => true];
        }
        foreach ($assets as $asset) {
            if (!isset($granted[$asset])) {
                throw new DraftError('missing_asset_rights', '/asset_rights', hint: "Freigabe für Medium $asset ergänzen.");
            }
        }
        ksort($granted);
        return $granted;
    }

    /** Eigene Beiträge und eingereichte Beiträge zu eigenen Welten, neueste zuerst. */
    public function list(?string $world, ?string $status, ?string $cursor): array
    {
        $this->access->requireScope(Scopes::READ);
        if ($status !== null && !in_array($status, self::STATUSES, true)) {
            throw new DraftError('invalid_status', '/status');
        }
        $account = $this->access->accountId;
        $rows = $this->query(
            "SELECT c.contribution_id, c.world_id, c.status, c.base_release_id, d.revision, c.submitted_revision,
             c.summary, u.username AS contributor, c.created_at, c.updated_at, c.contributor_id = ? AS is_own
             FROM contributions c
             JOIN drafts d ON d.draft_id = c.draft_id AND d.contribution_id = c.contribution_id
             JOIN worlds w ON w.world_id = c.world_id
             JOIN users u ON u.id = c.contributor_id
             WHERE (c.contributor_id = ? OR (w.owner_id = ? AND w.blocked = 0 AND c.status NOT IN ('draft','withdrawn')))
             AND (? IS NULL OR c.world_id = ?) AND (? IS NULL OR c.status = ?)
             ORDER BY c.updated_at DESC, c.contribution_id",
            [$account, $account, $account, $world, $world, $status, $status],
        )->fetchAll();
        foreach ($rows as $index => $row) {
            $rows[$index]['role'] = $row['is_own'] ? 'contributor' : 'owner';
            $rows[$index]['revision'] = (int) $row['revision'];
            $rows[$index]['submitted_revision'] = $row['submitted_revision'] === null ? null : (int) $row['submitted_revision'];
            unset($rows[$index]['is_own']);
        }
        return (new DraftReader($this->access))->page($rows, ['list_contributions', $world, $status], $cursor);
    }

    /**
     * Ein Beitrag für den Mitwirkenden oder den Owner der Welt: Basis, Revision, Diff mit Story-Auswirkungen,
     * geänderte Definitionen, Prüfbericht, neue Medien mit Lizenz und Konflikte gegen den aktiven Release.
     */
    public function get(string $id): array
    {
        $this->access->requireScope(Scopes::READ);
        [$row, $role] = $this->readable($id);
        $world = $row['world_id'];
        $base = $row['base_release_id'];
        $reader = new DraftReader($this->access);
        $state = $reader->contributionState($world, $row['draft_id'], $base);
        $diff = $state['diff'];
        $objects = array_values(array_intersect_key($state['objects'], array_flip([...$diff['added'], ...$diff['changed']])));
        $active = $this->query('SELECT active_release_id FROM worlds WHERE world_id = ?', [$world])->fetchColumn();
        $submission = null;
        if ($row['submitted_revision'] !== null || $row['summary'] !== null) {
            $submission = [
                'revision' => $row['submitted_revision'] === null ? null : (int) $row['submitted_revision'],
                'diff_hash' => $row['diff_hash'], 'validation_hash' => $row['validation_hash'],
                'summary' => $row['summary'], 'story_impact' => $row['story_impact'],
                'report' => $row['validation_report'] === null ? null
                    : json_decode($row['validation_report'], true, flags: JSON_THROW_ON_ERROR),
            ];
        }
        return [
            'contribution_id' => $row['contribution_id'], 'world_id' => $world, 'status' => $row['status'], 'role' => $role,
            'contributor' => $this->query('SELECT username FROM users WHERE id = ?', [$row['contributor_id']])->fetchColumn(),
            'base_release_id' => $base, 'active_release_id' => $active, 'revision' => (int) $row['revision'],
            'allowed_kinds' => json_decode($row['allowed_kinds'], true, flags: JSON_THROW_ON_ERROR),
            'submission' => $submission, 'diff' => $diff, 'objects' => $objects,
            'assets' => $this->assets($row),
            'decisions' => $this->decisions($row['contribution_id']),
            'conflicts' => $this->conflicts($reader, $world, $base, $active ?: null, [...$diff['added'], ...$diff['changed'], ...$diff['removed']]),
        ];
    }

    /** @return array{0: array, 1: string} */
    private function readable(string $id): array
    {
        try {
            $row = $this->access->contribution($id);
            $this->access->contributionDraft($row['world_id'], $row['draft_id']);
            return [$row, 'contributor'];
        } catch (DomainException $error) {
            if ($error->getMessage() !== 'not_found') {
                throw $error;
            }
        }
        return [$this->access->reviewContribution($id), 'owner'];
    }

    /** Entscheidungen des Owners, älteste zuerst, damit der Mitwirkende Begründungen und angeforderte Änderungen liest. */
    private function decisions(string $id): array
    {
        $items = $this->query(
            'SELECT decision, revision, reason, created_at FROM contribution_decisions WHERE contribution_id = ? ORDER BY id',
            [$id],
        )->fetchAll();
        foreach ($items as $index => $item) {
            $items[$index]['revision'] = (int) $item['revision'];
        }
        return $items;
    }

    /** Neue Medien des Beitrags. Der Owner sieht sie erst nach der Übernahme in seinem eigenen Archiv. */
    private function assets(array $row): array
    {
        $rights = $row['asset_rights'] === null ? [] : json_decode($row['asset_rights'], true, flags: JSON_THROW_ON_ERROR);
        $items = $this->query(
            'SELECT asset_id, roles, origin, license, mime, bytes, LOWER(HEX(sha256)) AS sha256, status FROM world_assets
             WHERE contribution_id = ? AND owner_id = ? AND world_id = ? ORDER BY asset_id',
            [$row['contribution_id'], $row['contributor_id'], $row['world_id']],
        )->fetchAll();
        foreach ($items as $index => $item) {
            $items[$index]['roles'] = json_decode($item['roles'], true, flags: JSON_THROW_ON_ERROR);
            $items[$index]['bytes'] = (int) $item['bytes'];
            $items[$index]['rights'] = $rights[$item['asset_id']] ?? null;
        }
        return $items;
    }

    /**
     * Objekte, die der Beitrag berührt und die sich zwischen Basisrelease und aktivem Release geändert haben.
     * Gleicher Basis- und aktiver Release heißt: keine Konflikte.
     *
     * @param list<string> $touched
     */
    private function conflicts(DraftReader $reader, string $world, string $base, ?string $active, array $touched): array
    {
        if ($active === null || $active === $base) {
            return [];
        }
        $before = $reader->releaseObjects($world, $base);
        $now = $reader->releaseObjects($world, $active);
        $conflicts = [];
        foreach ($touched as $key) {
            $old = $before[$key] ?? null;
            $new = $now[$key] ?? null;
            if ($old === $new) {
                continue;
            }
            $conflicts[] = ['key' => $key, 'reason' => match (true) {
                $new === null => 'removed_since_base',
                $old === null => 'added_since_base',
                default => 'changed_since_base',
            }];
        }
        return $conflicts;
    }

    /**
     * Hebt den eigenen Beitrag auf den aktiven Release: Objekte, die der Beitrag nicht ändert, kommen aus dem neuen
     * Release, seine eigenen Änderungen bleiben. Ändert der neue Release dieselben Objekte anders, bleibt alles
     * unverändert und die Konflikte kommen zurück. Danach ist der Beitrag wieder `draft`; eine Zustimmung verfällt.
     */
    public function rebase(string $id, int $expected, string $release): array
    {
        $this->access->requireScope('contribution:create');
        $row = $this->access->contribution($id);
        return $this->transaction(function () use ($row, $expected, $release) {
            $id = $row['contribution_id'];
            $draft = $row['draft_id'];
            $world = $row['world_id'];
            $locked = $this->query(
                "SELECT revision FROM drafts WHERE draft_id = ? AND created_by = ? AND status = 'open' FOR UPDATE",
                [$draft, $this->access->accountId],
            )->fetchColumn();
            $current = $this->query('SELECT status, base_release_id FROM contributions WHERE contribution_id = ? FOR UPDATE', [$id])->fetch();
            if ($locked === false || in_array($current['status'], self::FINAL, true)) {
                throw new DraftError('contribution_closed', '/contribution_id');
            }
            $revision = (int) $locked;
            $this->access->contributionBase($world, $release);
            if ($revision !== $expected) {
                throw new DraftError('revision_conflict', '/expected_revision', $revision);
            }
            if ($release === $current['base_release_id']) {
                throw new DraftError('base_unchanged', '/new_base_release');
            }
            $objects = MergePlan::load('release', $world, $release);
            $plan = MergePlan::compute(MergePlan::load('release', $world, $current['base_release_id']), MergePlan::load('draft', $world, $draft), $objects);
            if ($plan['conflicts']) {
                throw new DraftError(
                    'MERGE_CONFLICT',
                    '/new_base_release',
                    hint: 'Die genannten Objekte hat der Owner seit der Basis geändert. Beitrag neu auf dem aktiven Release beginnen oder Änderungen angleichen.',
                    details: ['conflicts' => $plan['conflicts']],
                );
            }
            foreach ($plan['writes'] as $key => $json) {
                if ($json === null) {
                    unset($objects[$key]);
                } else {
                    $objects[$key] = $json;
                }
            }
            $this->query('DELETE FROM draft_objects WHERE world_id = ? AND draft_id = ?', [$world, $draft]);
            foreach ($objects as $key => $json) {
                [$kind, $object] = explode('/', (string) $key, 2);
                $this->query(
                    'INSERT INTO draft_objects (world_id, draft_id, kind, object_id, definition) VALUES (?,?,?,?,?)',
                    [$world, $draft, $kind, $object, $json],
                );
            }
            $this->query('UPDATE drafts SET revision = revision + 1, base_release_id = ? WHERE draft_id = ?', [$release, $draft]);
            $this->query(
                "UPDATE contributions SET status = 'draft', base_release_id = ?, submitted_revision = NULL, diff_hash = NULL,
                 validation_hash = NULL, updated_at = UTC_TIMESTAMP() WHERE contribution_id = ?",
                [$release, $id],
            );
            (new Audit($this->db))->record($this->access->accountId, 'contribution.rebase', $id, "base $release");
            return ['contribution_id' => $id, 'status' => 'draft', 'base_release_id' => $release, 'revision' => $revision + 1];
        });
    }

    /** Zieht einen eigenen, noch nicht übernommenen Beitrag zurück. Der Live-Stand bleibt unberührt. */
    public function withdraw(string $id, int $expected): array
    {
        $this->access->requireScope('contribution:submit');
        $row = $this->access->contribution($id);
        return $this->transaction(function () use ($row, $expected) {
            $id = $row['contribution_id'];
            $revision = (int) $this->query(
                'SELECT revision FROM drafts WHERE draft_id = ? AND created_by = ? FOR UPDATE',
                [$row['draft_id'], $this->access->accountId],
            )->fetchColumn();
            $status = $this->query('SELECT status FROM contributions WHERE contribution_id = ? FOR UPDATE', [$id])->fetchColumn();
            if ($revision !== $expected) {
                throw new DraftError('revision_conflict', '/expected_revision', $revision);
            }
            if (in_array($status, self::FINAL, true)) {
                throw new DraftError('contribution_closed', '/contribution_id');
            }
            $this->query(
                "UPDATE contributions SET status = 'withdrawn', updated_at = UTC_TIMESTAMP() WHERE contribution_id = ?",
                [$id],
            );
            $this->query("UPDATE drafts SET status = 'closed' WHERE draft_id = ?", [$row['draft_id']]);
            (new Audit($this->db))->record($this->access->accountId, 'contribution.withdraw', $id);
            return ['contribution_id' => $id, 'status' => 'withdrawn', 'revision' => $revision];
        });
    }
}
