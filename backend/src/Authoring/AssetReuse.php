<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Audit;
use App\Database\Connection;
use DomainException;
use PDO;

/**
 * Cross-world reuse for an owner or an explicitly granted version. Logical references stay world scoped;
 * hard links keep a single physical payload. Repeated reuse returns the same
 * existing compatible target asset. No permission or license is broadened.
 */
final readonly class AssetReuse
{
    public function __construct(private Access $access)
    {
    }

    private static function row(PDO $db, string $sql, array $args): array|false
    {
        $q = $db->prepare($sql);
        $q->execute($args);
        return $q->fetch();
    }

    public function reuse(string $source, string $target, string $id, ?string $draft): array
    {
        $this->access->requireScope('assets:write');
        $db = Connection::pdo();
        $newPath = null;
        $db->beginTransaction();
        try {
            // Serialize all reuse/asset reservations of this account.
            if (!self::row($db, 'SELECT id FROM users WHERE id=? AND blocked_at IS NULL FOR UPDATE', [$this->access->accountId])) {
                throw new DomainException('not_found');
            }
            $worlds = array_values(array_unique([$source,$target]));
            sort($worlds, SORT_STRING);
            foreach ($worlds as $world) {
                if (!self::row(
                    $db,
                    "SELECT world_id FROM worlds WHERE world_id=? AND blocked=0 AND status IN ('reserved','active')"
                    .($world === $target ? ' AND owner_id=?' : '').' FOR UPDATE',
                    $world === $target ? [$world,$this->access->accountId] : [$world]
                )) {
                    throw new DomainException('not_found');
                }
            }
            if ($draft !== null) {
                $resolved = $this->access->assetDraft($draft, true);
                if ($resolved !== $target || $this->access->draftAssets($target, $draft) !== null) {
                    throw new DomainException('not_found');
                }
            } else {
                $this->access->assetRelease($target, false, true);
            }
            // Playing a source world is not sufficient; the owner or the exact library grant must authorize reuse.
            $item = AssetVersions::source($db, $id, $this->access->accountId, true);
            if ($item['world_id'] !== $source) {
                throw new DomainException('not_found');
            }
            $item['metadata'] = json_decode($item['metadata'], true, flags:JSON_THROW_ON_ERROR);
            $item['roles'] = json_decode($item['roles'], true, flags:JSON_THROW_ON_ERROR);
            if (in_array(PhonemeJobs::ROLE, $item['roles'], true)) {
                throw new DraftError('phoneme_unreviewed', '/asset_id');
            }
            if (($item['metadata']['usage'] ?? null) !== $source) {
                throw new DomainException('not_found');
            }
            // Hash, bytes, extension, MIME and ordinary file validation before linking.
            Assets::bytes($item);
            if ($source === $target) {
                $db->commit();
                return ['world_id' => $target,'asset_id' => $id,'sha256' => $item['sha256'],'reused' => true,'physical_copy' => false];
            }
            $query = $db->prepare("SELECT asset_id,roles,origin,license,metadata,LOWER(HEX(sha256)) AS sha256
                FROM world_assets WHERE world_id=? AND owner_id=? AND contribution_id IS NULL AND status='ready' AND sha256=UNHEX(?)"
                .($draft === null ? ' AND shared=1' : '').' ORDER BY asset_id FOR UPDATE');
            $query->execute([$target,$this->access->accountId,$item['sha256']]);
            foreach ($query->fetchAll() as $same) {
                if ($same['license'] !== $item['license'] || $same['origin'] !== $item['origin'] || array_diff($item['roles'], json_decode($same['roles'], true, flags:JSON_THROW_ON_ERROR))) {
                    continue;
                }
                $targetVersion = self::row($db, 'SELECT credit FROM asset_library_versions WHERE asset_id=?', [$same['asset_id']]);
                if ($targetVersion && $targetVersion['credit'] !== ($item['credit'] ?? '')) {
                    continue;
                }
                $same['metadata'] = json_decode($same['metadata'], true, flags:JSON_THROW_ON_ERROR);
                Assets::bytes($same);
                AssetVersions::recordReuse($db, $item, $same['asset_id'], $this->access->accountId);
                $db->commit();
                return ['world_id' => $target,'asset_id' => $same['asset_id'],'sha256' => $item['sha256'],'reused' => true,'physical_copy' => false];
            }
            $size = $item['metadata']['size'];
            // Logical quota is unchanged from ordinary uploads, even for a linked inode.
            if ($size > AssetUploads::remaining($this->access->accountId)) {
                throw new DraftError('ASSET_LIMIT_EXCEEDED', '/asset_id');
            }
            $newId = bin2hex(random_bytes(16)).'.'.pathinfo($id, PATHINFO_EXTENSION);
            $path = Assets::ROOT.'/'.$newId;
            if (!function_exists('link') || !@link(Assets::ROOT.'/'.$id, $path)) {
                throw new DraftError('asset_link_unavailable', '/asset_id', hint:'Speicher unterstützt keine sichere Dateiverknüpfung. Es wurde kein Duplikat geschrieben.');
            }
            $newPath = $path;
            $meta = $item['metadata'];
            // A generation job and original draft belong to the source, not the target.
            unset($meta['prompt_ref'],$meta['fixture']);
            $meta['usage'] = $target;
            $meta['draft_id'] = $draft;
            $db->prepare("INSERT INTO world_assets (asset_id,world_id,owner_id,contribution_id,shared,sha256,roles,origin,license,metadata,status,mime,bytes,created_at)
                VALUES (?,?,?,NULL,?,UNHEX(?),?,?,?,?,'ready',?,?,UTC_TIMESTAMP(6))")->execute([
                $newId,$target,$this->access->accountId,(int)($draft === null),$item['sha256'],
                json_encode($item['roles'], JSON_THROW_ON_ERROR),$item['origin'],$item['license'],
                json_encode($meta, JSON_THROW_ON_ERROR),$meta['mime'],$size,
            ]);
            AssetVersions::recordReuse($db, $item, $newId, $this->access->accountId);
            if ($this->access->actorId !== $this->access->accountId) {
                (new Audit($db))->record($this->access->actorId, 'asset.reuse', $newId, $target);
            }
            $db->commit();
            $newPath = null;
            return ['world_id' => $target,'asset_id' => $newId,'sha256' => $item['sha256'],'reused' => false,'physical_copy' => false];
        } finally {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
            if ($newPath !== null) {
                @unlink($newPath);
            }
        }
    }
}
