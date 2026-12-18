<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Audit;
use App\Database\Connection;
use DomainException;
use PDO;
use PDOStatement;
use Throwable;

/**
 * Prüfung und Übernahme eingereichter Beiträge durch den Owner der Welt (ADR-028): Zustimmung gilt genau einer
 * Revision mit ihrem Diff-Hash; die Übernahme schreibt nur den geprüften Diff in einen Owner-Entwurf. Erst
 * `publish_release` macht ihn spielbar.
 */
final readonly class ContributionReview
{
    /** Entscheidung → Status des Beitrags danach. */
    public const DECISIONS = ['approve' => 'approved', 'request_changes' => 'changes_requested', 'reject' => 'rejected'];

    /** Lizenzen, unter denen neue Medien eines Beitrags ohne gesonderte Rechteprüfung übernommen werden. */
    public const LICENSES = ['own', 'CC0-1.0', 'CC-BY-4.0'];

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

    /**
     * Sperrt Beitragsentwurf und Beitrag in derselben Reihenfolge wie Änderungen und Einreichung des Mitwirkenden.
     *
     * @return array{0: int, 1: array} aktuelle Revision des Beitragsentwurfs und Beitragszeile
     */
    private function lock(array $row): array
    {
        $revision = (int) $this->query('SELECT revision FROM drafts WHERE draft_id = ? FOR UPDATE', [$row['draft_id']])->fetchColumn();
        $current = $this->query('SELECT * FROM contributions WHERE contribution_id = ? FOR UPDATE', [$row['contribution_id']])->fetch();
        return [$revision, $current];
    }

    private function latestDecision(string $id): array|false
    {
        return $this->query(
            'SELECT id, revision, diff_hash, decision FROM contribution_decisions WHERE contribution_id = ? ORDER BY id DESC LIMIT 1',
            [$id],
        )->fetch();
    }

    /** Entscheidung über die eingereichte Revision. Eine Wiederholung derselben Entscheidung liefert dieselbe Antwort. */
    public function review(string $id, int $expected, string $diffHash, string $decision, string $reason): array
    {
        $this->access->requireScope('contribution:review');
        $status = self::DECISIONS[$decision] ?? throw new DraftError('invalid_decision', '/decision');
        if (trim($reason) === '' || strlen($reason) > 65535) {
            throw new DraftError('invalid_text', '/reason');
        }
        $row = $this->access->reviewContribution($id);
        return $this->transaction(function () use ($row, $expected, $diffHash, $decision, $status, $reason) {
            $id = $row['contribution_id'];
            [$revision, $current] = $this->lock($row);
            $response = ['contribution_id' => $id, 'status' => $status, 'revision' => $expected, 'decision' => $decision];
            $latest = $this->latestDecision($id);
            if ($latest && $latest['decision'] === $decision && (int) $latest['revision'] === $expected
                && hash_equals($latest['diff_hash'], $diffHash) && $current['status'] === $status) {
                return $response;
            }
            if ($current['status'] !== 'submitted') {
                throw new DraftError('contribution_closed', '/contribution_id');
            }
            if ($revision !== $expected || (int) $current['submitted_revision'] !== $expected) {
                throw new DraftError('revision_conflict', '/expected_revision', (int) $current['submitted_revision']);
            }
            if (!hash_equals((string) $current['diff_hash'], $diffHash)) {
                throw new DraftError('diff_mismatch', '/diff_hash', hint: 'diff_hash aus get_contribution übernehmen.');
            }
            $this->query(
                'INSERT INTO contribution_decisions (contribution_id, owner_id, revision, diff_hash, decision, reason) VALUES (?,?,?,?,?,?)',
                [$id, $this->access->accountId, $expected, $diffHash, $decision, $reason],
            );
            $this->query(
                'UPDATE contributions SET status = ?, updated_at = UTC_TIMESTAMP() WHERE contribution_id = ?',
                [$status, $id],
            );
            if ($status === 'rejected') {
                $this->query("UPDATE drafts SET status = 'closed' WHERE draft_id = ?", [$row['draft_id']]);
            }
            (new Audit($this->db))->record($this->access->accountId, "contribution.$decision", $id, "revision $expected");
            return $response;
        });
    }

    /**
     * Übernimmt die zugestimmte Revision in den offenen Owner-Entwurf `$target` oder in einen neuen Entwurf auf dem
     * aktiven Release (dann ist `$expectedTarget` 0). Konflikte, Rechte ohne zugelassene Lizenz oder Blocker der
     * Vollprüfung danach ändern nichts.
     */
    public function merge(string $id, int $approved, int $expectedTarget, ?string $target, string $key): array
    {
        $this->access->requireScope('contribution:merge');
        $row = $this->access->reviewContribution($id);
        $writer = $this->access->writerFor('contribution:merge');
        $reader = $this->access->readerFor('contribution:merge');
        return $this->transaction(function () use ($row, $approved, $expectedTarget, $target, $key, $writer, $reader) {
            $id = $row['contribution_id'];
            $world = $row['world_id'];
            $owner = $this->access->accountId;
            // Sperrreihenfolge: Entwürfe vor der Welt, wie bei Änderungen und Veröffentlichung.
            [$revision] = $this->lock($row);
            $targetRevision = null;
            if ($target !== null) {
                $targetRevision = $this->query(
                    "SELECT revision FROM drafts WHERE draft_id = ? AND world_id = ? AND created_by = ? AND contribution_id IS NULL
                     AND status = 'open' FOR UPDATE",
                    [$target, $world, $owner],
                )->fetchColumn();
                if ($targetRevision === false) {
                    throw new DomainException('not_found');
                }
            }
            $active = $this->query(
                "SELECT active_release_id FROM worlds WHERE world_id = ? AND owner_id = ? AND blocked = 0 AND status = 'active' FOR UPDATE",
                [$world, $owner],
            )->fetchColumn() ?: throw new DomainException('not_found');
            $input = ['merge_contribution', $id, $approved, $expectedTarget, $target];
            return OwnerRequests::once($owner, $world, $key, $input, function () use ($row, $approved, $expectedTarget, $target, $targetRevision, $revision, $active, $writer, $reader) {
                $id = $row['contribution_id'];
                $world = $row['world_id'];
                $current = $this->query('SELECT * FROM contributions WHERE contribution_id = ?', [$id])->fetch();
                $approval = $this->requireApproval($current, $revision, $approved);
                $assets = self::grantedAssets($current['asset_rights']);
                if ($target === null) {
                    if ($expectedTarget !== 0) {
                        throw new DraftError('revision_conflict', '/expected_target_revision', 0);
                    }
                    $target = (new Drafts($writer))->begin("Beitrag $id übernehmen", $world, $active)['draft_id'];
                    $targetRevision = 0;
                } elseif ((int) $targetRevision !== $expectedTarget) {
                    throw new DraftError('revision_conflict', '/expected_target_revision', (int) $targetRevision);
                }
                $plan = MergePlan::compute(
                    MergePlan::load('release', $world, $row['base_release_id']),
                    MergePlan::load('draft', $world, $row['draft_id']),
                    MergePlan::load('draft', $world, $target),
                );
                if ($plan['conflicts']) {
                    throw new DraftError(
                        'MERGE_CONFLICT',
                        '/target_draft_id',
                        hint: 'Konflikte im Zielentwurf auflösen oder den Beitrag per rebase_contribution auf den aktiven Release heben lassen.',
                        details: ['conflicts' => $plan['conflicts']],
                    );
                }
                $this->allowAssets($id, $world, $assets);
                $merged = (int) $targetRevision;
                if ($plan['writes']) {
                    $merged = (new Drafts($writer))->merge($target, $merged, "merge:$id", $plan['writes'])['revision'];
                }
                $report = (new DraftValidator($reader))->validate($target, $merged, 'full');
                if ($report['blockers']) {
                    throw new DraftError(
                        'validation_failed',
                        '/target_draft_id',
                        hint: 'Der Zielentwurf hätte nach der Übernahme Blocker. Erst im Entwurf beheben, dann erneut übernehmen.',
                        details: ['blockers' => $report['blockers']],
                    );
                }
                $this->query(
                    'UPDATE contribution_decisions SET target_draft_id = ?, target_revision = ? WHERE id = ?',
                    [$target, $merged, $approval['id']],
                );
                $this->query(
                    "UPDATE contributions SET status = 'merged', updated_at = UTC_TIMESTAMP() WHERE contribution_id = ?",
                    [$id],
                );
                $this->query("UPDATE drafts SET status = 'closed' WHERE draft_id = ?", [$row['draft_id']]);
                (new Audit($this->db))->record($this->access->accountId, 'contribution.merge', $id, "draft $target revision $merged");
                return ['contribution_id' => $id, 'status' => 'merged', 'world_id' => $world, 'draft_id' => $target, 'revision' => $merged];
            });
        });
    }

    /**
     * Gültig ist nur die letzte Entscheidung, wenn sie genau dieser Revision mit dem aktuellen Diff-Hash zustimmt
     * und der Beitragsentwurf seitdem unverändert ist.
     */
    private function requireApproval(array $current, int $revision, int $approved): array
    {
        if (in_array($current['status'], ['merged', 'rejected', 'withdrawn'], true)) {
            throw new DraftError('contribution_closed', '/contribution_id');
        }
        $approval = $this->latestDecision($current['contribution_id']);
        if ($current['status'] !== 'approved' || !$approval || $approval['decision'] !== 'approve'
            || (int) $approval['revision'] !== $approved || $revision !== $approved
            || (int) $current['submitted_revision'] !== $approved
            || !hash_equals((string) $current['diff_hash'], $approval['diff_hash'])) {
            throw new DraftError(
                'approval_invalid',
                '/approved_revision',
                $revision,
                'Zustimmung gilt nur der eingereichten Revision mit ihrem diff_hash; nach Änderung oder Rebase neu prüfen.',
            );
        }
        return $approval;
    }

    /**
     * Neue Medien des Beitrags mit ihrer Freigabe. Jede muss eine zugelassene Lizenz tragen und die Nutzung in
     * der Welt erlauben, sonst entscheidet eine gesonderte Rechteprüfung.
     *
     * @return list<string>
     */
    private static function grantedAssets(?string $stored): array
    {
        $rights = $stored === null ? [] : json_decode($stored, true, flags: JSON_THROW_ON_ERROR);
        foreach ($rights as $asset => $grant) {
            if (!in_array($grant['license'], self::LICENSES, true) || ($grant['grants_world_use'] ?? false) !== true) {
                throw new DraftError(
                    'RIGHTS_REVIEW_REQUIRED',
                    "/asset_rights/$asset",
                    hint: 'Übernahme nur mit Lizenz ' . implode(', ', self::LICENSES) . ' und Nutzungsfreigabe für die Welt.',
                );
            }
        }
        return array_map('strval', array_keys($rights));
    }

    /**
     * Übernommene Medien bleiben im Besitz des Mitwirkenden. Die Freigabe macht sie für Entwürfe des Owners
     * dieser Welt verwendbar und damit über deren Releases auslieferbar.
     *
     * @param list<string> $assets
     */
    private function allowAssets(string $id, string $world, array $assets): void
    {
        if ($assets === []) {
            return;
        }
        $marks = implode(',', array_fill(0, count($assets), '?'));
        $this->query(
            "UPDATE world_assets SET world_use = 1 WHERE contribution_id = ? AND world_id = ? AND asset_id IN ($marks)",
            [$id, $world, ...$assets],
        );
    }
}
