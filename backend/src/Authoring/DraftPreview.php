<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Audit;
use App\Database\Connection;
use App\Exceptions\ApiException;
use DomainException;
use PDOStatement;

/**
 * Entwurfsvorschau auf dem Server (ADR-029): Der Entwurf wird wie vor dem Einreichen geprüft und
 * verpackt, das Paket aber nie als Release ausgeliefert. Der Link trägt ein zufälliges Token; gespeichert
 * wird nur sein Hash. Das Spiel liest das Paket über `/api/draft-preview/{token}/…`, nie über die
 * Spieler-Auslieferung der Releases.
 */
final readonly class DraftPreview
{
    private const MINUTES = 60;
    private const ACTIVE_LIMIT = 10;
    private const REPORT_LIMIT = 200;
    private const KEEP_DAYS = 1;
    public const TOKEN = '/^[A-Za-z0-9_-]{43}$/D';

    public function __construct(private Access $access)
    {
    }

    private static function query(string $sql, array $params): PDOStatement
    {
        $statement = Connection::pdo()->prepare($sql);
        $statement->execute($params);

        return $statement;
    }

    public static function hash(string $token): string
    {
        return hash('sha256', $token);
    }

    /**
     * Vorschau des eigenen Entwurfs (`$draft`) oder, mit `$contribution`, der eingereichten Revision eines Beitrags
     * zur eigenen Welt. Der Link gehört immer dem Aufrufer; der Mitwirkende sieht die Vorschau des Owners nicht.
     */
    public function create(?string $draft, ?string $contribution, int $revision, ?string $mission, mixed $strategyProbe = null): array
    {
        $this->access->requireScope('preview:read');
        if (($draft === null) === ($contribution === null)) {
            throw new DraftError('invalid_context', '/draft_id', hint: 'Genau eines von draft_id und contribution_id angeben.');
        }
        if ($mission !== null && ($mission === '' || rtrim($mission) !== $mission)) {
            throw new DraftError('not_found', '/mission_id');
        }
        $probe = $strategyProbe === null ? null : StrategyProbe::check($strategyProbe, $mission);
        $actor = $this->access->actorId;
        self::purge();
        $releases = new Releases($this->access);
        if ($contribution === null) {
            $packager = static fn () => $releases->package($draft, $revision, null);
        } else {
            $this->access->requireScope('contribution:review');
            [$row, $view] = $this->access->reviewerView($contribution);
            if (!in_array($row['status'], ['submitted', 'approved'], true) || (int) $row['submitted_revision'] !== $revision) {
                throw new DraftError('revision_conflict', '/revision', $row['submitted_revision'] === null ? null : (int) $row['submitted_revision']);
            }
            $packager = static fn () => $releases->packageContribution($row, $view, $revision);
        }

        return $releases->transaction(function () use ($packager, $revision, $mission, $actor, $probe) {
            // Gleiche Kontosperre für Quote und Anlage, damit zwei Aufrufe das Limit nicht gemeinsam überschreiten.
            self::query('SELECT id FROM users WHERE id = ? FOR UPDATE', [$actor]);
            $active = (int) self::query(
                'SELECT COUNT(*) FROM preview_links WHERE user_id = ? AND expires_at > UTC_TIMESTAMP()',
                [$actor],
            )->fetchColumn();
            if ($active >= self::ACTIVE_LIMIT) {
                throw new DraftError('quota_exceeded', '/draft_id');
            }
            $package = $packager();
            if ($mission !== null && !in_array($mission, $package['mission_ids'], true)) {
                throw new DraftError('not_found', '/mission_id');
            }
            $token = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
            $hash = self::hash($token);
            $manifest = $package['manifest'];
            self::query(
                'INSERT INTO preview_links (token_hash, user_id, world_id, draft_id, revision, package_id, mission_id, validation, expires_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP() + INTERVAL ' . self::MINUTES . ' MINUTE)',
                [
                    $hash, $actor, $manifest['world_id'], $manifest['draft_id'], $revision, $package['package_id'], $mission,
                    json_encode($package['report'] + ($probe === null ? [] : ['strategy_probe' => $probe]), JSON_THROW_ON_ERROR),
                ],
            );
            if ($actor !== $this->access->accountId) {
                (new Audit(Connection::pdo()))->record($actor, 'draft.preview', $manifest['draft_id'], "revision $revision");
            }

            return [
                'preview_id' => substr($hash, 0, 16),
                'url' => rtrim($_ENV['MCP_ISSUER'] ?? '', '/') . '/draft-preview/' . $token,
                'expires_in' => self::MINUTES * 60,
            ];
        });
    }

    public function report(string $previewId): array
    {
        $this->access->requireScope('preview:read');
        if (!preg_match('/^[a-f0-9]{16}$/D', $previewId)) {
            throw new DomainException('not_found');
        }
        $link = self::query(
            'SELECT token_hash, draft_id, revision, mission_id, validation, expires_at, expires_at <= UTC_TIMESTAMP() AS expired
             FROM preview_links WHERE LEFT(token_hash, 16) = ? AND user_id = ?',
            [$previewId, $this->access->accountId],
        )->fetch() ?: throw new DomainException('not_found');
        $errors = self::query(
            'SELECT kind, detail, created_at AS reported_at FROM preview_reports WHERE token_hash = ? ORDER BY id LIMIT ' . self::REPORT_LIMIT,
            [$link['token_hash']],
        )->fetchAll();
        $validation = json_decode($link['validation'], true, flags: JSON_THROW_ON_ERROR);
        // Eine spätere Revision entwertet die Prüfung der Vorschau. Ein geschlossener Entwurf ändert sich nicht mehr.
        $current = self::query('SELECT revision FROM drafts WHERE draft_id = ?', [$link['draft_id']])->fetchColumn();
        $result = [
            'preview_id' => $previewId, 'draft_id' => $link['draft_id'], 'revision' => (int) $link['revision'],
            'expires_at' => gmdate(DATE_ATOM, strtotime($link['expires_at'] . ' UTC')), 'expired' => (bool) $link['expired'],
            'stale' => (int) $current !== (int) $link['revision'],
            'validation' => $validation, 'client_errors' => array_values(array_filter($errors, static fn ($report) => $report['kind'] !== 'strategy_probe')),
            'strategy_probe_reports' => array_values(array_filter($errors, static fn ($report) => $report['kind'] === 'strategy_probe')),
        ];
        if ($link['mission_id'] !== null) {
            $result['mission_id'] = $link['mission_id'];
        }

        return $result;
    }

    /**
     * Gültiger Link des angemeldeten Accounts. Fremd, unbekannt und abgelaufen ergeben dasselbe 404. Den Link
     * zur Vorschau eines Beitrags besitzt der Owner, der ihn angelegt hat.
     */
    public static function open(string $token, int $user): array
    {
        if (!preg_match(self::TOKEN, $token)) {
            throw new ApiException(404, 'Nicht gefunden');
        }
        $row = self::query(
            'SELECT l.token_hash, l.world_id, l.package_id, l.mission_id, l.expires_at, l.validation, p.manifest_hash
             FROM preview_links l JOIN preview_packages p ON p.package_id = l.package_id
             WHERE l.token_hash = ? AND l.user_id = ? AND l.expires_at > UTC_TIMESTAMP()',
            [self::hash($token), $user],
        )->fetch();

        return $row ?: throw new ApiException(404, 'Nicht gefunden');
    }

    /** Hält höchstens 200 Berichte je Link; weitere werden verworfen, ohne den Spieler zu stören. */
    public static function record(string $tokenHash, string $kind, string $detail): void
    {
        $db = Connection::pdo();
        $db->beginTransaction();
        try {
            $locked = self::query('SELECT 1 FROM preview_links WHERE token_hash = ? FOR UPDATE', [$tokenHash])->fetchColumn();
            $count = (int) self::query('SELECT COUNT(*) FROM preview_reports WHERE token_hash = ?', [$tokenHash])->fetchColumn();
            if ($locked && $count < self::REPORT_LIMIT) {
                self::query(
                    'INSERT INTO preview_reports (token_hash, kind, detail) VALUES (?, ?, ?)',
                    [$tokenHash, $kind, mb_substr($detail, 0, 500)],
                );
            }
            $db->commit();
        } finally {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
        }
    }

    /** Entfernt Links, die seit einem Tag abgelaufen sind, samt ihrer Pakete. Einreichungen bleiben unberührt. */
    private static function purge(): void
    {
        $stale = self::query(
            'SELECT l.token_hash, l.package_id FROM preview_links l
             WHERE l.expires_at < UTC_TIMESTAMP() - INTERVAL ' . self::KEEP_DAYS . ' DAY
             AND NOT EXISTS (SELECT 1 FROM release_reviews r WHERE r.package_id = l.package_id) LIMIT 20',
            [],
        )->fetchAll();
        foreach ($stale as $row) {
            self::query('DELETE FROM preview_links WHERE token_hash = ?', [$row['token_hash']]);
            $others = self::query('SELECT 1 FROM preview_links WHERE package_id = ? LIMIT 1', [$row['package_id']])->fetchColumn();
            if ($others) {
                continue;
            }
            self::query('DELETE FROM preview_packages WHERE package_id = ?', [$row['package_id']]);
            $dir = Releases::directory('packages', $row['package_id']);
            if (is_dir($dir) && !is_link($dir)) {
                foreach (glob($dir . '/*') ?: [] as $file) {
                    if (is_file($file) && !is_link($file)) {
                        unlink($file);
                    }
                }
                @rmdir($dir);
            }
        }
    }
}
