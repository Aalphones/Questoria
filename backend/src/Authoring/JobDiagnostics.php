<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Scopes;
use PDO;
use PDOStatement;

/** Private, kurzlebige Diagnosebilder: keine Medienaufträge und keine Welt-Assets. */
final readonly class JobDiagnostics
{
    public const MAX_BYTES = 8 * 1024 * 1024;
    public const CHUNK_BYTES = 360 * 1024;
    private const ELIGIBLE = "j.type = 'image' AND j.status = 'failed' AND (j.error REGEXP '^generation_(alpha_qa|sheet_qa|sprite_preflight)(:|$)')";

    public function __construct(private PDO $db, private array $grant)
    {
    }

    private function query(string $sql, array $params = []): PDOStatement
    {
        $query = $this->db->prepare($sql);
        $query->execute($params);
        return $query;
    }

    public function run(string $tool, array $args): array
    {
        $user = (int) $this->grant['user_id'];
        $scope = in_array($tool, ['request_job_diagnostic', 'get_job_diagnostic'], true) ? 'development:approve' : 'jobs:work';
        if (!Scopes::isOperator($user) || !in_array($scope, $this->grant['scopes'], true)) {
            throw new DraftError('forbidden', '/job_id');
        }
        if (isset($args['job_id']) && !preg_match('/^[a-f0-9]{32}$/D', $args['job_id'])) {
            throw new DraftError('invalid_job_id', '/job_id');
        }
        $this->db->beginTransaction();
        try {
            // Same owner lock as Jobs, no races between requests, claim and append.
            $this->query('SELECT id FROM users WHERE id = ? FOR UPDATE', [$user]);
            $this->query('DELETE d FROM job_diagnostics d JOIN jobs j ON j.job_id = d.job_id WHERE j.user_id = ? AND d.expires_at <= UTC_TIMESTAMP(6)', [$user]);
            $result = match ($tool) {
                'request_job_diagnostic' => $this->request($args['job_id'], $user),
                'get_job_diagnostic' => $this->get($args['job_id'], $user),
                'claim_job_diagnostic' => $this->claim($user),
                'append_job_diagnostic' => $this->append($args, $user),
            };
            $this->db->commit();
            return $result;
        } finally {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
        }
    }

    private function eligible(string $id, int $user): void
    {
        if (!$this->query('SELECT j.job_id FROM jobs j WHERE j.job_id = ? AND j.user_id = ? AND ' . self::ELIGIBLE, [$id, $user])->fetchColumn()) {
            throw new DraftError('not_found', '/job_id');
        }
    }

    private function record(string $id, int $user): array
    {
        $row = $this->query('SELECT d.*, d.lease_until > UTC_TIMESTAMP(6) AS valid_lease FROM job_diagnostics d JOIN jobs j ON j.job_id = d.job_id '
            . 'WHERE d.job_id = ? AND j.user_id = ? AND ' . self::ELIGIBLE, [$id, $user])->fetch();
        if (!$row) {
            throw new DraftError('not_found', '/job_id');
        }
        return $row;
    }

    private function summary(array $row): array
    {
        return ['job_id' => $row['job_id'], 'status' => $row['status'], 'expires_at' => $row['expires_at'],
            'bytes' => (int) $row['received_bytes']] + ($row['status'] === 'ready' ? ['sha256' => $row['sha256']] : []);
    }

    private function request(string $id, int $user): array
    {
        $this->eligible($id, $user);
        $existing = $this->query('SELECT * FROM job_diagnostics WHERE job_id = ?', [$id])->fetch();
        if ($existing) {
            return $this->summary($existing);
        }
        if ((int) $this->query('SELECT COUNT(*) FROM job_diagnostics d JOIN jobs j ON j.job_id = d.job_id WHERE j.user_id = ?', [$user])->fetchColumn() >= 5) {
            throw new DraftError('diagnostic_limit', '/job_id', hint: 'Höchstens fünf Diagnosebilder je Betreiber innerhalb von 24 Stunden.');
        }
        $this->query('INSERT INTO job_diagnostics (job_id, expires_at) VALUES (?, UTC_TIMESTAMP(6) + INTERVAL 24 HOUR)', [$id]);
        return $this->summary($this->record($id, $user));
    }

    private function claim(int $user): array
    {
        $row = $this->query('SELECT d.job_id FROM job_diagnostics d JOIN jobs j ON j.job_id = d.job_id WHERE j.user_id = ? AND ' . self::ELIGIBLE
            . " AND (d.status = 'pending' OR (d.status = 'claimed' AND d.lease_until <= UTC_TIMESTAMP(6))) ORDER BY d.expires_at, d.job_id LIMIT 1", [$user])->fetch();
        if (!$row) {
            return ['job_id' => null];
        }
        $id = $row['job_id'];
        $token = bin2hex(random_bytes(16));
        $this->query('DELETE FROM job_diagnostic_chunks WHERE job_id = ?', [$id]);
        $this->query("UPDATE job_diagnostics SET status = 'claimed', family = ?, lease_token = ?, lease_until = UTC_TIMESTAMP(6) + INTERVAL 15 MINUTE, total_bytes = NULL, sha256 = NULL, received_bytes = 0 WHERE job_id = ?", [$this->grant['family'], $token, $id]);
        return ['job_id' => $id, 'lease_token' => $token];
    }

    private function get(string $id, int $user): array
    {
        $row = $this->record($id, $user);
        $result = $this->summary($row);
        if ($row['status'] === 'ready') {
            $raw = $this->assemble($id, (int) $row['total_bytes']);
            self::verifyImage($raw, $row['sha256']);
            $result['_content'] = [['type' => 'image', 'mimeType' => 'image/png', 'data' => base64_encode($raw)]];
        }
        return $result;
    }

    private function append(array $a, int $user): array
    {
        $id = $a['job_id'];
        $row = $this->record($id, $user);
        if (!$row['valid_lease'] || $row['status'] !== 'claimed' || $row['family'] !== $this->grant['family']
            || !is_string($row['lease_token']) || !hash_equals($row['lease_token'], $a['lease_token'])) {
            throw new DraftError('lease_expired', '/job_id');
        }
        if ($a['unavailable'] ?? false) {
            if (isset($a['offset']) || isset($a['total_bytes']) || isset($a['sha256']) || isset($a['content_base64'])) {
                throw new DraftError('invalid_diagnostic', '/arguments');
            }
            $this->query('DELETE FROM job_diagnostic_chunks WHERE job_id = ?', [$id]);
            $this->query("UPDATE job_diagnostics SET status = 'unavailable', family = NULL, lease_token = NULL, lease_until = NULL, total_bytes = NULL, sha256 = NULL, received_bytes = 0 WHERE job_id = ?", [$id]);
            return $this->summary($this->record($id, $user));
        }
        $raw = self::decodeChunk($a, $row);
        $query = $this->db->prepare('INSERT INTO job_diagnostic_chunks (job_id, byte_offset, bytes) VALUES (?, ?, ?)');
        $query->bindValue(1, $id);
        $query->bindValue(2, $a['offset'], PDO::PARAM_INT);
        $query->bindValue(3, $raw, PDO::PARAM_LOB);
        $query->execute();
        $received = $a['offset'] + strlen($raw);
        $done = $received === $a['total_bytes'];
        if ($done) {
            try {
                self::verifyImage($this->assemble($id, $received), $a['sha256']);
            } catch (DraftError) {
                $this->query('DELETE FROM job_diagnostic_chunks WHERE job_id = ?', [$id]);
                $this->query("UPDATE job_diagnostics SET status = 'unavailable', family = NULL, lease_token = NULL, lease_until = NULL, total_bytes = NULL, sha256 = NULL, received_bytes = 0 WHERE job_id = ?", [$id]);
                return $this->summary($this->record($id, $user));
            }
        }
        $this->query(
            'UPDATE job_diagnostics SET status = ?, total_bytes = ?, sha256 = ?, received_bytes = ?, '
            . 'family = IF(?, NULL, family), lease_token = IF(?, NULL, lease_token), lease_until = IF(?, NULL, UTC_TIMESTAMP(6) + INTERVAL 15 MINUTE) WHERE job_id = ?',
            [$done ? 'ready' : 'claimed', $a['total_bytes'], $a['sha256'], $received, (int) $done, (int) $done, (int) $done, $id]
        );
        return $this->summary($this->record($id, $user));
    }

    public static function decodeChunk(array $a, array $row): string
    {
        $total = $a['total_bytes'] ?? null;
        $offset = $a['offset'] ?? null;
        $hash = $a['sha256'] ?? '';
        $encoded = $a['content_base64'] ?? '';
        if (!is_int($total) || $total < 33 || $total > self::MAX_BYTES || !is_int($offset) || $offset !== (int) $row['received_bytes']
            || !preg_match('/^[a-f0-9]{64}$/D', $hash) || !is_string($encoded) || strlen($encoded) > 4 * (int) ceil(self::CHUNK_BYTES / 3)
            || ($row['total_bytes'] !== null && ((int) $row['total_bytes'] !== $total || $row['sha256'] !== $hash))) {
            throw new DraftError('invalid_diagnostic', '/arguments');
        }
        $raw = base64_decode($encoded, true);
        if ($raw === false || $raw === '' || strlen($raw) > self::CHUNK_BYTES || strlen($raw) !== min(self::CHUNK_BYTES, $total - $offset)
            || base64_encode($raw) !== $encoded || ($offset === 0 && !str_starts_with($raw, "\x89PNG\r\n\x1a\n"))) {
            throw new DraftError('invalid_diagnostic', '/content_base64');
        }
        return $raw;
    }

    private function assemble(string $id, int $total): string
    {
        if ($total < 33 || $total > self::MAX_BYTES) {
            throw new DraftError('invalid_diagnostic', '/job_id');
        }
        $query = $this->query('SELECT byte_offset, bytes FROM job_diagnostic_chunks WHERE job_id = ? ORDER BY byte_offset', [$id]);
        $raw = '';
        while ($chunk = $query->fetch()) {
            if ((int) $chunk['byte_offset'] !== strlen($raw) || strlen($raw) + strlen($chunk['bytes']) > $total) {
                throw new DraftError('invalid_diagnostic', '/job_id');
            }
            $raw .= $chunk['bytes'];
        }
        if (strlen($raw) !== $total) {
            throw new DraftError('invalid_diagnostic', '/job_id');
        }
        return $raw;
    }

    public static function verifyImage(string $raw, string $hash): void
    {
        $size = @getimagesizefromstring($raw);
        if (strlen($raw) > self::MAX_BYTES || !str_starts_with($raw, "\x89PNG\r\n\x1a\n")
            || !str_ends_with($raw, "\x00\x00\x00\x00IEND\xaeB`\x82") || !$size || $size[2] !== IMAGETYPE_PNG
            || $size[0] < 1 || $size[1] < 1 || $size[0] * $size[1] > 2000000 || !hash_equals($hash, hash('sha256', $raw))) {
            throw new DraftError('invalid_diagnostic_image', '/content_base64');
        }
        // Header dimensions alone also accept truncated/fabricated PNGs. Validate chunk framing and CRCs without decoding/re-encoding.
        $offset = 8;
        $length = strlen($raw);
        $hasData = false;
        while ($offset + 12 <= $length) {
            $chunkLength = unpack('N', substr($raw, $offset, 4))[1];
            $type = substr($raw, $offset + 4, 4);
            $next = $offset + 12 + $chunkLength;
            if ($next > $length || !preg_match('/^[A-Za-z]{4}$/D', $type)
                || ($offset === 8 ? $type !== 'IHDR' || $chunkLength !== 13 : $type === 'IHDR')
                || !hash_equals(hash('crc32b', substr($raw, $offset + 4, $chunkLength + 4), true), substr($raw, $next - 4, 4))) {
                break;
            }
            $hasData = $hasData || $type === 'IDAT';
            if ($type === 'IEND' && $chunkLength === 0 && $next === $length && $hasData) {
                return;
            }
            $offset = $next;
        }
        throw new DraftError('invalid_diagnostic_image', '/content_base64');
    }
}
