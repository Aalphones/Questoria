<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Database\Connection;
use PDO;
use PDOStatement;

final readonly class Jobs
{
    public const IMAGE_ROLES = ['background', 'map', 'card', 'answer_image', 'icon', 'sprite'];
    // https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md plus lokaler deutscher Server
    private const KOKORO = [
        'martin', 'af_heart', 'af_alloy', 'af_aoede', 'af_bella', 'af_jessica', 'af_kore', 'af_nicole',
        'af_nova', 'af_river', 'af_sarah', 'af_sky', 'am_adam', 'am_echo', 'am_eric', 'am_fenrir',
        'am_liam', 'am_michael', 'am_onyx', 'am_puck', 'am_santa', 'bf_alice', 'bf_emma', 'bf_isabella',
        'bf_lily', 'bm_daniel', 'bm_fable', 'bm_george', 'bm_lewis', 'jf_alpha', 'jf_gongitsune',
        'jf_nezumi', 'jf_tebukuro', 'jm_kumo', 'zf_xiaobei', 'zf_xiaoni', 'zf_xiaoxiao', 'zf_xiaoyi',
        'zm_yunjian', 'zm_yunxi', 'zm_yunxia', 'zm_yunyang', 'ef_dora', 'em_alex', 'em_santa',
        'ff_siwis', 'hf_alpha', 'hf_beta', 'hm_omega', 'hm_psi', 'if_sara', 'im_nicola', 'pf_dora',
        'pm_alex', 'pm_santa',
    ];
    private const ORPHEUS = [
        'Jakob', 'Anton', 'Julian', 'Jan', 'Alexander', 'Emil', 'Ben', 'Elias', 'Felix', 'Jonas', 'Noah',
        'Maximilian', 'Sophie', 'Marie', 'Mia', 'Maria', 'Sophia', 'Lina', 'Lea',
    ];
    private PDO $db;
    private Access $access;
    private int $user;
    private string $family;

    public function __construct(array $grant)
    {
        $this->db = Connection::pdo();
        $this->access = Access::mcp($grant);
        $this->user = $this->access->accountId;
        $this->family = $grant['family'];
    }

    private function query(string $sql, array $params): PDOStatement
    {
        $query = $this->db->prepare($sql);
        $query->execute($params);
        return $query;
    }

    public static function quota(): int
    {
        return max(0, (int) ($_ENV['QUOTA_JOBS_PER_DAY'] ?? 50));
    }

    public static function globalQuota(): int
    {
        return max(0, (int) ($_ENV['QUOTA_JOBS_GLOBAL_PER_DAY'] ?? 300));
    }

    public function usage(): array
    {
        $row = $this->query(
            'SELECT COUNT(*) AS total, COUNT(CASE WHEN user_id = ? THEN 1 END) AS personal,
             UTC_TIMESTAMP(6) AS measured_at FROM jobs WHERE created_at >= UTC_DATE()',
            [$this->user],
        )->fetch();
        return [
            'used_jobs_today' => (int) $row['personal'],
            'used_jobs_global_today' => (int) $row['total'],
            'measured_at' => $row['measured_at'],
        ];
    }

    public function run(string $tool, array $args): array
    {
        $createsJob = in_array($tool, ['request_asset_generation', 'compile_scene'], true);
        $this->access->requireScope(match (true) {
            $createsJob => 'assets:write',
            in_array($tool, ['get_job_status', 'list_jobs'], true) => 'content:read',
            default => 'jobs:work',
        });
        $this->db->beginTransaction();
        try {
            // Vor dem ersten konsistenten Lesen sperren, damit der Snapshot alle vorherigen Aufträge enthält.
            if ($createsJob && !$this->db->query('SELECT id FROM job_quota_lock WHERE id = 1 FOR UPDATE')->fetchColumn()) {
                throw new DraftError('BUDGET_EXCEEDED', '/draft_id');
            }
            // Dieselbe Kontosperre wie beim Upload serialisiert Quote, Leihe und Ablieferung.
            $this->query('SELECT id FROM users WHERE id = ? FOR UPDATE', [$this->user]);
            $this->query(
                "UPDATE jobs SET status = IF(attempts >= 3, 'failed', 'pending'),
                 error = IF(attempts >= 3, 'lease_expired', error), claimed_family = NULL,
                 lease_until = NULL, updated_at = UTC_TIMESTAMP(6)
                 WHERE user_id = ? AND status = 'claimed' AND lease_until <= UTC_TIMESTAMP(6)",
                [$this->user],
            );
            $result = $this->dispatch($tool, $args);
            $this->db->commit();
            return $result;
        } finally {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
        }
    }

    private function dispatch(string $tool, array $args): array
    {
        if (isset($args['idempotency_key'])) {
            $id = $args['idempotency_key'];
            if (trim($id) === '' || strlen($id) > 255) {
                throw new DraftError('invalid_key', '/idempotency_key');
            }
            $key = [$this->user, $this->family, $id];
            ksort($args);
            $hash = hash('sha256', json_encode([$tool, $args], JSON_THROW_ON_ERROR), true);
            $previous = $this->query(
                'SELECT request_hash, response FROM job_requests WHERE user_id = ? AND family = ? AND idempotency_key = ?',
                $key,
            )->fetch();
            if ($previous) {
                if ($previous['request_hash'] !== $hash) {
                    throw new DraftError('key_reused', '/idempotency_key');
                }
                return json_decode($previous['response'], true, flags: JSON_THROW_ON_ERROR);
            }
        }
        $result = match ($tool) {
            'request_asset_generation' => $this->request($args),
            'get_job_status' => self::describe($this->get($args['job_id'])),
            'list_jobs' => $this->page($args),
            'claim_job' => $this->claim($args),
            'complete_job', 'fail_job' => $this->finish($args),
        };
        if (isset($key)) {
            $this->query(
                'INSERT INTO job_requests (user_id, family, idempotency_key, request_hash, response, created_at)
                 VALUES (?,?,?,?,?,UTC_TIMESTAMP())',
                [...$key, $hash, json_encode($result, JSON_THROW_ON_ERROR)],
            );
            // Auch leere Abfragen sind wiederholbar, aber nur kurz aufzubewahren.
            if ($tool === 'claim_job' && $result['job_id'] === null) {
                $this->query(
                    'DELETE FROM job_requests WHERE user_id = ? AND created_at < UTC_TIMESTAMP() - INTERVAL 1 DAY
                     AND response = ? LIMIT 50',
                    [$this->user, json_encode($result, JSON_THROW_ON_ERROR)],
                );
            }
        }
        return $result;
    }

    private function request(array $args): array
    {
        $draft = $args['draft_id'];
        $world = $this->access->assetDraft($draft, true);
        $revision = $this->query('SELECT revision FROM drafts WHERE draft_id = ?', [$draft])->fetchColumn();
        $input = ['role' => $args['role'], 'prompt' => $args['prompt'], 'references' => $args['references'] ?? []];
        if (trim($args['prompt']) === '' || str_contains($args['prompt'], "\0")) {
            throw new DraftError('invalid_prompt', '/prompt');
        }
        foreach ($input['references'] as $asset) {
            if (!$this->asset($world, $asset)) {
                throw new DraftError('not_found', '/references');
            }
        }
        if ($args['type'] === 'image') {
            if (!in_array($args['role'], self::IMAGE_ROLES, true)) {
                throw new DraftError('invalid_role', '/role');
            }
            $definition = $this->query(
                "SELECT definition FROM draft_objects WHERE draft_id = ? AND kind = 'world'",
                [$draft],
            )->fetchColumn();
            $style = json_decode($definition ?: '{}', true, flags: JSON_THROW_ON_ERROR)['art_style'] ?? '';
            if (!is_string($style) || !preg_match('/\S/u', $style)) {
                throw new DraftError('STYLE_REQUIRED', '/art_style');
            }
            $input['style_sentence'] = $style;
        } else {
            if ($args['role'] !== 'voice') {
                throw new DraftError('invalid_role', '/role');
            }
            $voice = $args['voice'] ?? '';
            if (in_array($voice, self::ORPHEUS, true)) {
                $input['engine'] = 'orpheus';
            } elseif (in_array($voice, self::KOKORO, true)) {
                $input['engine'] = 'kokoro';
            } else {
                throw new DraftError('invalid_voice', '/voice');
            }
            $input['voice'] = $voice;
        }
        return $this->enqueue($world, $draft, (int) $revision, $args['type'], $input);
    }

    private function enqueue(string $world, string $draft, int $revision, string $type, array $input): array
    {
        $usage = $this->usage();
        if ($usage['used_jobs_today'] >= self::quota() || $usage['used_jobs_global_today'] >= self::globalQuota()) {
            throw new DraftError('BUDGET_EXCEEDED', '/draft_id');
        }
        $id = bin2hex(random_bytes(16));
        $now = $usage['measured_at'];
        $this->query(
            'INSERT INTO jobs (job_id,user_id,world_id,draft_id,draft_revision,type,input,created_at,updated_at)
             VALUES (?,?,?,?,?,?,?,?,?)',
            [$id, $this->user, $world, $draft, $revision, $type, json_encode($input, JSON_THROW_ON_ERROR), $now, $now],
        );
        return ['job_id' => $id, 'status' => 'pending'];
    }

    private function get(string $id): array
    {
        return $this->query('SELECT * FROM jobs WHERE user_id = ? AND job_id = ? FOR UPDATE', [$this->user, $id])
            ->fetch() ?: throw new DraftError('not_found', '/job_id');
    }

    private static function describe(array $row): array
    {
        unset($row['user_id'], $row['claimed_family']);
        $row['asset_ids'] = json_decode($row['result'] ?? '[]', true, flags: JSON_THROW_ON_ERROR);
        unset($row['result']);
        $row['input'] = json_decode($row['input'], true, flags: JSON_THROW_ON_ERROR);
        return $row;
    }

    private function page(array $args): array
    {
        $sql = 'SELECT * FROM jobs WHERE user_id = ?';
        $params = [$this->user];
        foreach (['world_id', 'status'] as $filter) {
            if (isset($args[$filter])) {
                $sql .= " AND $filter = ?";
                $params[] = $args[$filter];
            }
        }
        $binding = json_encode(['jobs', $this->user, $args['world_id'] ?? null, $args['status'] ?? null], JSON_THROW_ON_ERROR);
        $cursor = static fn (string $id) => $id . hash('sha256', $binding . $id);
        if (isset($args['cursor'])) {
            $id = substr($args['cursor'], 0, 32);
            if (!hash_equals($cursor($id), $args['cursor'])) {
                throw new DraftError('invalid_cursor', '/cursor');
            }
            $last = $this->get($id);
            $sql .= ' AND (created_at, job_id) < (?, ?)';
            array_push($params, $last['created_at'], $id);
        }
        $rows = $this->query($sql . ' ORDER BY created_at DESC, job_id DESC LIMIT 51', $params)->fetchAll();
        return [
            'items' => array_map(self::describe(...), array_slice($rows, 0, 50)),
            'next_cursor' => count($rows) > 50 ? $cursor($rows[49]['job_id']) : null,
        ];
    }

    private function claim(array $args): array
    {
        $types = array_unique($args['types']);
        $slots = implode(',', array_fill(0, count($types), '?'));
        $filter = ($args['without_references'] ?? false) ? " AND JSON_LENGTH(input, '$.references') = 0" : '';
        $id = $this->query(
            "SELECT j.job_id FROM jobs j JOIN drafts d ON d.draft_id = j.draft_id JOIN worlds w ON w.world_id = j.world_id
             WHERE j.user_id = ? AND j.status = 'pending' AND j.type IN ($slots) AND d.status = 'open'
             AND w.blocked = 0 AND w.status IN ('reserved','active') $filter
             ORDER BY j.created_at, j.job_id LIMIT 1 FOR UPDATE",
            [$this->user, ...$types],
        )->fetchColumn();
        if (!$id) {
            return ['job_id' => null];
        }
        $this->query(
            "UPDATE jobs SET status = 'claimed', attempts = attempts + 1, claimed_family = ?,
             lease_until = UTC_TIMESTAMP(6) + INTERVAL 15 MINUTE, updated_at = UTC_TIMESTAMP(6) WHERE job_id = ?",
            [$this->family, $id],
        );
        return self::describe($this->get($id));
    }

    private function asset(string $world, string $asset, ?string $after = null): array|false
    {
        return $this->query(
            "SELECT metadata, roles FROM world_assets WHERE world_id = ? AND owner_id = ? AND asset_id = ?
             AND status = 'ready' AND created_at > ? FOR UPDATE",
            [$world, $this->user, $asset, $after ?? '1000-01-01'],
        )->fetch();
    }

    private function finish(array $args): array
    {
        $job = $this->get($args['job_id']);
        if ($job['status'] !== 'claimed' || $job['claimed_family'] !== $this->family) {
            throw new DraftError('not_found', '/job_id');
        }
        $result = null;
        $error = null;
        if (isset($args['asset_ids'])) {
            $input = json_decode($job['input'], true, flags: JSON_THROW_ON_ERROR);
            $role = ['answer_image' => 'answer', 'icon' => 'achievement'][$input['role']] ?? $input['role'];
            foreach ($args['asset_ids'] as $id) {
                $row = $this->asset($job['world_id'], $id, $job['updated_at']);
                $meta = json_decode($row['metadata'] ?? '{}', true, flags: JSON_THROW_ON_ERROR);
                if (($meta['draft_id'] ?? null) !== $job['draft_id'] || ($meta['prompt_ref'] ?? null) !== $job['job_id']
                    || !in_array($role, json_decode($row['roles'], true, flags: JSON_THROW_ON_ERROR), true)) {
                    throw new DraftError('not_found', '/asset_ids');
                }
            }
            $status = 'ready';
            $result = json_encode($args['asset_ids'], JSON_THROW_ON_ERROR);
        } else {
            $error = trim($args['reason']);
            if ($error === '' || mb_strlen($error) > 500) {
                throw new DraftError('invalid_reason', '/reason');
            }
            $status = $args['retryable'] && $job['attempts'] < 3 ? 'pending' : 'failed';
        }
        $updated = $this->query(
            'UPDATE jobs SET status = ?, result = ?, error = ?, lease_until = NULL, claimed_family = NULL,
             updated_at = UTC_TIMESTAMP(6) WHERE job_id = ? AND lease_until > UTC_TIMESTAMP(6)',
            [$status, $result, $error, $job['job_id']],
        );
        if (!$updated->rowCount()) {
            throw new DraftError('lease_expired', '/job_id');
        }
        return self::describe($this->get($job['job_id']));
    }
}
