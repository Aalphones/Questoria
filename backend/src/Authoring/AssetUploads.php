<?php

declare(strict_types=1);

namespace App\Authoring;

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
    private Access $access;

    public function __construct(private array $grant)
    {
        $this->db = Connection::pdo();
        $this->access = Access::mcp($grant);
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
            'used_asset_bytes' => $used, 'quota_jobs_per_day' => Jobs::quota(),
            'quota_jobs_global_per_day' => Jobs::globalQuota(),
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
            $world = $this->lock($args['draft_id']);
            if ($args['bytes'] < 1 || $args['bytes'] > min($max, self::remaining($this->access->accountId))) {
                throw new DraftError('ASSET_LIMIT_EXCEEDED', '/bytes');
            }
            $id = bin2hex(random_bytes(16));
            $key = (new McpAuth($this->db))->issue($this->grant, 'upload', 'assets:write', 600);
            $this->query(
                "INSERT INTO asset_uploads (upload_id, token_hash, user_id, world_id, draft_id, role, mime, bytes, sha256, status, expires_at, created_at)
                 VALUES (?,?,?,?,?,?,?,?,UNHEX(?),'prepared',UTC_TIMESTAMP() + INTERVAL 600 SECOND,UTC_TIMESTAMP())",
                [$id, hash('sha256', $key), $this->access->accountId, $world, $args['draft_id'],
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

    private function lock(string $draft): string
    {
        // Alle Reservierungen eines Kontos vor dem ersten konsistenten Lesen serialisieren.
        $this->db->beginTransaction();
        $this->query('SELECT id FROM users WHERE id = ? FOR UPDATE', [$this->access->accountId]);
        return $this->access->assetDraft($draft, true);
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

    private function input(array $args): array
    {
        $inline = isset($args['content_base64']);
        $upload = $this->query(
            'SELECT * FROM asset_uploads WHERE upload_id = ? AND draft_id = ? AND user_id = ?
             AND expires_at > UTC_TIMESTAMP() AND status = ? FOR UPDATE',
            [$args['upload_id'], $args['draft_id'], $this->access->accountId, $inline ? 'prepared' : 'received'],
        )->fetch();
        if (!$upload || $upload['upload_id'] !== $args['upload_id']) {
            throw new DraftError('invalid_upload', '/upload_id');
        }
        if ($inline) {
            if ($upload['bytes'] > AssetValidator::INLINE) {
                throw new DraftError('ASSET_LIMIT_EXCEEDED', '/content_base64');
            }
            $claim = $this->query(
                "UPDATE mcp_tokens SET revoked = 1 WHERE token_hash = ? AND kind = 'upload' AND revoked = 0 AND expires_at > UTC_TIMESTAMP()",
                [$upload['token_hash']],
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
        $draft = $args['draft_id'];
        $meta = $args['metadata'];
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
        $key = [$this->access->accountId, $draft, $args['idempotency_key']];
        $hash = hash('sha256', json_encode(['asset', $args], JSON_THROW_ON_ERROR), true);
        $this->access->assetDraft($draft);
        if ($previous = $this->previous($key, $hash)) {
            return $previous;
        }
        $upload = $args['upload_id'] ?? null;
        if ($upload === null) {
            $role = $args['role'];
            $mime = AssetValidator::sourceMime($id);
            $bytes = AssetImport::download($args['source_url'], min(self::remaining($this->access->accountId), AssetValidator::limit($role, $mime)));
        }
        try {
            $world = $this->lock($draft);
            if ($previous = $this->previous($key, $hash)) {
                return $previous;
            }
            if ($upload !== null) {
                [$bytes, $mime, $role] = $this->input($args);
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
            $remaining = self::remaining($this->access->accountId, $upload);
            if (strlen($bytes) > $remaining) {
                throw new DraftError('ASSET_LIMIT_EXCEEDED', '/bytes');
            }
            $checked = AssetValidator::check($bytes, $mime, $role);
            if (strlen($checked['bytes']) > $remaining) {
                throw new DraftError('ASSET_LIMIT_EXCEEDED', '/bytes');
            }
            $result = $this->register($world, $draft, $meta, $checked);
            if ($upload !== null) {
                $this->query("UPDATE asset_uploads SET status = 'finalized' WHERE upload_id = ?", [$upload]);
            }
            $this->query(
                'INSERT INTO draft_requests (user_id, draft_id, idempotency_key, request_hash, response) VALUES (?,?,?,?,?)',
                [...$key, $hash, json_encode($result, JSON_THROW_ON_ERROR)],
            );
            $path = Assets::ROOT . '/' . $id;
            self::write($path, $checked['bytes']);
            $written = true;
            $this->db->commit();
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
                if (isset($written)) {
                    @unlink($path);
                }
            }
            if ($upload !== null && $error instanceof DraftError && !isset($args['content_base64'])
                && preg_match('/^[a-f0-9]{32}$/D', $upload) && in_array($error->path, ['/bytes', '/sha256', '/mime'], true)) {
                $rejected = $this->query(
                    "UPDATE asset_uploads SET status = 'rejected' WHERE upload_id = ? AND user_id = ?
                     AND draft_id = ? AND status = 'received'",
                    [$upload, $this->access->accountId, $draft],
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

    private function register(string $world, string $draft, array $meta, array $checked): array
    {
        $id = $meta['asset_id'];
        $mime = $checked['mime'];
        $size = strlen($checked['bytes']);
        $sha = hash('sha256', $checked['bytes']);
        $details = $checked['metadata'] + [
            'mime' => $mime, 'size' => $size, 'usage' => $world, 'draft_id' => $draft,
        ] + array_intersect_key($meta, array_flip(['tags', 'style_id', 'prompt_ref', 'sprite_base']));
        // Medien eines Beitragsentwurfs bleiben beim Mitwirkenden und gehören nur zu diesem Beitrag.
        $contribution = $this->query('SELECT contribution_id FROM drafts WHERE draft_id = ?', [$draft])->fetchColumn();
        try {
            $this->query(
                "INSERT INTO world_assets (asset_id, world_id, owner_id, contribution_id, sha256, roles, origin, license, metadata, status, mime, bytes, created_at)
                 VALUES (?,?,?,?,UNHEX(?),?,?,?,?,'ready',?,?,UTC_TIMESTAMP(6))",
                [$id, $world, $this->access->accountId, $contribution ?: null, $sha, json_encode($meta['roles'], JSON_THROW_ON_ERROR),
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
