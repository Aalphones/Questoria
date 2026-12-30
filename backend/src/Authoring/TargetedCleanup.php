<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Audit;
use App\Auth\Scopes;
use App\Database\Connection;
use PDO;
use PDOStatement;

/**
 * Gezielte Bereinigung eigener, ausrangierter Entwürfe und Medien.
 * Zwei Aufrufe: genaues Manifest prüfen, danach dasselbe Manifest bestätigen.
 * Keine Löschung von Welt-/Entwurfskennungen, Auftragsverlauf oder Release-Dateien.
 */
final readonly class TargetedCleanup
{
    public const MAX_ASSETS = 50;
    private PDO $db;

    public function __construct(private int $account)
    {
        if (!Scopes::isOperator($account)) {
            throw new DraftError('forbidden', '/world_id');
        }
        $this->db = Connection::pdo();
    }

    public function inspect(array $args): array
    {
        return $this->transaction(fn (): array => $this->report($args));
    }

    public function apply(array $args): array
    {
        $report = $this->transaction(function () use ($args): array {
            $report = $this->report($args);
            if ($args['confirm_world_id'] !== $report['world_id']
                || $args['confirm_draft_id'] !== $report['draft_id']
                || !hash_equals($report['confirmation_hash'], $args['confirmation_hash'])) {
                throw new DraftError('invalid_confirmation', '/confirmation_hash', hint: 'Bereinigung erneut prüfen und genau diesen Bericht bestätigen.');
            }
            if ($report['blockers'] !== []) {
                return $report;
            }
            if ($args['mode'] === 'reserved_draft') {
                if (!$report['is_retired']) {
                    $this->query('DELETE FROM draft_objects WHERE world_id = ? AND draft_id = ?', [$args['world_id'], $args['draft_id']]);
                    $this->query("UPDATE drafts SET status = 'closed' WHERE world_id = ? AND draft_id = ?", [$args['world_id'], $args['draft_id']]);
                    $this->query("UPDATE worlds SET status = 'withdrawn' WHERE world_id = ?", [$args['world_id']]);
                    (new Audit($this->db))->record($this->account, 'retire_reserved_draft', $args['draft_id'], $args['world_id']);
                }
                $report['is_retired'] = true;
                $report['removed_objects'] = $report['draft_objects'];
                return $report;
            }

            // Reserviere die exakten Kennungen, bevor wir die Dateiebene anfassen.
            // Neue Nutzungen können ein nicht mehr bereitstehendes Medium nicht referenzieren.
            foreach ($report['items'] as $item) {
                if ($item['can_remove']) {
                    $this->query(
                        "UPDATE world_assets SET status = 'pending', metadata = JSON_SET(metadata, '$.cleanup_retirement', ?) WHERE asset_id = ?",
                        [$args['draft_id'], $item['asset_id']],
                    );
                    (new Audit($this->db))->record($this->account, 'retire_unused_asset', $item['asset_id'], $args['draft_id']);
                }
            }
            return $report;
        });

        if ($report['blockers'] !== [] || $args['mode'] !== 'media') {
            return $report;
        }

        // Je Datei separat: Wiederholung nach Abbruch findet die Markierung
        // und prüft erneut. Ein nicht prüfbarer oder neuer Verweis verhindert unlink.
        foreach ($report['items'] as &$item) {
            if (!$item['can_remove']) {
                continue;
            }
            $item = $this->transaction(function () use ($args, $item): array {
                $current = $this->report([...$args, 'asset_ids' => [$item['asset_id']]]);
                $fresh = $current['items'][0];
                $asset = $fresh['asset_id'];
                $marked = $this->query(
                    "SELECT 1 FROM world_assets WHERE asset_id = ? AND status = 'pending'
                     AND JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.cleanup_retirement')) = ? FOR UPDATE",
                    [$asset, $args['draft_id']],
                )->fetchColumn();
                if ($current['blockers'] !== [] || !$fresh['can_remove'] || !$marked
                    || $fresh['sha256'] !== $item['sha256'] || $fresh['bytes'] !== $item['bytes']) {
                    if ($marked && !$fresh['is_removed'] && $fresh['sha256'] !== null
                        && $this->fileMatches($asset, $fresh['sha256'], $fresh['bytes'], false)) {
                        $this->query(
                            "UPDATE world_assets SET status = 'ready', metadata = JSON_REMOVE(metadata, '$.cleanup_retirement') WHERE asset_id = ?",
                            [$asset],
                        );
                    }
                    $fresh['can_remove'] = false;
                    $fresh['blockers'] = [...$fresh['blockers'], ...$current['blockers'], 'Bereinigungszustand oder Referenzen haben sich geändert.'];
                    return $fresh;
                }
                $path = Assets::ROOT . '/' . $asset;
                if (is_file($path) && !@unlink($path)) {
                    throw new DraftError('storage_error', '/asset_ids', hint: 'Datei konnte nicht entfernt werden. Bereinigung erneut prüfen.');
                }
                // Kennung, Hash und Herkunft für die Auftragsgeschichte
                // erhalten; nur die nicht referenzierte Datei und Quota freigeben.
                $this->query('UPDATE world_assets SET bytes = 0 WHERE asset_id = ?', [$asset]);
                (new Audit($this->db))->record($this->account, 'purge_unused_asset', $asset, $args['draft_id']);
                $fresh['removed_bytes'] = $fresh['bytes'];
                $fresh['is_removed'] = true;
                $fresh['can_remove'] = false;
                return $fresh;
            });
        }
        unset($item);
        return $report;
    }

    private function report(array $args): array
    {
        $world = $args['world_id'];
        $draft = $args['draft_id'];
        $job = $args['cleanup_job_id'];
        $ids = $args['asset_ids'] ?? [];
        $history = $args['historical_document_refs'] ?? [];
        if (!array_is_list($history) || count($history) > 100 || count($history) !== count(array_unique($history))) {
            throw new DraftError('invalid_arguments', '/historical_document_refs');
        }
        foreach ($history as $reference) {
            if (!is_string($reference) || !preg_match('/^[a-f0-9]{32}:[1-9][0-9]{0,9}$/D', $reference)) {
                throw new DraftError('invalid_arguments', '/historical_document_refs');
            }
        }
        sort($history, SORT_STRING);
        if (!preg_match('/^[a-f0-9]{32}$/D', $world) || !preg_match('/^[a-f0-9]{32}$/D', $draft)
            || !preg_match('/^[a-f0-9]{32}$/D', $job)) {
            throw new DraftError('invalid_id', '/world_id');
        }
        if (!array_is_list($ids) || count($ids) > self::MAX_ASSETS || count($ids) !== count(array_unique($ids))) {
            throw new DraftError('invalid_arguments', '/asset_ids');
        }
        foreach ($ids as $asset) {
            if (!is_string($asset) || !preg_match(AssetValidator::ID, $asset)) {
                throw new DraftError('invalid_id', '/asset_ids');
            }
        }
        sort($ids, SORT_STRING);

        // Der eigene, derzeit übernommene Bereinigungsauftrag darf die
        // Zielkennungen als Protokoll nennen, andere offene Aufträge zählen als Verweis.
        $work = $this->query(
            "SELECT input FROM jobs WHERE job_id = ? AND claimed_by = ? AND status = 'claimed'
             AND lease_until > UTC_TIMESTAMP(6) AND type = 'implement' FOR UPDATE",
            [$job, $this->account],
        )->fetchColumn();
        if (!$work) {
            throw new DraftError('not_found', '/cleanup_job_id');
        }
        $input = json_decode($work, true, flags: JSON_THROW_ON_ERROR);
        if (!str_contains(mb_strtolower($input['title'] ?? ''), 'bereinig')
            || !str_contains($work, $world) || !str_contains($work, $draft)) {
            throw new DraftError('invalid_arguments', '/cleanup_job_id', hint: 'Der eigene Bereinigungsauftrag muss Welt und Entwurf ausdrücklich nennen.');
        }

        $target = $this->query(
            'SELECT w.status AS world_status, w.visibility, w.active_release_id, w.galaxy_slot,
             d.status AS draft_status, d.base_release_id, d.revision, w.slug
             FROM worlds w JOIN drafts d ON d.world_id = w.world_id
             WHERE w.world_id = ? AND d.draft_id = ? AND w.owner_id = ? AND d.created_by = ?
             AND w.blocked = 0 AND d.contribution_id IS NULL FOR UPDATE',
            [$world, $draft, $this->account, $this->account],
        )->fetch() ?: throw new DraftError('not_found', '/draft_id');

        // Eine zuvor veröffentlichte oder anderweitig zurückgezogene Welt
        // darf nie in den Pfad für reine Altentwurf-Medien geraten.
        $retired = $target['world_status'] === 'withdrawn' && $target['draft_status'] === 'closed'
            && $target['visibility'] === 'private' && $target['active_release_id'] === null
            && $target['base_release_id'] === null && $target['galaxy_slot'] === null
            && !$this->query('SELECT 1 FROM world_releases WHERE world_id = ? LIMIT 1', [$world])->fetchColumn()
            && !$this->query('SELECT 1 FROM drafts WHERE world_id = ? AND draft_id <> ? LIMIT 1', [$world, $draft])->fetchColumn()
            && !$this->query('SELECT 1 FROM draft_objects WHERE world_id = ? AND draft_id = ? LIMIT 1', [$world, $draft])->fetchColumn()
            && (bool) $this->query(
                "SELECT 1 FROM audit_log WHERE action = 'retire_reserved_draft' AND target = ? AND reason = ? AND user_id = ? LIMIT 1",
                [$draft, $world, $this->account],
            )->fetchColumn();
        $report = [
            'world_id' => $world,
            'draft_id' => $draft,
            'cleanup_job_id' => $job,
            'mode' => $args['mode'],
            'revision' => (int) $target['revision'],
            'is_retired' => $retired,
            'blockers' => [],
            'items' => [],
            'asset_ids' => [],
            'historical_document_refs' => $history,
            'document_references' => [],
            'draft_objects' => (int) $this->query('SELECT COUNT(*) FROM draft_objects WHERE world_id = ? AND draft_id = ?', [$world, $draft])->fetchColumn(),
            'removed_objects' => 0,
        ];

        if ($args['mode'] === 'reserved_draft' && $ids === []) {
            $report['blockers'] = $this->reservedBlockers($world, $draft, $job, $target, $retired);
            $references = $this->documentReferences($world, $draft, $history);
            $report['document_references'] = $references['items'];
            $report['blockers'] = [...$report['blockers'], ...$references['blockers']];
            $report['asset_ids'] = $this->query(
                "SELECT asset_id FROM world_assets WHERE world_id = ? AND owner_id = ? AND contribution_id IS NULL
                 AND JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.draft_id')) = ? ORDER BY asset_id",
                [$world, $this->account, $draft],
            )->fetchAll(PDO::FETCH_COLUMN);
        } elseif ($args['mode'] === 'media' && $ids !== [] && $history === []) {
            if ($target['draft_status'] !== 'closed' || ($target['world_status'] !== 'active' && !$retired)) {
                $report['blockers'][] = 'Der Entwurf ist nicht abgeschlossen oder sicher ausrangiert.';
            }
            $packages = $this->packages();
            foreach ($ids as $asset) {
                if (!$retired && !str_contains($work, $asset)) {
                    throw new DraftError('invalid_arguments', '/asset_ids', hint: 'Jede Medienkennung muss im Bereinigungsauftrag genannt sein.');
                }
                $report['items'][] = $this->media($world, $draft, $job, $asset, $packages, $retired);
            }
            $report['asset_ids'] = $ids;
        } else {
            throw new DraftError('invalid_arguments', '/mode');
        }
        $report['confirmation_hash'] = hash('sha256', json_encode($report, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));
        return $report;
    }

    private function reservedBlockers(string $world, string $draft, string $job, array $target, bool $retired): array
    {
        $blockers = [];
        if ((!$retired && $target['world_status'] !== 'reserved') || $target['visibility'] !== 'private'
            || $target['active_release_id'] !== null || $target['base_release_id'] !== null || $target['galaxy_slot'] !== null) {
            $blockers[] = 'Welt ist nicht ausschließlich reserviert, privat und unveröffentlicht.';
        }
        $checks = [
            'Release-Historie' => ['SELECT 1 FROM world_releases WHERE world_id = ?', [$world]],
            'Weitere eigene oder fremde Entwürfe' => ['SELECT 1 FROM drafts WHERE world_id = ? AND draft_id <> ?', [$world, $draft]],
            'Freigaben' => ['SELECT 1 FROM world_grants WHERE world_id = ?', [$world]],
            'Konzept-Verknüpfungen' => ['SELECT 1 FROM documents WHERE world_id = ?', [$world]],
            'Leitfaden-Vorschläge' => ['SELECT 1 FROM guide_proposals WHERE LOCATE(?, body) > 0 OR LOCATE(?, body) > 0', [$world, $draft]],
            'Konzeptdateien' => ["SELECT 1 FROM document_files WHERE LOCATE(?, CONCAT_WS(' ', name, origin)) > 0 OR LOCATE(?, CONCAT_WS(' ', name, origin)) > 0", [$world, $draft]],
            'Spielstände' => ['SELECT 1 FROM savegames_v2 WHERE world_id = ? OR LOCATE(?, game_state_json) > 0', [$world, $world]],
            'Strategie-Spielstände' => ['SELECT 1 FROM strategy_save_payloads WHERE world_id=? OR LOCATE(?, payload)>0', [$world,$world]],
            'Ältere Spielstände' => ['SELECT 1 FROM savegames WHERE theme_id = ? OR LOCATE(?, game_state_json) > 0', [$world, $world]],
            'Statistik' => ['SELECT 1 FROM statistics WHERE theme_id = ?', [$world]],
            'Errungenschaften' => ['SELECT 1 FROM player_achievements WHERE theme_id = ?', [$world]],
            'Lernprotokoll' => ['SELECT 1 FROM learning_runs WHERE world_id = ?', [$world]],
            'Offene Aufträge' => ["SELECT 1 FROM jobs WHERE job_id <> ? AND status IN ('pending','claimed','blocked','review','draft')
                AND (world_id = ? OR draft_id = ? OR LOCATE(?, CONCAT_WS(' ', input, result)) > 0 OR LOCATE(?, CONCAT_WS(' ', input, result)) > 0)", [$job, $world, $draft, $world, $draft]],
            'Vorschau- oder Revisionspakete' => ['SELECT 1 FROM preview_packages WHERE draft_id = ?', [$draft]],
            'Einreichungen' => ['SELECT 1 FROM release_reviews WHERE world_id = ?', [$world]],
            'Beitragsentscheidungen' => ['SELECT 1 FROM contribution_decisions WHERE target_draft_id = ?', [$draft]],
            'Beitragsentwürfe' => ['SELECT 1 FROM contributions WHERE world_id = ?', [$world]],
            'Szenen-Builds' => ['SELECT 1 FROM scene_builds WHERE world_id = ?', [$world]],
            'Moderation' => ['SELECT 1 FROM reports WHERE world_id = ?', [$world]],
            'Moderationsverlauf' => ['SELECT 1 FROM moderation_actions WHERE world_id = ?', [$world]],
            'Offene Uploads' => ["SELECT 1 FROM asset_uploads WHERE world_id = ? AND status IN ('prepared','received') AND expires_at > UTC_TIMESTAMP()", [$world]],
            'Geteilte oder fremde Medien' => ['SELECT 1 FROM world_assets WHERE world_id = ? AND (shared = 1 OR world_use = 1 OR owner_id <> ? OR contribution_id IS NOT NULL)', [$world, $this->account]],
            'Andere Entwurfsdefinitionen' => ['SELECT 1 FROM draft_objects WHERE draft_id <> ? AND (LOCATE(?, definition) > 0 OR LOCATE(?, definition) > 0)', [$draft, $world, $draft]],
            'Andere Release-Inhalte' => ['SELECT 1 FROM release_objects WHERE LOCATE(?, definition) > 0 OR LOCATE(?, definition) > 0', [$world, $draft]],
            'Andere Release-Manifeste' => ['SELECT 1 FROM world_releases WHERE LOCATE(?, manifest) > 0 OR LOCATE(?, manifest) > 0', [$world, $draft]],
        ];
        return [...$blockers, ...$this->checks($checks)];
    }

    /**
     * Eine bloße historische Erwähnung im eigenen Konzepttext ist keine
     * technische Abhängigkeit. Sie darf nur versionsgenau nach Sichtung
     * bestätigt werden. Fremde Dokumente, Leitfäden und direkte
     * Weltverknüpfungen bleiben gesperrt.
     */
    private function documentReferences(string $world, string $draft, array $history): array
    {
        $items = [];
        $blockers = [];
        $found = [];
        $rows = $this->query(
            "SELECT v.document_id, v.version, d.kind, d.owner_id, d.world_id
             FROM document_versions v JOIN documents d ON d.document_id = v.document_id
             WHERE LOCATE(?, CONCAT_WS(' ', v.body, v.title, v.note)) > 0
             OR LOCATE(?, CONCAT_WS(' ', v.body, v.title, v.note)) > 0
             ORDER BY v.document_id, v.version",
            [$world, $draft],
        );
        foreach ($rows as $row) {
            if ($row['kind'] !== 'concept' || (int) $row['owner_id'] !== $this->account || $row['world_id'] === $world) {
                $blockers[] = 'Fremder, direkt verknüpfter oder Leitfaden-Bezug im Dokumentbestand.';
                continue;
            }
            $reference = $row['document_id'] . ':' . $row['version'];
            $found[] = $reference;
            $acknowledged = in_array($reference, $history, true);
            $items[] = ['reference' => $reference, 'document_id' => $row['document_id'], 'version' => (int) $row['version'], 'acknowledged' => $acknowledged];
            if (!$acknowledged) {
                $blockers[] = 'Konzepttext-Bezug muss als ausschließlich historisch geprüft sein: ' . $reference;
            }
        }
        if (array_diff($history, $found)) {
            throw new DraftError('invalid_confirmation', '/historical_document_refs', hint: 'Nur die im Bericht genannten eigenen Konzeptversionen können bestätigt werden.');
        }
        return ['items' => $items, 'blockers' => array_values(array_unique($blockers))];
    }

    private function media(string $world, string $draft, string $job, string $asset, array $packages, bool $retired): array
    {
        $row = $this->query(
            'SELECT asset_id, status, bytes, metadata, origin, shared, world_use, LOWER(HEX(sha256)) AS digest
             FROM world_assets WHERE world_id = ? AND owner_id = ? AND asset_id = ? AND contribution_id IS NULL FOR UPDATE',
            [$world, $this->account, $asset],
        )->fetch();
        $result = ['asset_id' => $asset, 'bytes' => 0, 'sha256' => null, 'blockers' => [], 'can_remove' => false, 'is_removed' => false, 'removed_bytes' => 0];
        if (!$row) {
            $result['blockers'][] = 'Medium nicht im eigenen Weltarchiv.';
            return $result;
        }
        $meta = json_decode($row['metadata'], true, flags: JSON_THROW_ON_ERROR);
        $bytes = (int) $row['bytes'];
        $result['bytes'] = $bytes;
        $result['sha256'] = $row['digest'];
        $marked = $row['status'] === 'pending' && ($meta['cleanup_retirement'] ?? null) === $draft;
        if ($marked && $bytes === 0) {
            $result['is_removed'] = true;
            return $result;
        }
        $blockers = [];
        if (($meta['draft_id'] ?? null) !== $draft || $row['shared'] || $row['world_use']) {
            $blockers[] = 'Medium stammt nicht ausschließlich aus diesem Entwurf.';
        }
        if (!$retired && (!str_starts_with($row['origin'], 'generated:') || empty($meta['prompt_ref'])
            || !$this->query(
                "SELECT 1 FROM jobs WHERE job_id = ? AND world_id = ? AND draft_id = ? AND user_id = ?
                 AND type IN ('image','speech','music','sfx') AND status = 'ready' AND LOCATE(?, result) > 0",
                [$meta['prompt_ref'], $world, $draft, $this->account, $asset],
            )->fetchColumn())) {
            $blockers[] = 'Kein eindeutig generiertes Worker-Medium dieses Korrekturentwurfs.';
        }
        foreach ($meta['tags'] ?? [] as $tag) {
            if (preg_match('/anker|anchor|source|referenz|reference/i', (string) $tag)) {
                $blockers[] = 'Als Anker-, Quell- oder Referenzmedium gekennzeichnet.';
                break;
            }
        }
        if (!$marked && $row['status'] !== 'ready') {
            $blockers[] = 'Medium in anderem Status; nicht löschbar.';
        }
        if (!$this->fileMatches($asset, $row['digest'], $bytes, $marked)) {
            $blockers[] = 'Datei konnte nicht anhand ihrer Signatur geprüft werden.';
        }

        // Globale Prüfung, nicht nur der eigenen Welt: eine Kennung kann in
        // anderen Welten, älteren Releases, Konzepten und Medien vorkommen.
        $checks = [
            'Entwürfe einschließlich geschlossener Entwürfe' => ['SELECT 1 FROM draft_objects WHERE LOCATE(?, definition) > 0', [$asset]],
            'Inhalte aktueller oder früherer Releases' => ['SELECT 1 FROM release_objects WHERE LOCATE(?, definition) > 0', [$asset]],
            'Release- und Rollback-Pakete' => ['SELECT 1 FROM world_releases WHERE LOCATE(?, manifest) > 0', [$asset]],
            'Beitragsrechte oder eingereichte Revisionen' => ["SELECT 1 FROM contributions WHERE LOCATE(?, CONCAT_WS(' ', asset_rights, validation_report, story_impact, summary)) > 0", [$asset]],
            'Auftragseingaben anderer Aufträge (auch als Quellmedium)' => ['SELECT 1 FROM jobs WHERE job_id <> ? AND LOCATE(?, input) > 0', [$job, $asset]],
            'Ausgaben offener Aufträge' => ["SELECT 1 FROM jobs WHERE job_id <> ? AND status IN ('pending','claimed','blocked','review','draft') AND LOCATE(?, result) > 0", [$job, $asset]],
            'Szenen-Builds' => ["SELECT 1 FROM scene_builds WHERE LOCATE(?, CONCAT_WS(' ', output_asset_id, manifest)) > 0", [$asset]],
            'Konzepte und Leitfäden einschließlich älterer Versionen' => ["SELECT 1 FROM document_versions WHERE LOCATE(?, CONCAT_WS(' ', body, title, note)) > 0", [$asset]],
            'Konzeptdateien' => ["SELECT 1 FROM document_files WHERE LOCATE(?, CONCAT_WS(' ', name, origin)) > 0", [$asset]],
            'Leitfaden-Vorschläge' => ['SELECT 1 FROM guide_proposals WHERE LOCATE(?, body) > 0', [$asset]],
            'Registrierte Medienversion, Vorschau oder Übernahme' => ['SELECT 1 FROM asset_library_versions WHERE asset_id=? OR parent_asset_id=? OR source_asset_id=? OR preview_asset_id=?', [$asset,$asset,$asset,$asset]],
            'Versionierte Medienübernahme' => ['SELECT 1 FROM asset_library_reuses WHERE source_asset_id=? OR target_asset_id=?', [$asset,$asset]],
            'Medienbibliothek einschließlich Quellbezug' => ["SELECT 1 FROM world_assets WHERE asset_id <> ? AND LOCATE(?, CONCAT_WS(' ', metadata, origin)) > 0", [$asset, $asset]],
            'Moderation' => ['SELECT 1 FROM moderation_actions WHERE asset_id = ?', [$asset]],
            'Spielstände' => ['SELECT 1 FROM savegames_v2 WHERE LOCATE(?, game_state_json) > 0', [$asset]],
            'Strategie-Spielstände' => ['SELECT 1 FROM strategy_save_payloads WHERE LOCATE(?, payload)>0', [$asset]],
            'Ältere Spielstände' => ['SELECT 1 FROM savegames WHERE LOCATE(?, game_state_json) > 0', [$asset]],
        ];
        $blockers = [...$blockers, ...$this->checks($checks)];
        foreach ($packages as $package) {
            if ($package === false) {
                $blockers[] = 'Mindestens ein Vorschau- oder Revisionspaket ist nicht prüfbar.';
                break;
            }
            if (str_contains($package, $asset)) {
                $blockers[] = 'Vorschau- oder Revisionspakete';
                break;
            }
        }
        $result['blockers'] = $blockers;
        $result['can_remove'] = $blockers === [];
        return $result;
    }

    private function packages(): array
    {
        $result = [];
        foreach ($this->query('SELECT package_id, manifest_hash FROM preview_packages ORDER BY package_id', []) as $package) {
            $path = Releases::directory('packages', $package['package_id']) . '/manifest.json';
            $manifest = is_link($path) ? false : @file_get_contents($path);
            $result[] = $manifest !== false && hash('sha256', $manifest) === $package['manifest_hash'] ? $manifest : false;
        }
        return $result;
    }

    private function checks(array $checks): array
    {
        $blockers = [];
        foreach ($checks as $name => [$sql, $params]) {
            if ($this->query($sql . ' LIMIT 1', $params)->fetchColumn()) {
                $blockers[] = $name;
            }
        }
        return $blockers;
    }

    private function fileMatches(string $asset, string $digest, int $bytes, bool $retired): bool
    {
        $path = Assets::ROOT . '/' . $asset;
        clearstatcache(true, $path);
        if (is_link(Assets::ROOT) || is_link($path) || $bytes <= 0) {
            return false;
        }
        return !file_exists($path) ? $retired && is_readable(Assets::ROOT)
            : is_file($path) && @filesize($path) === $bytes && @hash_file('sha256', $path) === $digest;
    }

    private function transaction(callable $action): array
    {
        $this->db->exec('SET TRANSACTION ISOLATION LEVEL SERIALIZABLE');
        $this->db->beginTransaction();
        try {
            $this->query('SELECT id FROM users WHERE id = ? FOR UPDATE', [$this->account]);
            $result = $action();
            $this->db->commit();
            return $result;
        } finally {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
        }
    }

    private function query(string $sql, array $params): PDOStatement
    {
        $query = $this->db->prepare($sql);
        $query->execute($params);
        return $query;
    }
}
