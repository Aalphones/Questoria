<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Audit;
use App\Auth\Scopes;
use App\Database\Connection;
use DomainException;
use PDO;

/** Immutable, explicitly registered media revisions; neither publication nor game runtime follows a mutable latest pointer. */
final readonly class AssetVersions
{
    public function __construct(private Access $access)
    {
    }

    private const SELECT = "SELECT a.asset_id,a.world_id,a.owner_id,a.roles,a.origin,a.license,a.metadata,a.status,
               LOWER(HEX(a.sha256)) AS sha256, v.family_id,v.version_no,v.parent_asset_id,v.source_asset_id,
               v.preview_asset_id,v.source_ref,v.credit,v.note,v.created_at,v.archived_at
           FROM world_assets a JOIN worlds w ON w.world_id=a.world_id
           JOIN users u ON u.id=a.owner_id
           LEFT JOIN asset_library_versions v ON v.asset_id=a.asset_id
           WHERE a.contribution_id IS NULL AND a.status='ready' AND w.owner_id=a.owner_id
           AND w.blocked=0 AND w.status IN ('reserved','active') AND u.blocked_at IS NULL";

    private static function row(PDO $db, string $sql, array $params): array|false
    {
        $q = $db->prepare($sql);
        $q->execute($params);
        return $q->fetch();
    }

    public static function owned(PDO $db, string $id, int $account, bool $lock = false): array
    {
        return self::row($db, self::SELECT.' AND a.asset_id=? AND a.owner_id=?'.($lock ? ' FOR UPDATE' : ''), [$id,$account])
            ?: throw new DomainException('not_found');
    }

    public static function source(PDO $db, string $id, int $account, bool $lock = false): array
    {
        $item = self::row($db, self::SELECT.' AND a.asset_id=? AND (a.owner_id=? OR
            EXISTS(SELECT 1 FROM asset_library_grants g WHERE g.asset_id=a.asset_id AND g.grantee_id=? AND g.active=1))'
            .($lock ? ' FOR UPDATE' : ''), [$id,$account,$account]);
        if (!$item) {
            throw new DomainException('not_found');
        }
        // Lock the exact grant when using it to authorize a new copy.
        if ($lock && (int)$item['owner_id'] !== $account && !self::row(
            $db,
            'SELECT 1 FROM asset_library_grants WHERE asset_id=? AND grantee_id=? AND active=1 FOR UPDATE',
            [$id,$account]
        )) {
            throw new DomainException('not_found');
        }
        return $item;
    }

    private static function checkedText(string $value, int $max, string $path): string
    {
        if (mb_strlen($value) > $max || preg_match('/\p{C}/u', $value)) {
            throw new DraftError('invalid_library_metadata', $path);
        }
        return trim($value);
    }

    private static function publicItem(array $item, int $account): array
    {
        $own = (int)$item['owner_id'] === $account;
        $meta = json_decode($item['metadata'], true, flags:JSON_THROW_ON_ERROR);
        // No prompt, private file path, draft or job ID in a granted catalogue response.
        if (!$own) {
            $meta = array_intersect_key($meta, array_flip(['label','tags','style_id','mime','size','width','height','sprite_base','needs_keywords']));
            $meta['usage'] = $item['world_id'];
        }
        $out = ['asset_id' => $item['asset_id'],'world_id' => $item['world_id'],'roles' => json_decode($item['roles'], true, flags:JSON_THROW_ON_ERROR),
            'origin' => $item['origin'],'license' => $item['license'],'sha256' => $item['sha256'],'metadata' => $meta,'status' => $item['status'],
            'metadata_hash' => AssetKeywords::revision($meta),'needs_keywords' => $meta['needs_keywords'] ?? empty($meta['tags'])];
        if ($item['family_id'] !== null) {
            $out['library'] = ['family_id' => $item['family_id'],'version' => (int)$item['version_no'],
                'preview_asset_id' => $item['preview_asset_id'],'credit' => $item['credit'],'created_at' => $item['created_at'], 'archived' => $item['archived_at'] !== null];
            if ($own) {
                $out['library'] += ['parent_asset_id' => $item['parent_asset_id'],'source_asset_id' => $item['source_asset_id'],
                    'source_ref' => $item['source_ref'],'note' => $item['note']];
            }
        }
        return $out;
    }

    public function list(?string $role, array $tags, string $query, ?string $style, ?string $origin, ?string $asset, ?string $cursor, bool $includeArchived = false): array
    {
        $this->access->requireScope(Scopes::READ);
        if ($role !== null) {
            AssetValidator::limit($role);
        }
        $terms = AssetKeywords::terms($query);
        $tags = AssetKeywords::tags($tags);
        $q = Connection::pdo()->prepare(self::SELECT.' AND v.asset_id IS NOT NULL AND
            (a.owner_id=? OR EXISTS(SELECT 1 FROM asset_library_grants g WHERE g.asset_id=a.asset_id AND g.grantee_id=? AND g.active=1))'.
            ($asset === null ? '' : ' AND a.asset_id=?').($includeArchived ? '' : ' AND v.archived_at IS NULL').' ORDER BY v.family_id,v.version_no');
        $params = [$this->access->accountId,$this->access->accountId];
        if ($asset !== null) {
            $params[] = $asset;
        }
        $q->execute($params);
        $ranked = [];
        foreach ($q as $row) {
            $item = self::publicItem($row, $this->access->accountId);
            if ($role !== null && !in_array($role, $item['roles'], true)) {
                continue;
            }
            if ($style !== null && ($item['metadata']['style_id'] ?? null) !== $style) {
                continue;
            }
            if ($origin !== null && stripos($item['origin'], $origin) === false) {
                continue;
            }
            $score = AssetKeywords::score($item, $terms, $tags);
            if ($score !== null) {
                $ranked[] = ['item' => $item,'score' => $score];
            }
        }
        usort($ranked, static fn (array $a, array $b): int => ($b['score'] <=> $a['score']) ?: strcmp($a['item']['library']['family_id'], $b['item']['library']['family_id']) ?: ($b['item']['library']['version'] <=> $a['item']['library']['version']));
        return (new DraftReader($this->access))->page(array_column($ranked, 'item'), ['asset-library',$role,$tags,$terms,$style,$origin,$asset,$includeArchived], $cursor);
    }

    public function history(string $id, ?string $cursor): array
    {
        $this->access->requireScope(Scopes::READ);
        $db = Connection::pdo();
        $row = self::source($db, $id, $this->access->accountId);
        if ($row['family_id'] === null) {
            throw new DomainException('not_found');
        }
        $q = $db->prepare(self::SELECT.' AND v.family_id=? AND (a.owner_id=? OR EXISTS(SELECT 1 FROM asset_library_grants g
          WHERE g.asset_id=a.asset_id AND g.grantee_id=? AND g.active=1)) ORDER BY v.version_no DESC');
        $q->execute([$row['family_id'],$this->access->accountId,$this->access->accountId]);
        $rows = array_map(fn (array $r) => self::publicItem($r, $this->access->accountId), $q->fetchAll());
        return ['family_id' => $row['family_id'], ... (new DraftReader($this->access))->page($rows, ['asset-history',$row['family_id']], $cursor)];
    }

    /** Hide or restore discoverability without changing the exact asset, version, records or existing grants. */
    public function archive(string $id, bool $archived): array
    {
        $this->access->requireScope('assets:write');
        $db = Connection::pdo();
        $db->beginTransaction();
        try {
            $item = self::owned($db, $id, $this->access->accountId, true);
            if ($item['family_id'] === null) {
                throw new DomainException('not_found');
            }
            if (($item['archived_at'] !== null) !== $archived) {
                $db->prepare('UPDATE asset_library_versions SET archived_at='.($archived ? 'UTC_TIMESTAMP(6)' : 'NULL').' WHERE asset_id=?')->execute([$id]);
                (new Audit($db))->record($this->access->actorId, $archived ? 'asset.archive_version' : 'asset.restore_version', $id, $item['world_id']);
            }
            $db->commit();
            return ['asset_id' => $id,'archived' => $archived];
        } finally {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
        }
    }

    /** New root (v1), or a new, independently uploaded ready revision. Branching from an older revision
     * is permitted but the caller must acknowledge the newest number to avoid lost concurrent edits. */
    public function register(string $world, string $id, array $args): array
    {
        $this->access->requireScope('assets:write');
        $db = Connection::pdo();
        $db->beginTransaction();
        try {
            if (!self::row($db, 'SELECT id FROM users WHERE id=? AND blocked_at IS NULL FOR UPDATE', [$this->access->accountId])) {
                throw new DomainException('not_found');
            }
            $item = self::owned($db, $id, $this->access->accountId, true);
            if ($item['world_id'] !== $world) {
                throw new DomainException('not_found');
            }
            $parent = $args['parent_asset_id'] ?? null;
            $preview = $args['preview_asset_id'] ?? null;
            $credit = self::checkedText($args['credit'] ?? '', 255, '/credit');
            $note = self::checkedText($args['note'] ?? '', 500, '/note');
            if (str_starts_with(strtolower(trim($item['license'])), 'cc-by') && $credit === '') {
                throw new DraftError('credit_required', '/credit');
            }
            $ref = $args['source_ref'] ?? null;
            if ($ref !== null && !preg_match('/^[\p{L}\p{N}][\p{L}\p{N}_.: -]{0,159}$/uD', $ref)) {
                throw new DraftError('invalid_library_metadata', '/source_ref');
            }
            if ($item['family_id'] !== null) {
                // Registration is idempotent, not an edit route for immutable version facts.
                if ($item['parent_asset_id'] !== $parent || $item['preview_asset_id'] !== $preview || $item['source_ref'] !== $ref || $item['credit'] !== $credit || $item['note'] !== $note) {
                    throw new DraftError('version_immutable', '/asset_id');
                }
                $db->commit();
                return ['asset' => self::publicItem($item, $this->access->accountId),'created' => false];
            }
            if ($preview !== null) {
                $image = self::owned($db, $preview, $this->access->accountId, true);
                $meta = json_decode($image['metadata'], true, flags:JSON_THROW_ON_ERROR);
                if (!str_starts_with($meta['mime'] ?? '', 'image/')) {
                    throw new DraftError('invalid_preview', '/preview_asset_id');
                }
                if ($preview === $id) {
                    throw new DraftError('invalid_preview', '/preview_asset_id');
                }
                $image['metadata'] = $meta;
                $image['roles'] = json_decode($image['roles'], true, flags:JSON_THROW_ON_ERROR);
                Assets::bytes($image);
            }
            $number = 1;
            $family = bin2hex(random_bytes(16));
            if ($parent !== null) {
                $old = self::owned($db, $parent, $this->access->accountId, true);
                if ($old['family_id'] === null || $old['license'] !== $item['license'] || $old['credit'] !== $credit) {
                    throw new DraftError('invalid_variant', '/parent_asset_id', hint:'Vorlage zuerst registrieren; Lizenz und Namensnennung bleiben erhalten.');
                }
                $family = $old['family_id'];
                $latest = self::row($db, 'SELECT version_no FROM asset_library_versions WHERE family_id=? ORDER BY version_no DESC LIMIT 1 FOR UPDATE', [$family]);
                $number = (int)$latest['version_no'] + 1;
                if (($args['expected_version'] ?? null) !== $number - 1) {
                    throw new DraftError('version_conflict', '/expected_version');
                }
                if (self::row($db, 'SELECT 1 FROM asset_library_versions v JOIN world_assets a ON a.asset_id=v.asset_id WHERE v.family_id=? AND a.sha256=UNHEX(?)', [$family,$item['sha256']])) {
                    throw new DraftError('duplicate_version', '/asset_id', hint:'Dieselben Bytes existieren bereits in der Versionsfamilie. Vorhandene Version verwenden.');
                }
            } elseif (($args['expected_version'] ?? 0) !== 0) {
                throw new DraftError('version_conflict', '/expected_version');
            }
            $meta = $item;
            $meta['metadata'] = json_decode($item['metadata'], true, flags:JSON_THROW_ON_ERROR);
            $meta['roles'] = json_decode($item['roles'], true, flags:JSON_THROW_ON_ERROR);
            if (in_array(PhonemeJobs::ROLE, $meta['roles'], true)) {
                throw new DraftError('phoneme_unreviewed', '/asset_id');
            }
            Assets::bytes($meta);
            self::insert($db, $id, $family, $number, $parent, null, $preview, $ref, $credit, $note);
            $result = self::owned($db, $id, $this->access->accountId);
            (new Audit($db))->record($this->access->actorId, 'asset.version', $id, $world);
            $db->commit();
            return ['asset' => self::publicItem($result, $this->access->accountId),'created' => true];
        } finally {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
        }
    }

    private static function insert(PDO $db, string $id, string $family, int $number, ?string $parent, ?string $source, ?string $preview, ?string $ref, string $credit, string $note): void
    {
        $db->prepare('INSERT INTO asset_library_versions (asset_id,family_id,version_no,parent_asset_id,source_asset_id,preview_asset_id,source_ref,credit,note) VALUES (?,?,?,?,?,?,?,?,?)')
            ->execute([$id,$family,$number,$parent,$source,$preview,$ref,$credit,$note]);
    }

    /** Existing same-content dedup may return an old target; the provenance link is still recorded, never overwrite its version. */
    public static function recordReuse(PDO $db, array $source, string $target, int $account): void
    {
        if ($source['asset_id'] === $target) {
            return;
        }
        if (!self::row($db, 'SELECT 1 FROM asset_library_reuses WHERE source_asset_id=? AND target_asset_id=?', [$source['asset_id'],$target])) {
            $db->prepare('INSERT INTO asset_library_reuses (source_asset_id,target_asset_id) VALUES (?,?)')->execute([$source['asset_id'],$target]);
        }
        // A copy becomes its own immutable local revision family. It can later be adapted.
        if ($source['family_id'] !== null && !self::row($db, 'SELECT 1 FROM asset_library_versions WHERE asset_id=?', [$target])) {
            self::insert($db, $target, bin2hex(random_bytes(16)), 1, null, $source['asset_id'], null, null, $source['credit'] ?? '', 'Übernommen; ursprüngliche Version bleibt erhalten.');
        }
    }

    /** Grant applies only to a concrete version, and never broadens the source world or all later versions. */
    public function grant(string $id, string $username, bool $enabled): array
    {
        $this->access->requireScope('assets:write');
        $db = Connection::pdo();
        $db->beginTransaction();
        try {
            if (!self::row($db, 'SELECT id FROM users WHERE id=? AND blocked_at IS NULL FOR UPDATE', [$this->access->accountId])) {
                throw new DomainException('not_found');
            }
            $item = self::owned($db, $id, $this->access->accountId, true);
            if ($item['family_id'] === null) {
                throw new DomainException('not_found');
            }
            if ($enabled) {
                self::shareable($db, $item, $this->access->accountId);
                if ($item['preview_asset_id'] !== null) {
                    self::shareable($db, self::owned($db, $item['preview_asset_id'], $this->access->accountId, true), $this->access->accountId);
                }
            }
            $user = self::row($db, 'SELECT id FROM users WHERE username=?'.($enabled ? ' AND blocked_at IS NULL' : ''), [$username]);
            if (!$user || (int)$user['id'] === $this->access->accountId) {
                throw new DomainException('not_found');
            }
            if ($enabled && !in_array(Scopes::roleOf((int)$user['id']), [Scopes::AUTHOR,Scopes::OPERATOR], true)) {
                throw new DraftError('not_creator', '/username');
            }
            $existing = self::row($db, 'SELECT active FROM asset_library_grants WHERE asset_id=? AND grantee_id=? FOR UPDATE', [$id,$user['id']]);
            if (($existing && (bool)$existing['active'] === $enabled) || (!$existing && !$enabled)) {
                $db->commit();
                return ['asset_id' => $id,'username' => $username,'enabled' => $enabled];
            }
            $db->prepare('INSERT INTO asset_library_grants (asset_id,grantee_id,active) VALUES (?,?,?) ON DUPLICATE KEY UPDATE active=VALUES(active),updated_at=UTC_TIMESTAMP(6)')
                ->execute([$id,$user['id'],(int)$enabled]);
            (new Audit($db))->record($this->access->actorId, $enabled ? 'asset.grant' : 'asset.revoke', $id, $item['world_id']);
            $db->commit();
            return ['asset_id' => $id,'username' => $username,'enabled' => $enabled];
        } finally {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
        }
    }

    private static function shareable(PDO $db, array $item, int $account): void
    {
        $license = strtolower(trim($item['license']));
        $free = in_array($license, ['cc0','cc0-1.0','cc-by','cc-by-4.0','cc-by-3.0'], true);
        if (!$free && !in_array($license, ['own','eigene','eigen','self','original'], true)) {
            throw new DraftError('license_not_shareable', '/asset_id');
        }
        if (str_starts_with($license, 'cc-by') && empty($item['credit'])) {
            throw new DraftError('credit_required', '/asset_id');
        }
        if ($free) {
            return;
        }
        // Walk stored lineage, including deduplicated reuse edges. A second local copy or
        // a descendant variant must not launder a non-transferable grant into a new grant.
        $queue = [$item['asset_id']];
        $seen = [];
        while ($queue) {
            $id = array_pop($queue);
            if (isset($seen[$id])) {
                continue;
            }
            $seen[$id] = true;
            if (count($seen) > 256) {
                throw new DraftError('license_not_shareable', '/asset_id');
            }
            $node = self::row($db, 'SELECT a.owner_id,v.parent_asset_id,v.source_asset_id FROM world_assets a LEFT JOIN asset_library_versions v ON v.asset_id=a.asset_id WHERE a.asset_id=?', [$id]);
            if (!$node || (int)$node['owner_id'] !== $account) {
                throw new DraftError('license_not_shareable', '/asset_id');
            }
            foreach (['parent_asset_id','source_asset_id'] as $field) {
                if ($node[$field] !== null) {
                    $queue[] = $node[$field];
                }
            }
            $q = $db->prepare('SELECT source_asset_id FROM asset_library_reuses WHERE target_asset_id=?');
            $q->execute([$id]);
            array_push($queue, ...$q->fetchAll(PDO::FETCH_COLUMN));
        }
    }

    public function grants(string $id): array
    {
        $this->access->requireScope(Scopes::READ);
        $db = Connection::pdo();
        self::owned($db, $id, $this->access->accountId);
        $q = $db->prepare('SELECT u.username,g.active,g.updated_at FROM asset_library_grants g JOIN users u ON u.id=g.grantee_id WHERE g.asset_id=? ORDER BY u.username');
        $q->execute([$id]);
        return ['items' => array_map(static fn (array $row) => ['username' => $row['username'],'enabled' => (bool)$row['active'],'updated_at' => $row['updated_at']], $q->fetchAll())];
    }

    /** Dedicated read path; normal world play permission alone never grants library reuse or access to private catalogue entries. */
    public function get(string $world, string $id, ?string $version = null): array
    {
        $this->access->requireScope(Scopes::READ);
        $db = Connection::pdo();
        if ($version === null) {
            $item = self::source($db, $id, $this->access->accountId);
            if ($item['family_id'] === null || $item['world_id'] !== $world) {
                throw new DomainException('not_found');
            }
        } else {
            $source = self::source($db, $version, $this->access->accountId);
            if ($source['preview_asset_id'] !== $id) {
                throw new DomainException('not_found');
            }
            $item = self::row($db, self::SELECT.' AND a.asset_id=? AND a.owner_id=? AND a.world_id=?', [$id,$source['owner_id'],$world]) ?: throw new DomainException('not_found');
        }
        return self::publicItem($item, $this->access->accountId);
    }
}
