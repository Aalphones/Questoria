<?php

declare(strict_types=1);

namespace App\Development;

use App\Auth\Scopes;
use App\Authoring\DraftError;
use App\Database\Connection;
use PDO;
use Throwable;

/**
 * Betriebsdiagnose aus realen MCP-Aufrufen und gemeldeten Worker-Ereignissen.
 * Pro Konto und OAuth-Verbindung; keine Tokens, Prompts, Rohlogs, Pfade oder URLs.
 * Die Telemetrie verändert weder Status noch Leihe eines Jobs.
 */
final readonly class WorkerTelemetry
{
    public const TYPES = ['image', 'speech', 'scene_compile', 'music', 'sfx', 'plan', 'implement', 'content', 'asset'];
    public const STAGES = ['heartbeat', 'idle', 'paused', 'render', 'postprocess', 'upload', 'error', 'busy'];
    public const CODES = ['out_of_memory', 'render_profile', 'sprite_preflight', 'audio_profile', 'audio_workflow_unavailable', 'audio_duration', 'audio_format', 'audio_timeout', 'audio_submit_uncertain', 'render_uncertain', 'audio_silent_segment', 'audio_loop_seam', 'speech_unavailable', 'speech_mismatch', 'phoneme_candidate_qa', 'phoneme_runtime', 'backend_unreachable', 'backend_busy',
        'generation_failed', 'delivery_failed', 'access_denied', 'rate_limited', 'lease_expired', 'unknown'];
    public const MODELS = ['Krea2', 'Flux2', 'Kokoro', 'Qwen3-TTS', 'Piper', 'scene', 'ACE-Step1.5', 'StableAudio3'];
    public const PLATFORMS = ['win32', 'linux', 'darwin', 'other'];
    private const RETENTION = 7;
    private const LOG_LIMIT = 200;

    public function __construct(private PDO $db, private int $accountId)
    {
        if (!Scopes::isOperator($accountId)) {
            throw new DraftError('forbidden', '/worker');
        }
    }

    /** Die Registry beobachtet ausschließlich erfolgreiche Job-Operationen. Fehler hier bremsen niemals die Queue. */
    public static function observe(array $grant, string $tool, array $args, array $result): void
    {
        if (!in_array($tool, ['claim_job', 'heartbeat_job', 'complete_job', 'fail_job'], true)
            || !($result['ok'] ?? false) || !Scopes::isOperator((int) $grant['user_id'])) {
            return;
        }
        try {
            $service = new self(Connection::pdo(), (int) $grant['user_id']);
            $service->recordCall($grant, $tool, $args, $result);
        } catch (Throwable) {
            // Der Job selbst ist bereits verarbeitet; insbesondere bei einem alten Schema nicht erneut ausführen.
            error_log('MCP Worker-Telemetrie nicht verfügbar');
        }
    }

    private function recordCall(array $grant, string $tool, array $args, array $result): void
    {
        $family = $grant['family'];
        $id = self::jobId($result['job_id'] ?? null);
        if ($id !== null && !$this->query('SELECT 1 FROM jobs WHERE user_id = ? AND job_id = ?', [$this->accountId, $id])->fetchColumn()) {
            return;
        }
        $type = in_array($result['type'] ?? null, self::TYPES, true) ? $result['type'] : null;
        $types = array_values(array_intersect(self::TYPES, $args['types'] ?? []));
        $filter = (bool) ($args['without_references'] ?? false)
            && array_intersect(['image', 'speech', 'scene_compile', 'music', 'sfx'], $types) !== [];
        $this->update($family, function (array $state) use ($tool, $id, $type, $types, $filter, $result): array {
            $now = self::now();
            $jobs = $state['jobs'] ?? [];
            $event = ['stage' => $tool, 'job_id' => $id, 'type' => $type];
            if ($tool === 'claim_job') {
                $state['last_poll'] = $now;
                foreach ($types as $requested) {
                    $state['filters'][$requested] = $filter;
                    $state['filter_at'][$requested] = $now;
                }
                $event += ['types' => $types, 'without_references' => $filter];
                if ($id === null) {
                    $event['stage'] = 'poll_empty';
                    $event['level'] = 'info';
                    if (!$jobs) {
                        $state['status'] = 'idle';
                        $state['stage'] = 'poll_empty';
                    }
                } else {
                    $state['last_claim'] = $now;
                    $state['status'] = 'busy';
                    $state['stage'] = 'claim_job';
                    $jobs[$id] ??= $now;
                    $state['job_types'][$id] = $type;
                    $event['level'] = 'info';
                }
            } elseif ($tool === 'heartbeat_job') {
                if ($id !== null) {
                    $jobs[$id] ??= $now;
                    $state['job_types'][$id] = $type;
                }
                $state['last_heartbeat'] = $now;
                $state['status'] = 'busy';
                $event['level'] = 'info';
            } else {
                if ($id !== null) {
                    unset($jobs[$id], $state['job_types'][$id]);
                }
                if ($id !== null && isset(($state['jobs'] ?? [])[$id])) {
                    $event['duration_ms'] = max(0, (time() - strtotime($state['jobs'][$id])) * 1000);
                }
                $state['last_finish'] = $now;
                $state['status'] = $tool === 'fail_job' ? 'error' : ($jobs ? 'busy' : 'idle');
                $state['stage'] = $tool;
                $event['level'] = $tool === 'fail_job' ? 'error' : 'info';
                $event['result'] = $tool === 'complete_job' ? (($result['status'] ?? '') === 'review' ? 'review' : 'ready')
                    : (($result['status'] ?? '') === 'pending' ? 'retry' : 'failed');
                $state['last_result'] = $event['result'];
                if ($tool === 'fail_job') {
                    // Rohfehler können lokale Pfade und fremde Prompts enthalten. Nur feste Kategorien übernehmen.
                    $event['code'] = self::classify($result['error'] ?? null);
                    $state['last_error'] = $event['code'];
                    $state['last_result'] = $event['result'];
                }
            }
            $state['jobs'] = array_slice($jobs, -30, null, true);
            $state['job_types'] = array_intersect_key($state['job_types'] ?? [], $state['jobs']);
            return [$state, $event];
        });
    }

    /** Strukturierte Meldung des Desktop-Werkers. Kein Freitext, keine fremden Jobs und keine Steuerbefehle. */
    public function report(array $grant, array $args): array
    {
        if (!in_array('jobs:work', $grant['scopes'], true)) {
            throw new DraftError('forbidden', '/worker');
        }
        $version = $args['version'] ?? null;
        if ($version !== null && !preg_match('/^\d{1,4}\.\d{1,4}\.\d{1,4}$/D', $version)) {
            throw new DraftError('INVALID_ARGUMENT', '/version');
        }
        $id = self::jobId($args['job_id'] ?? null);
        if (isset($args['job_id']) && $id === null) {
            throw new DraftError('INVALID_ARGUMENT', '/job_id');
        }
        if (isset($args['width'], $args['height']) && $args['width'] * $args['height'] > 2000000) {
            throw new DraftError('INVALID_ARGUMENT', '/width');
        }
        $this->update($grant['family'], function (array $state) use ($args, $version, $id): array {
            // Betreiber-Worker bedienen auch fremde Welten. Eine ID wird nur aus einer eigenen beobachteten Übernahme übernommen.
            $id = $id !== null && isset($state['jobs'][$id]) ? $id : null;
            $state['declared'] = true;
            $state['last_heartbeat'] = self::now();
            $stage = $args['stage'];
            if ($stage !== 'heartbeat') {
                $state['stage'] = $stage;
            }
            $state['status'] = match ($stage) {
                'heartbeat' => $state['status'] ?? 'idle',
                'render', 'postprocess', 'upload' => 'rendering',
                default => $stage,
            };
            foreach (['platform', 'max_pixels', 'batch', 'reference_images', 'image_sizes', 'region_edit_supported', 'sprite_sheet_supported', 'phoneme_supported', 'alpha', 'backend', 'audio_music', 'audio_sfx', 'speech_voices'] as $name) {
                if (isset($args[$name])) {
                    $state[$name] = $args[$name];
                }
            }
            if ($version !== null) {
                $state['version'] = $version;
            }
            if (isset($args['models'])) {
                $state['models'] = array_values(array_intersect(self::MODELS, $args['models']));
            }
            if (isset($args['types'])) {
                $state['declared_types'] = array_values(array_intersect(self::TYPES, $args['types'], ['image', 'speech', 'scene_compile', 'music', 'sfx']));
            }
            if (isset($args['model'])) {
                $state['last_model'] = $args['model'];
            }
            if ($stage === 'idle' || $stage === 'paused') {
                unset($state['progress']);
            } elseif ($stage === 'render' && !isset($args['width'], $args['height'])) {
                unset($state['render'], $state['progress']);
            } elseif (isset($args['width'], $args['height'], $args['model'])) {
                $state['render'] = ['width' => $args['width'], 'height' => $args['height'], 'model' => $args['model']];
            }
            if (isset($args['progress'])) {
                $state['progress'] = $args['progress'];
            }
            if (isset($args['code']) && $stage === 'error') {
                $state['last_error'] = $args['code'];
            }
            $event = ['stage' => $stage, 'level' => $stage === 'error' ? 'error' : 'info', 'job_id' => $id, 'type' => $id === null ? null : ($state['job_types'][$id] ?? null)];
            foreach (['model', 'width', 'height', 'code', 'duration_ms', 'progress'] as $field) {
                if (isset($args[$field])) {
                    $event[$field] = $args[$field];
                }
            }
            return [$state, $event];
        });
        return ['worker_id' => self::workerId($grant['family'])];
    }

    private function update(string $family, callable $change): void
    {
        $this->db->beginTransaction();
        try {
            $this->db->prepare("INSERT IGNORE INTO worker_status (user_id, family, snapshot, last_seen) VALUES (?, ?, '{}', UTC_TIMESTAMP(6))")
                ->execute([$this->accountId, $family]);
            $previous = $this->query('SELECT snapshot FROM worker_status WHERE user_id = ? AND family = ? FOR UPDATE', [$this->accountId, $family])
                ->fetchColumn();
            [$state, $event] = $change(json_decode($previous, true, flags: JSON_THROW_ON_ERROR));
            $detail = json_encode($event, JSON_THROW_ON_ERROR);
            $last = $this->query('SELECT detail FROM worker_events WHERE user_id = ? AND family = ? ORDER BY event_id DESC LIMIT 1', [$this->accountId, $family])->fetchColumn();
            // Heartbeats nur im Zeitstempel; leere Routinepolls ohne Historienflut, gleiche Meldungen zusammenfassen.
            if ($event['stage'] !== 'heartbeat') {
                // Wechselnde Typen führen sonst auch im Leerlauf zu drei Ereignissen pro Umlauf.
                $routine = in_array($event['stage'], ['idle', 'paused', 'poll_empty', 'busy'], true) || $detail === $last;
                $recent = $routine ? $this->query(
                    'SELECT 1 FROM worker_events WHERE user_id = ? AND family = ? AND detail = ? AND created_at >= UTC_TIMESTAMP(6) - INTERVAL 5 MINUTE LIMIT 1',
                    [$this->accountId, $family, $detail],
                )->fetchColumn() : false;
                if (!$recent) {
                    $this->query(
                        'INSERT INTO worker_events (user_id, family, detail, created_at) VALUES (?, ?, ?, UTC_TIMESTAMP(6))',
                        [$this->accountId, $family, $detail]
                    );
                }
            }
            $this->query(
                'UPDATE worker_status SET snapshot = ?, last_seen = UTC_TIMESTAMP(6) WHERE user_id = ? AND family = ?',
                [json_encode($state, JSON_THROW_ON_ERROR), $this->accountId, $family]
            );
            // Ringpuffer und zeitliche Grenze gelten auch bei viel aktiven Clients.
            $this->query('DELETE FROM worker_events WHERE user_id = ? AND created_at < UTC_TIMESTAMP(6) - INTERVAL ' . self::RETENTION . ' DAY', [$this->accountId]);
            $oldest = $this->query(
                'SELECT event_id FROM worker_events WHERE user_id = ? AND family = ? ORDER BY event_id DESC LIMIT 1 OFFSET ' . (self::LOG_LIMIT - 1),
                [$this->accountId, $family]
            )->fetchColumn();
            if ($oldest !== false) {
                $this->query('DELETE FROM worker_events WHERE user_id = ? AND family = ? AND event_id < ?', [$this->accountId, $family, $oldest]);
            }
            $this->db->commit();
        } finally {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
        }
    }

    /** @return array{items: array, queue: array, events: array, measured_at: string} */
    public function overview(int $limit = 100): array
    {
        $queue = [];
        $rows = $this->query(
            "SELECT type, status, IF(COALESCE(JSON_LENGTH(input, '$.references'), 0) > 0, 1, 0) AS has_refs,
                   COUNT(*) AS quantity FROM jobs WHERE user_id = ? GROUP BY type, status, has_refs",
            [$this->accountId],
        )->fetchAll();
        foreach ($rows as $row) {
            $queue[] = ['type' => $row['type'], 'status' => $row['status'], 'references' => (bool) $row['has_refs'], 'count' => (int) $row['quantity']];
        }
        // Nur Aufträge, die abgesehen vom Referenzfilter nach den Claim-Bedingungen zugeteilt werden könnten.
        $eligibleReferences = array_column($this->query(
            "SELECT j.type, COUNT(*) AS quantity FROM jobs j
             LEFT JOIN drafts d ON d.draft_id = j.draft_id JOIN worlds w ON w.world_id = j.world_id
             WHERE j.user_id = ? AND j.status = 'pending' AND j.type IN ('image','speech','scene_compile','music','sfx')
             AND (d.status = 'open' OR j.draft_id IS NULL AND w.status = 'active' AND w.active_release_id IS NOT NULL)
             AND w.blocked = 0 AND w.status IN ('reserved','active')
             AND JSON_LENGTH(j.input, '$.references') > 0 GROUP BY j.type",
            [$this->accountId],
        )->fetchAll(), 'quantity', 'type');
        $connections = (new \App\OAuth\Connections($this->db))->list($this->accountId);
        $snapshots = $this->query(
            'SELECT family, snapshot, last_seen FROM worker_status WHERE user_id = ? AND last_seen >= UTC_TIMESTAMP(6) - INTERVAL ' . self::RETENTION . ' DAY',
            [$this->accountId],
        )->fetchAll();
        $byFamily = array_column($snapshots, null, 'family');
        foreach ($connections as $connection) {
            if (!array_intersect(['jobs:work', 'development:work'], $connection['scopes']) || isset($byFamily[$connection['family']])) {
                continue;
            }
            $byFamily[$connection['family']] = ['family' => $connection['family'], 'snapshot' => '{}', 'last_seen' => null];
        }
        $active = array_column($connections, null, 'family');
        $items = [];
        foreach ($byFamily as $family => $row) {
            $state = json_decode($row['snapshot'], true, flags: JSON_THROW_ON_ERROR);
            $scopes = $active[$family]['scopes'] ?? [];
            $fresh = $row['last_seen'] !== null && strtotime($row['last_seen'] . ' UTC') >= time() - 90;
            $status = $fresh ? ($state['status'] ?? 'unknown') : (isset($state['declared']) ? 'offline' : 'unknown');
            if (!$scopes) {
                $status = 'offline';
            }
            $filters = [];
            foreach (($state['filters'] ?? []) as $type => $filter) {
                $needed = in_array($type, ['image', 'speech', 'scene_compile', 'music', 'sfx'], true) ? 'jobs:work' : 'development:work';
                if (in_array($needed, $scopes, true)) {
                    $filters[] = ['type' => $type, 'without_references' => $filter, 'observed_at' => $state['filter_at'][$type] ?? null,
                        'excluded' => $filter ? (int) ($eligibleReferences[$type] ?? 0) : 0];
                }
            }
            $jobs = $this->currentJobs($family, $state['jobs'] ?? []);
            if ($fresh && in_array($status, ['busy', 'rendering'], true) && !$jobs && !isset($state['declared'])) {
                $status = 'unknown';
            }
            $items[] = [
                'worker_id' => self::workerId($family),
                // Name nur aus einer geschlossenen Menge, niemals OAuth-Clientnamen oder Redirects ausgeben.
                'client' => ($active[$family]['client_name'] ?? '') === 'Questoria Desktop-Worker' || isset($state['platform'])
                    ? 'Desktop-Worker' : 'MCP-Client',
                'status' => $status,
                'stage' => $state['stage'] ?? null,
                'last_seen' => self::iso($row['last_seen']),
                'oauth_last_used' => $active[$family]['last_used_at'] ?? null,
                'last_poll' => $state['last_poll'] ?? null,
                'last_heartbeat' => $state['last_heartbeat'] ?? null,
                'last_claim' => $state['last_claim'] ?? null,
                'last_finish' => $state['last_finish'] ?? null,
                'last_error' => $state['last_error'] ?? null,
                'last_result' => $state['last_result'] ?? null,
                'version' => $state['version'] ?? null,
                'platform' => $state['platform'] ?? null,
                'backend' => $state['backend'] ?? null,
                'models' => $state['models'] ?? [],
                'last_model' => $state['last_model'] ?? null,
                'reference_images' => $state['reference_images'] ?? null,
                'image_sizes' => $state['image_sizes'] ?? null,
                'region_edit_supported' => $state['region_edit_supported'] ?? null,
                'sprite_sheet_supported' => $state['sprite_sheet_supported'] ?? null,
                'phoneme_supported' => $state['phoneme_supported'] ?? null,
                'alpha' => $state['alpha'] ?? null,
                'speech_voices' => $state['speech_voices'] ?? null,
                'audio_music' => $state['audio_music'] ?? null,
                'audio_sfx' => $state['audio_sfx'] ?? null,
                'max_pixels' => $state['max_pixels'] ?? null,
                'batch' => $state['batch'] ?? null,
                'render' => $state['render'] ?? null,
                'progress' => $state['progress'] ?? null,
                'types' => array_values(array_filter($state['declared_types'] ?? [], static fn (string $type): bool =>
                    in_array(in_array($type, ['image', 'speech', 'scene_compile', 'music', 'sfx'], true) ? 'jobs:work' : 'development:work', $scopes, true))),
                'filters' => $filters,
                'jobs' => $jobs,
            ];
        }
        $events = $this->query(
            'SELECT event_id, family, detail, created_at FROM worker_events WHERE user_id = ? AND created_at >= UTC_TIMESTAMP(6) - INTERVAL '
            . self::RETENTION . ' DAY ORDER BY event_id DESC LIMIT ' . max(1, min(500, $limit)),
            [$this->accountId],
        )->fetchAll();
        return ['items' => $items, 'queue' => $queue, 'events' => array_map(static fn (array $row): array => [
            'id' => (string) $row['event_id'], 'worker_id' => self::workerId($row['family']), 'at' => self::iso($row['created_at']),
        ] + json_decode($row['detail'], true, flags: JSON_THROW_ON_ERROR), $events), 'measured_at' => self::now()];
    }

    private function currentJobs(string $family, array $claims): array
    {
        $jobs = [];
        foreach ($claims as $id => $started) {
            // Fremde Konten sind im Diagnosekanal nicht sichtbar; auch alte/leergelaufene Übernahmen nicht als aktiv ausgeben.
            $row = $this->query(
                "SELECT job_id, type, world_id, lease_until, attempts, JSON_UNQUOTE(JSON_EXTRACT(input, '$.title')) AS title
                 FROM jobs WHERE user_id = ? AND job_id = ? AND status = 'claimed' AND lease_until > UTC_TIMESTAMP(6)
                 AND (claimed_family = ? OR claimed_by = ?)",
                [$this->accountId, $id, $family, $this->accountId],
            )->fetch();
            if ($row) {
                $jobs[] = ['job_id' => $id, 'type' => $row['type'], 'world_id' => $row['world_id'],
                    'title' => in_array($row['type'], ['image', 'speech', 'scene_compile', 'music', 'sfx'], true) ? null : $row['title'],
                    'lease_until' => self::iso($row['lease_until']), 'started_at' => $started, 'attempts' => (int) $row['attempts']];
            }
        }
        return $jobs;
    }

    private function query(string $sql, array $params): \PDOStatement
    {
        $query = $this->db->prepare($sql);
        $query->execute($params);
        return $query;
    }

    private static function now(): string
    {
        return gmdate('Y-m-d\TH:i:s\Z');
    }

    private static function iso(?string $date): ?string
    {
        return $date === null ? null : str_replace(' ', 'T', $date) . 'Z';
    }

    private static function workerId(string $family): string
    {
        return substr(hash('sha256', $family), 0, 16);
    }

    private static function jobId(mixed $id): ?string
    {
        return is_string($id) && preg_match('/^[a-f0-9]{32}$/D', $id) ? $id : null;
    }

    private static function classify(?string $error): string
    {
        foreach (self::CODES as $code) {
            if (str_contains(strtolower($error ?? ''), $code)) {
                return $code;
            }
        }
        return 'unknown';
    }
}
