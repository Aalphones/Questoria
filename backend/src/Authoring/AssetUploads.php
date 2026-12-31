<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Audit;
use App\Auth\McpAuth;
use App\Database\Connection;
use App\Documents\ConceptFiles;
use PDO;
use PDOException;
use PDOStatement;
use RuntimeException;
use Throwable;

final readonly class AssetUploads
{
    private const QUARANTINE = __DIR__ . '/../../storage/quarantine/';
    private PDO $db;
    public function __construct(private array $grant, private Access $access)
    {
        $this->db = Connection::pdo();
    }

    private function query(string $sql, array $params): PDOStatement
    {
        $query = $this->db->prepare($sql);
        $query->execute($params);
        return $query;
    }

    /** Weltmedien, Konzeptdateien und vorgemerkte Uploads teilen sich ein Kontingent je Konto. */
    private static function usage(int $account, ?string $exclude = null): int
    {
        $query = Connection::pdo()->prepare(
            "SELECT (SELECT COALESCE(SUM(bytes), 0) FROM world_assets WHERE owner_id = ?)
             + (SELECT COALESCE(SUM(bytes), 0) FROM asset_uploads WHERE user_id = ? AND upload_id <> ?
                AND status IN ('prepared','received') AND expires_at > UTC_TIMESTAMP())
             + (SELECT COALESCE(SUM(f.bytes), 0) FROM document_files f JOIN documents d ON d.document_id = f.document_id
                WHERE d.owner_id = ? AND f.file_id <> ?
                AND (f.status = 'ready' OR f.created_at > UTC_TIMESTAMP() - INTERVAL ? SECOND))",
        );
        $query->execute([$account, $account, $exclude ?? '', $account, $exclude ?? '', ConceptFiles::ADDRESS_SECONDS]);
        return (int) $query->fetchColumn();
    }

    /** `$exclude` nennt den Upload oder die Konzeptdatei, deren Vormerkung gerade eingelöst wird. */
    public static function remaining(int $account, ?string $exclude = null): int
    {
        return max(0, self::quota() - self::usage($account, $exclude));
    }

    private static function quota(): int
    {
        return max(0, (int) ($_ENV['QUOTA_ASSET_BYTES'] ?? 524288000));
    }

    public function limits(): array
    {
        $used = self::usage($this->access->accountId);
        return [
            'asset_roles' => AssetValidator::limits(), 'inline_limit' => AssetValidator::INLINE,
            'quota_asset_bytes' => self::quota(), 'remaining_asset_bytes' => max(0, self::quota() - $used),
            'used_asset_bytes' => $used,
        ];
    }

    private function cleanup(): void
    {
        $old = $this->db->query(
            'SELECT upload_id FROM asset_uploads WHERE created_at < UTC_TIMESTAMP() - INTERVAL 1 DAY ORDER BY created_at LIMIT 50',
        );
        foreach ($old->fetchAll(PDO::FETCH_COLUMN) as $id) {
            $path = self::QUARANTINE . $id;
            if (!file_exists($path) || @unlink($path)) {
                $this->query('DELETE FROM asset_uploads WHERE upload_id = ?', [$id]);
            }
        }
    }

    public function prepare(array $args): array
    {
        $this->cleanup();
        $max = AssetValidator::limit($args['role'], $args['mime']);
        if (isset($args['sha256']) && !preg_match('/^[a-f0-9]{64}$/iD', $args['sha256'])) {
            throw new DraftError('invalid_hash', '/sha256');
        }
        try {
            $target = $this->target($args);
            $this->lock($args, $target);
            if ($target['job'] !== null) {
                $lease = $this->access->leasedMediaJob($target['job'], $this->grant['family'], true);
                AudioJobs::checkOutput($lease['type'], $args['role'], $args['mime']);
                PhonemeJobs::checkRole(json_decode($lease['input'], true, flags:JSON_THROW_ON_ERROR), $args['role'], $args['mime']);
            } else {
                PhonemeJobs::checkRole(null, $args['role'], $args['mime']);
            }
            if ($args['bytes'] < 1 || $args['bytes'] > min($max, self::remaining($target['owner']))) {
                throw new DraftError('ASSET_LIMIT_EXCEEDED', '/bytes');
            }
            $id = bin2hex(random_bytes(16));
            $key = (new McpAuth($this->db))->issue($this->grant, 'upload', 'assets:write', 600);
            $this->query(
                "INSERT INTO asset_uploads (upload_id, token_hash, user_id, world_id, draft_id, job_id, role, mime, bytes, sha256, status, expires_at, created_at)
                 VALUES (?,?,?,?,?,?,?,?,?,UNHEX(?),'prepared',UTC_TIMESTAMP() + INTERVAL 600 SECOND,UTC_TIMESTAMP())",
                [$id, hash('sha256', $key), $target['owner'], $target['world'], $target['draft'], $target['job'],
                    $args['role'], $args['mime'], $args['bytes'], $args['sha256'] ?? null],
            );
            $this->db->commit();
            return [
                'upload_id' => $id, 'url' => rtrim($_ENV['MCP_ISSUER'], '/') . '/upload/' . $key,
                'max_bytes' => $max, 'inline_limit' => AssetValidator::INLINE, 'expires_in' => 600,
            ];
        } finally {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
        }
    }

    // Die Adresse ist bereits verbraucht, auch wenn der Client den PUT abbricht.
    public static function receive(array $upload): void
    {
        $id = $upload['upload_id'];
        $size = (int) $upload['bytes'];
        $path = self::QUARANTINE . $id;
        $db = Connection::pdo();
        try {
            $bytes = file_get_contents('php://input', false, null, 0, $size + 1);
            if ($bytes === false || strlen($bytes) !== $size) {
                throw new DraftError(strlen((string) $bytes) > $size ? 'ASSET_LIMIT_EXCEEDED' : 'incomplete_upload', '/bytes');
            }
            self::write($path, $bytes);
            $update = $db->prepare(
                "UPDATE asset_uploads SET status = 'received' WHERE upload_id = ? AND status = 'prepared' AND expires_at > UTC_TIMESTAMP()",
            );
            $update->execute([$id]);
            if (!$update->rowCount()) {
                throw new DraftError('expired_upload', '/upload_id');
            }
        } catch (Throwable $error) {
            $db->prepare("UPDATE asset_uploads SET status = 'rejected' WHERE upload_id = ? AND status = 'prepared'")->execute([$id]);
            throw $error;
        }
    }

    public static function write(string $path, string $bytes): void
    {
        $dir = dirname($path);
        if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
            throw new RuntimeException('storage');
        }
        $file = @fopen($path, 'xb');
        if (!$file) {
            throw new RuntimeException('storage');
        }
        $written = fwrite($file, $bytes);
        if (!fclose($file) || $written !== strlen($bytes)) {
            @unlink($path);
            throw new RuntimeException('storage');
        }
    }

    private function target(array $args, bool $lock = false): array
    {
        return $this->access->assetTarget($args, $this->grant['family'], $lock);
    }

    private function lock(array $args, array $target): void
    {
        // Alle Reservierungen eines Kontos vor dem ersten konsistenten Lesen serialisieren.
        $this->db->beginTransaction();
        $this->query('SELECT id FROM users WHERE id IN (?, ?) ORDER BY id FOR UPDATE', [$this->access->accountId, $target['owner']]);
        $owner = $this->query('SELECT id FROM users WHERE id = ? AND blocked_at IS NULL FOR UPDATE', [$target['owner']])->fetchColumn();
        if (!$owner || $this->target($args, true) !== $target) {
            throw new DraftError('not_found', '/arguments');
        }
    }

    private function previous(array $key, string $hash): ?array
    {
        $row = $this->query(
            'SELECT request_hash, response FROM draft_requests WHERE user_id = ? AND draft_id = ? AND idempotency_key = ?',
            $key,
        )->fetch();
        if (!$row) {
            return null;
        }
        if ($row['request_hash'] !== $hash) {
            throw new DraftError('key_reused', '/idempotency_key');
        }
        return json_decode($row['response'], true, flags: JSON_THROW_ON_ERROR);
    }

    private function input(array $args, array $target): array
    {
        $inline = isset($args['content_base64']);
        $upload = $this->query(
            'SELECT * FROM asset_uploads WHERE upload_id = ? AND world_id = ? AND draft_id <=> ? AND job_id <=> ? AND user_id = ?
             AND expires_at > UTC_TIMESTAMP() AND status = ? FOR UPDATE',
            [$args['upload_id'], $target['world'], $target['draft'], $target['job'], $target['owner'], $inline ? 'prepared' : 'received'],
        )->fetch();
        if (!$upload || $upload['upload_id'] !== $args['upload_id']) {
            throw new DraftError('invalid_upload', '/upload_id');
        }
        if ($inline) {
            if ($upload['bytes'] > AssetValidator::INLINE) {
                throw new DraftError('ASSET_LIMIT_EXCEEDED', '/content_base64');
            }
            $claim = $this->query(
                "UPDATE mcp_tokens SET revoked = 1 WHERE token_hash = ? AND family = ? AND kind = 'upload'
                 AND revoked = 0 AND expires_at > UTC_TIMESTAMP()",
                [$upload['token_hash'], $this->grant['family']],
            );
            if (!$claim->rowCount()) {
                throw new DraftError('invalid_upload', '/upload_id');
            }
            $bytes = base64_decode($args['content_base64'], true);
        } else {
            $bytes = @file_get_contents(self::QUARANTINE . $upload['upload_id']);
        }
        if ($bytes === false || strlen($bytes) !== (int) $upload['bytes']) {
            throw new DraftError('invalid_size', '/bytes');
        }
        if ($upload['sha256'] !== null && !hash_equals($upload['sha256'], hash('sha256', $bytes, true))) {
            throw new DraftError('hash_mismatch', '/sha256');
        }
        return [$bytes, $upload['mime'], $upload['role']];
    }

    public function finish(array $args): array
    {
        $meta = $args['metadata'];
        AssetKeywords::tags($meta['tags'] ?? [], '/metadata/tags');
        if (isset($meta['label'])) {
            AssetKeywords::label($meta['label'], '/metadata/label');
        }
        $id = $meta['asset_id'];
        if (!preg_match(AssetValidator::ID, $id)) {
            throw new DraftError('invalid_id', '/metadata/asset_id');
        }
        foreach (['origin', 'license'] as $name) {
            if (trim($meta[$name]) === '' || strlen($meta[$name]) > 65535) {
                throw new DraftError('invalid_metadata', '/metadata/' . $name);
            }
        }
        if (trim($args['idempotency_key']) === '' || strlen($args['idempotency_key']) > 255) {
            throw new DraftError('invalid_key', '/idempotency_key');
        }
        $target = $this->target($args);
        $draft = $target['draft'];
        $key = [$target['owner'], $draft, $args['idempotency_key']];
        $hash = hash('sha256', json_encode(['asset', $args], JSON_THROW_ON_ERROR), true);
        if ($draft !== null && ($previous = $this->previous($key, $hash))) {
            return $previous;
        }
        $upload = $args['upload_id'] ?? null;
        try {
            $this->lock($args, $target);
            if ($draft === null) {
                $requests = new JobRequests($this->db, $this->access->accountId, $this->grant['family']);
                $result = $requests->once(
                    $upload === null ? 'import_asset' : 'finalize_asset_upload',
                    $args,
                    function () use ($args, $target, $upload, $meta, &$path, &$written): array {
                        return $this->save($args, $target, $upload, $meta, $path, $written);
                    },
                );
            } else {
                if ($previous = $this->previous($key, $hash)) {
                    return $previous;
                }
                $result = $this->save($args, $target, $upload, $meta, $path, $written);
                $this->query(
                    'INSERT INTO draft_requests (user_id, draft_id, idempotency_key, request_hash, response) VALUES (?,?,?,?,?)',
                    [...$key, $hash, json_encode($result, JSON_THROW_ON_ERROR)],
                );
            }
            $this->db->commit();
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
                if ($written ?? false) {
                    @unlink($path);
                }
            }
            if ($upload !== null && $error instanceof DraftError && !isset($args['content_base64'])
                && preg_match('/^[a-f0-9]{32}$/D', $upload) && in_array($error->path, ['/bytes', '/sha256', '/mime'], true)) {
                $rejected = $this->query(
                    "UPDATE asset_uploads SET status = 'rejected' WHERE upload_id = ? AND user_id = ?
                     AND world_id = ? AND draft_id <=> ? AND job_id <=> ? AND status = 'received'",
                    [$upload, $target['owner'], $target['world'], $draft, $target['job']],
                );
                if ($rejected->rowCount()) {
                    @unlink(self::QUARANTINE . $upload);
                }
            }
            throw $error;
        } finally {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
        }
        if ($upload !== null && !isset($args['content_base64'])) {
            @unlink(self::QUARANTINE . $upload);
        }
        return $result;
    }

    private function save(array $args, array $target, ?string $upload, array $meta, ?string &$path, ?bool &$written): array
    {
        $id = $meta['asset_id'];
        if ($upload === null) {
            $role = $args['role'];
            $mime = AssetValidator::sourceMime($id);
            $bytes = AssetImport::download($args['source_url'], min(self::remaining($target['owner']), AssetValidator::limit($role, $mime)));
        } else {
            [$bytes, $mime, $role] = $this->input($args, $target);
        }
        if ($mime !== AssetValidator::sourceMime($id)) {
            throw new DraftError('invalid_extension', '/metadata/asset_id');
        }
        if (!in_array($role, $meta['roles'], true)) {
            throw new DraftError('missing_role', '/metadata/roles');
        }
        foreach ($meta['roles'] as $other) {
            AssetValidator::limit($other, $mime);
        }
        $remaining = self::remaining($target['owner'], $upload);
        if (strlen($bytes) > $remaining) {
            throw new DraftError('ASSET_LIMIT_EXCEEDED', '/bytes');
        }
        $jobInput = null;
        if ($target['job'] !== null) {
            $meta['prompt_ref'] = $target['job'];
            $jobRow = $this->access->leasedMediaJob($target['job'], $this->grant['family'], true);
            $jobInput = json_decode($jobRow['input'], true, flags:JSON_THROW_ON_ERROR);
        } elseif ($target['draft'] !== null && isset($meta['prompt_ref'])) {
            // Old worker protocol finished in its leased draft, with the job id in metadata.
            $legacy = $this->query(
                "SELECT input FROM jobs WHERE job_id=? AND world_id=? AND draft_id=? AND user_id=?
              AND claimed_family=? AND status='claimed' AND lease_until>UTC_TIMESTAMP(6)",
                [$meta['prompt_ref'],$target['world'],$target['draft'],$target['owner'],$this->grant['family']]
            )->fetchColumn();
            if ($legacy !== false) {
                $jobInput = json_decode($legacy, true, flags:JSON_THROW_ON_ERROR);
            }
        }
        PhonemeJobs::checkRole($target['job'] !== null ? $jobInput : null, $role, $mime, $meta['roles']);
        if (PhonemeJobs::isCandidate($jobInput ?? []) && ($target['job'] === null || $target['draft'] === null || $meta['origin'] !== 'generated:qwen3-phoneme' || $meta['license'] !== 'own')) {
            throw new DraftError('invalid_phoneme_asset', '/metadata');
        }
        $region = isset($jobInput['region_edit']);
        if (in_array('conditioning', $meta['roles'], true) && ($role !== 'conditioning' || $meta['roles'] !== ['conditioning'])) {
            throw new DraftError('invalid_region_mask', '/metadata/roles');
        }
        if ($region) {
            // The lossless path is only for the leased job, never user metadata or imports.
            $expected = ['answer_image' => 'answer','icon' => 'achievement'][$jobInput['role']] ?? $jobInput['role'];
            if ($target['job'] === null || $mime !== 'image/png' || $role !== $expected || $meta['roles'] !== [$role]) {
                throw new DraftError('invalid_region_output', '/mime');
            }
        }
        $checked = AssetValidator::check($bytes, $mime, $role, $region);
        if (strlen($checked['bytes']) > $remaining) {
            throw new DraftError('ASSET_LIMIT_EXCEEDED', '/bytes');
        }
        unset($meta['region_edit_verified']);
        if ($region) {
            $requester = new Assets($this->access->jobRequester((int)$jobRow['user_id']));
            [$source,$mask] = RegionEdit::assets($requester, $jobRow['world_id'], $jobRow['draft_id'], $jobInput['release_id'] ?? null, $jobInput['region_edit']);
            RegionEdit::validate($source, $mask, $checked['bytes']);
            $meta['region_edit_verified'] = true;
        }
        $meta = array_replace($meta, AssetKeywords::decoration($meta['roles'], $meta['tags'] ?? [], $meta['label'] ?? null, $jobInput));
        if (PhonemeJobs::isCandidate($jobInput ?? [])) {
            $checked['metadata']['phoneme_id'] = $jobInput['phoneme_id'];
        }
        $result = $this->register($target, $meta, $checked);
        if ($upload !== null) {
            $this->query("UPDATE asset_uploads SET status = 'finalized' WHERE upload_id = ?", [$upload]);
        }
        $path = Assets::ROOT . '/' . $id;
        self::write($path, $checked['bytes']);
        $written = true;
        if ($this->access->actorId !== $target['owner']) {
            (new Audit($this->db))->record($this->access->actorId, 'asset.save', $id, $target['world']);
        }
        return $result;
    }

    private function register(array $target, array $meta, array $checked): array
    {
        $world = $target['world'];
        $draft = $target['draft'];
        $id = $meta['asset_id'];
        $mime = $checked['mime'];
        $size = strlen($checked['bytes']);
        $sha = hash('sha256', $checked['bytes']);
        $details = $checked['metadata'] + [
            'mime' => $mime, 'size' => $size, 'usage' => $world, 'draft_id' => $draft,
        ] + array_intersect_key($meta, array_flip(['tags', 'label', 'needs_keywords', 'style_id', 'prompt_ref', 'sprite_base', 'region_edit_verified']));
        // Medien eines Beitragsentwurfs bleiben beim Mitwirkenden und gehören nur zu diesem Beitrag.
        $contribution = $draft === null ? null : $this->query('SELECT contribution_id FROM drafts WHERE draft_id = ?', [$draft])->fetchColumn();
        try {
            $this->query(
                "INSERT INTO world_assets (asset_id, world_id, owner_id, contribution_id, shared, sha256, roles, origin, license, metadata, status, mime, bytes, created_at)
                 VALUES (?,?,?,?,?,UNHEX(?),?,?,?,?,'ready',?,?,UTC_TIMESTAMP(6))",
                [$id, $world, $target['owner'], $contribution ?: null, (int) ($draft === null), $sha, json_encode($meta['roles'], JSON_THROW_ON_ERROR),
                    $meta['origin'], $meta['license'], json_encode($details, JSON_THROW_ON_ERROR), $mime, $size],
            );
        } catch (PDOException $error) {
            if (($error->errorInfo[1] ?? null) === 1062) {
                throw new DraftError('invalid_id', '/metadata/asset_id');
            }
            throw $error;
        }
        return ['asset_id' => $id, 'sha256' => $sha, 'metadata' => $details];
    }
}
