<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Audit;
use App\Auth\Scopes;
use App\Database\Connection;
use PDO;
use PDOStatement;

final readonly class MediaDuplicates
{
    private PDO $db;

    public function __construct(private int $account)
    {
        if (!Scopes::isOperator($account)) {
            throw new DraftError('forbidden', '/asset_id');
        }
        $this->db = Connection::pdo();
    }

    public function inspect(string $asset, string $keep): array
    {
        return $this->report($this->pair($asset, $keep), $asset, $keep);
    }

    public function remove(string $asset, string $keep, string $confirmedAsset): array
    {
        if ($confirmedAsset !== $asset) {
            throw new DraftError('invalid_confirmation', '/confirm_asset_id', hint: 'Bestätige die Kennung des zu löschenden Mediums.');
        }
        // Die Markierung verbirgt das Medium vor der Dateilöschung. Ein abgebrochener Aufruf ist wiederholbar.
        $retired = $this->transaction(function () use ($asset, $keep): array {
            $pair = $this->pair($asset, $keep, true);
            $report = $this->report($pair, $asset, $keep);
            if (!$report['can_remove'] || $pair['status'] === 'pending') {
                return $report;
            }
            $this->query(
                "UPDATE world_assets SET status = 'pending', metadata = JSON_SET(metadata, '$.duplicate_retirement', ?) WHERE asset_id = ?",
                [$keep, $asset],
            );
            (new Audit($this->db))->record($this->account, 'retire_duplicate_asset', $asset, $keep);
            return $report;
        });
        if (!$retired['can_remove']) {
            return $retired;
        }

        return $this->transaction(function () use ($asset, $keep): array {
            $pair = $this->pair($asset, $keep, true);
            $report = $this->report($pair, $asset, $keep);
            if (!$report['can_remove']) {
                if ($pair['status'] === 'pending' && !$report['is_removed']
                    && $this->fileMatches($asset, $pair['digest'], (int) $pair['bytes'])) {
                    $this->query(
                        "UPDATE world_assets SET status = 'ready', metadata = JSON_REMOVE(metadata, '$.duplicate_retirement') WHERE asset_id = ?",
                        [$asset],
                    );
                }
                return $report;
            }
            $path = Assets::ROOT . '/' . $asset;
            if (is_file($path) && !@unlink($path)) {
                throw new DraftError('storage_error', '/asset_id', hint: 'Die Datei konnte nicht entfernt werden. Wiederhole die Löschung.');
            }
            // Die Kennung bleibt reserviert. Eine Wiederholung kann dieselbe Datei nicht erneut berechnen.
            $this->query('UPDATE world_assets SET bytes = 0 WHERE asset_id = ?', [$asset]);
            (new Audit($this->db))->record($this->account, 'purge_duplicate_asset', $asset, $keep);
            $report['can_remove'] = false;
            $report['is_removed'] = true;
            $report['removed_bytes'] = $report['bytes'];
            return $report;
        });
    }

    private function transaction(callable $action): array
    {
        // Auch Referenzen in Konzepttexten ohne Fremdschlüssel zählen. Die Löschprüfung darf keine neue Zeile übersehen.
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

    private function pair(string $asset, string $keep, bool $lock = false): array
    {
        if ($asset === $keep || !preg_match(AssetValidator::ID, $asset) || !preg_match(AssetValidator::ID, $keep)) {
            throw new DraftError('invalid_id', '/asset_id', hint: 'Gib zwei unterschiedliche Medienkennungen an.');
        }
        return $this->query(
            "SELECT a.world_id, a.status, a.bytes, a.metadata, LOWER(HEX(a.sha256)) AS digest,
             (a.sha256 = b.sha256 AND a.mime = b.mime AND a.license = b.license AND a.roles = b.roles
                AND (a.metadata IS NOT NULL AND JSON_EXTRACT(a.metadata, '$.sprite_base') <=> JSON_EXTRACT(b.metadata, '$.sprite_base'))) AS identical,
             b.bytes AS keep_bytes FROM world_assets a JOIN world_assets b ON b.world_id = a.world_id AND b.owner_id = a.owner_id
             JOIN worlds w ON w.world_id = a.world_id AND w.owner_id = a.owner_id
             WHERE a.asset_id = ? AND b.asset_id = ? AND a.owner_id = ? AND w.blocked = 0
             AND a.contribution_id IS NULL AND a.world_use = 0 AND a.origin LIKE 'generated:%'
             AND b.contribution_id IS NULL AND b.status = 'ready' AND b.bytes > 0
             AND (a.status = 'ready' OR (a.status = 'pending' AND JSON_UNQUOTE(JSON_EXTRACT(a.metadata, '$.duplicate_retirement')) = b.asset_id))"
            . ($lock ? ' FOR UPDATE' : ''),
            [$asset, $keep, $this->account],
        )->fetch() ?: throw new DraftError('not_found', '/asset_id');
    }

    private function report(array $pair, string $asset, string $keep): array
    {
        $bytes = (int) $pair['bytes'];
        $metadata = json_decode($pair['metadata'], true, flags: JSON_THROW_ON_ERROR);
        $removed = $pair['status'] === 'pending' && $bytes === 0;
        $references = $removed ? [] : $this->references($pair['world_id'], $asset);
        if (!$removed && (!$pair['identical'] || $bytes !== (int) $pair['keep_bytes'])) {
            $references[] = 'Datei und Angaben stimmen nicht mit dem behaltenen Medium überein.';
        } elseif (!$removed && (!$this->fileMatches($keep, $pair['digest'], $bytes)
            || !$this->fileMatches($asset, $pair['digest'], $bytes, $pair['status'] === 'pending'))) {
            $references[] = 'Mindestens eine Datei konnte nicht anhand ihrer Signatur geprüft werden.';
        }
        return [
            'asset_id' => $asset,
            'keep_asset_id' => $keep,
            'bytes' => $removed ? (int) $metadata['size'] : $bytes,
            'blockers' => $references,
            'can_remove' => !$removed && $references === [],
            'is_removed' => $removed,
            'removed_bytes' => $removed ? (int) $metadata['size'] : 0,
        ];
    }

    private function references(string $world, string $asset): array
    {
        $checks = [
            'Entwürfe einschließlich geschlossener Entwürfe' => ['SELECT 1 FROM draft_objects WHERE world_id = ? AND LOCATE(?, definition) > 0', [$world, $asset]],
            'Inhalte aktueller oder früherer Releases' => ['SELECT 1 FROM release_objects WHERE world_id = ? AND LOCATE(?, definition) > 0', [$world, $asset]],
            'Release- und Rollback-Pakete' => ['SELECT 1 FROM world_releases WHERE world_id = ? AND LOCATE(?, manifest) > 0', [$world, $asset]],
            'Beitragsrechte oder eingereichte Revisionen' => ["SELECT 1 FROM contributions WHERE world_id = ? AND LOCATE(?, CONCAT_WS(' ', asset_rights, validation_report, story_impact, summary)) > 0", [$world, $asset]],
            'Medien- oder Entwicklungsaufträge' => ["SELECT 1 FROM jobs WHERE LOCATE(?, CONCAT_WS(' ', input, result)) > 0", [$asset]],
            'Szenen-Builds' => ["SELECT 1 FROM scene_builds WHERE world_id = ? AND LOCATE(?, CONCAT_WS(' ', output_asset_id, manifest)) > 0", [$world, $asset]],
            'Konzepte und Leitfäden einschließlich älterer Versionen' => ["SELECT 1 FROM document_versions WHERE LOCATE(?, CONCAT_WS(' ', body, title, note)) > 0", [$asset]],
            'Konzeptdateien' => ["SELECT 1 FROM document_files WHERE LOCATE(?, CONCAT_WS(' ', name, origin)) > 0", [$asset]],
            'Vorschläge zu Leitfäden' => ['SELECT 1 FROM guide_proposals WHERE LOCATE(?, body) > 0', [$asset]],
            'Registrierte Medienversion, Vorschau oder Übernahme' => ['SELECT 1 FROM asset_library_versions WHERE asset_id=? OR parent_asset_id=? OR source_asset_id=? OR preview_asset_id=?', [$asset,$asset,$asset,$asset]],
            'Versionierte Medienübernahme' => ['SELECT 1 FROM asset_library_reuses WHERE source_asset_id=? OR target_asset_id=?', [$asset,$asset]],
            'Medienbibliothek' => ['SELECT 1 FROM world_assets WHERE asset_id <> ? AND LOCATE(?, metadata) > 0', [$asset, $asset]],
            'Moderationsverlauf' => ['SELECT 1 FROM moderation_actions WHERE world_id = ? AND asset_id = ?', [$world, $asset]],
        ];
        $found = [];
        foreach ($checks as $source => [$sql, $params]) {
            if ($this->query($sql . ' LIMIT 1', $params)->fetchColumn()) {
                $found[] = $source;
            }
        }
        $packages = $this->query(
            'SELECT p.package_id, p.manifest_hash FROM preview_packages p JOIN drafts d ON d.draft_id = p.draft_id WHERE d.world_id = ?',
            [$world],
        );
        foreach ($packages as $package) {
            $manifestPath = Releases::directory('packages', $package['package_id']) . '/manifest.json';
            $manifest = is_link($manifestPath) ? false : @file_get_contents($manifestPath);
            if ($manifest === false || hash('sha256', $manifest) !== $package['manifest_hash']) {
                $found[] = 'Mindestens ein Vorschau- oder Revisionspaket ist nicht prüfbar.';
                break;
            }
            if (str_contains($manifest, $asset)) {
                $found[] = 'Vorschau- oder Revisionspakete';
                break;
            }
        }
        return $found;
    }

    private function fileMatches(string $asset, string $digest, int $bytes, bool $removedAllowed = false): bool
    {
        $path = Assets::ROOT . '/' . $asset;
        clearstatcache(true, $path);
        if (is_link($path)) {
            return false;
        }
        return !file_exists($path) ? $removedAllowed && is_readable(Assets::ROOT)
            : is_file($path) && @filesize($path) === $bytes && @hash_file('sha256', $path) === $digest;
    }

    private function query(string $sql, array $params): PDOStatement
    {
        $query = $this->db->prepare($sql);
        $query->execute($params);
        return $query;
    }
}
