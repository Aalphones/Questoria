<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Scopes;
use App\Database\Connection;
use App\Development\Proposals;
use App\Scene\Generators;
use DomainException;
use PDO;
use PDOStatement;

final readonly class Jobs
{
    public const IMAGE_ROLES = ['background', 'map', 'card', 'answer_image', 'icon', 'sprite', 'prop'];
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
    private const IS_MEDIA = "type IN ('image','speech','scene_compile','music','sfx')";
    private PDO $db;
    private Access $access;
    private int $user;
    private string $family;
    private bool $canReview;
    private bool $operator;
    private bool $humanReview;

    public function __construct(array $grant, ?Access $access = null, bool $humanReview = false)
    {
        $this->db = Connection::pdo();
        $this->access = $access ?? Access::mcp($grant);
        $this->user = $this->access->accountId;
        $this->family = $grant['family'];
        $this->operator = Scopes::isOperator($this->access->actorId);
        $this->humanReview = $humanReview;
        $this->canReview = in_array('development:approve', $grant['scopes'], true) && $this->operator;
    }

    public static function forOperator(int $account): self
    {
        if (!Scopes::isOperator($account)) {
            throw new DraftError('forbidden', '/job_id');
        }
        return new self(['user_id' => $account, 'scopes' => ['content:read', 'development:approve'], 'family' => ''], humanReview: true);
    }

    private function query(string $sql, array $params): PDOStatement
    {
        $query = $this->db->prepare($sql);
        $query->execute($params);
        return $query;
    }

    public function usage(): array
    {
        $row = $this->query(
            'SELECT COUNT(*) AS total, COUNT(CASE WHEN user_id = ? THEN 1 END) AS personal,
             UTC_TIMESTAMP(6) AS measured_at FROM jobs WHERE created_at >= UTC_DATE() AND ' . self::IS_MEDIA,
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
            $tool === 'review_job' => 'development:approve',
            in_array($tool, ['get_job_status', 'list_jobs', 'get_scene_build'], true) => 'content:read',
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
            if ($tool !== 'review_job') {
                $this->expireLeases($this->operator && in_array($tool, ['claim_job', 'complete_job', 'fail_job'], true));
            }
            $result = $this->dispatch($tool, $args);
            $this->db->commit();
            if (in_array($tool, ['complete_job', 'fail_job'], true) && in_array($result['status'], ['ready', 'failed'], true)) {
                try {
                    (new TaskSets())->settle($result['world_id'], job: $result['job_id']);
                } catch (\Throwable $error) {
                    error_log('Aufgabensätze werden beim Lesen erneut geprüft: ' . $error::class);
                }
            }
            return $result;
        } finally {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
        }
    }

    private function expireLeases(bool $allMediaOwners): void
    {
        // Übernommene Entwicklungsaufträge tragen claimed_by, ihre Leihen beendet Development\Board.
        $expired = $this->query(
            "UPDATE jobs SET status = IF(attempts >= 3, 'failed', 'pending'),
             error = 'lease_expired', claimed_family = NULL,
             lease_until = NULL, updated_at = UTC_TIMESTAMP(6)
             WHERE (user_id = ? OR ? = 1 AND type IN ('image','speech','music','sfx'))
             AND status = 'claimed' AND claimed_by IS NULL AND lease_until <= UTC_TIMESTAMP(6)",
            [$this->user, (int) $allMediaOwners],
        );
        if ($expired->rowCount()) {
            $this->query(
                "UPDATE jobs j JOIN scene_builds b ON b.job_id = j.job_id SET b.status = 'failed'
                 WHERE j.user_id = ? AND j.status = 'failed' AND b.status = 'pending'",
                [$this->user],
            );
        }
    }

    private function dispatch(string $tool, array $args): array
    {
        return (new JobRequests($this->db, $this->user, $this->family))->once($tool, $args, fn (): array => match ($tool) {
            'request_asset_generation' => $this->request($args),
            'compile_scene' => $this->compile($args),
            'get_scene_build' => $this->build($args['build_id']),
            'get_job_status' => $this->describe($this->get($args['job_id'])),
            'list_jobs' => $this->page($args),
            'claim_job' => $this->claim($args),
            'review_job' => $this->review($args),
            'complete_job', 'fail_job' => $this->finish($tool, $args),
        });
    }

    /** Medien zählen nur bei angenommenen Vorschlägen mit, bei eigenen oder als Betreiber bei allen. */
    private function proposal(array $args): ?string
    {
        return isset($args['proposal_id']) ? (new Proposals($this->access->actorId))->accepted($args['proposal_id'])['document_id'] : null;
    }

    private function compile(array $args): array
    {
        $draft = $args['draft_id'];
        $world = $this->access->assetDraft($draft, true);
        $proposal = $this->proposal($args);
        $row = $this->query(
            "SELECT d.revision, d.contribution_id, o.definition FROM drafts d JOIN draft_objects o ON o.draft_id = d.draft_id
             WHERE d.draft_id = ? AND o.kind = 'generator_preset' AND o.object_id = ? FOR UPDATE",
            [$draft, $args['scene_id']],
        )->fetch() ?: throw new DraftError('not_found', '/scene_id');
        $revision = (int) $row['revision'];
        if ($args['revision'] !== $revision) {
            throw new DraftError('revision_conflict', '/revision', $revision);
        }
        $preset = json_decode($row['definition'], true, flags: JSON_THROW_ON_ERROR);
        DefinitionSchema::check('generator_preset', $preset, '/scene_id');
        $params = $preset['params'];
        if (Generators::estimate($params) > Generators::LIMIT) {
            throw new DraftError('BUDGET_EXCEEDED', '/scene_id/params');
        }
        ksort($params);
        ksort($params['materials']);
        $hashes = [];
        foreach ($params['materials'] as $slot => $id) {
            $asset = $this->asset($world, $id);
            if (!$asset || $asset['contribution_id'] !== $row['contribution_id']
                || !in_array($asset['mime'], ['image/png', 'image/jpeg', 'image/webp'], true)
                || !in_array('texture', json_decode($asset['roles'], true, flags: JSON_THROW_ON_ERROR), true)) {
                throw new DraftError('invalid_asset', "/scene_id/params/materials/$slot");
            }
            $hashes[$slot] = $asset['sha256'];
        }
        $hash = hash('sha256', json_encode([Generators::ID, Generators::VERSION, $params, $hashes], JSON_THROW_ON_ERROR));
        $existing = $this->query(
            'SELECT build_id, job_id, status FROM scene_builds WHERE world_id = ? AND input_hash = ? AND user_id = ? FOR UPDATE',
            [$world, $hash, $this->user],
        )->fetch();
        if ($existing && $existing['status'] !== 'failed') {
            // Ein vorhandener Build erscheint beim Vorschlag, solange er keinem anderen gehört.
            $this->query(
                'UPDATE jobs SET proposal_id = COALESCE(proposal_id, ?) WHERE job_id = ?',
                [$proposal, $existing['job_id']],
            );
            return $this->build($existing['build_id']) + ['cache_hit' => $existing['status'] === 'ready'];
        }
        $build = $existing['build_id'] ?? bin2hex(random_bytes(16));
        $job = $this->enqueue($world, $draft, $revision, 'scene_compile', [
            'role' => 'model', 'generator_id' => Generators::ID, 'generator_version' => Generators::VERSION,
            'build_id' => $build, 'input_hash' => $hash, 'params' => $params, 'material_hashes' => $hashes,
        ], $proposal);
        if ($existing) {
            $this->query(
                "UPDATE scene_builds SET status = 'pending', job_id = ?, draft_id = ?, draft_revision = ?,
                 preset_id = ?, created_at = UTC_TIMESTAMP(6) WHERE build_id = ?",
                [$job['job_id'], $draft, $revision, $args['scene_id'], $build],
            );
        } else {
            $this->query(
                'INSERT INTO scene_builds (build_id, job_id, user_id, world_id, draft_id, draft_revision,
                 preset_id, generator_id, generator_version, input_hash, created_at)
                 VALUES (?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6))',
                [$build, $job['job_id'], $this->user, $world, $draft, $revision, $args['scene_id'],
                    Generators::ID, Generators::VERSION, $hash],
            );
        }
        return $this->build($build) + ['cache_hit' => false];
    }

    private function build(string $id): array
    {
        $row = $this->query(
            "SELECT b.*, d.revision, LOWER(HEX(a.sha256)) AS output_hash FROM scene_builds b
             JOIN drafts d ON d.draft_id = b.draft_id JOIN worlds w ON w.world_id = b.world_id
             LEFT JOIN world_assets a ON a.world_id = b.world_id AND a.asset_id = b.output_asset_id AND a.status = 'ready'
             WHERE b.build_id = ? AND b.user_id = ? AND w.blocked = 0 AND w.status IN ('reserved','active')",
            [$id, $this->user],
        )->fetch() ?: throw new DraftError('not_found', '/build_id');
        if ($row['status'] === 'ready' && !$row['output_hash']) {
            throw new DraftError('not_found', '/build_id');
        }
        $row['stale'] = $row['revision'] !== $row['draft_revision'];
        unset($row['user_id'], $row['revision']);
        if ($row['manifest'] !== null) {
            $row['manifest'] = json_decode($row['manifest'], true, flags: JSON_THROW_ON_ERROR);
        } else {
            unset($row['manifest']);
        }
        return $row;
    }

    private function request(array $args): array
    {
        $target = $this->access->assetTarget($args, $this->family, true);
        $draft = $target['draft'];
        $world = $target['world'];
        $guideRevision = (new WorldGuides($this->access))->requireMediaRevision($world, $draft, $args['expected_guide_revision'] ?? null);
        $proposal = $this->proposal($args);
        $revision = $draft === null ? null : (int) $this->query('SELECT revision FROM drafts WHERE draft_id = ?', [$draft])->fetchColumn();
        $isAudio = in_array($args['type'], AudioJobs::TYPES, true);
        $input = $isAudio ? AudioJobs::input($args) : ['role' => $args['role'], 'prompt' => $args['prompt'], 'references' => $args['references'] ?? []];
        if (isset($args['speech_mode']) || isset($args['phoneme_id']) || ($args['role'] ?? '') === PhonemeJobs::ROLE) {
            $input += PhonemeJobs::input($args, $this->operator && $this->user === $this->access->actorId, $draft);
            $this->access->ownWorld($world);
            if ($this->access->draftAssets($world, $draft) !== null) {
                throw new DraftError('invalid_phoneme_input', '/draft_id');
            }
        }
        $input += ImageSizing::input($args);
        $input += SpriteSheet::input($args);
        $keywords = AssetKeywords::decoration([$args['role']], $args['tags'] ?? [], $args['label'] ?? null, $input);
        $input['tags'] = $keywords['tags'];
        $input['label'] = $keywords['label'];
        $input['needs_keywords'] = $keywords['needs_keywords'];
        if (!$isAudio && (isset($args['duration_seconds']) || isset($args['bpm']))) {
            throw new DraftError('invalid_audio_input', '/duration_seconds');
        }
        if ($draft === null) {
            $input['release_id'] = $this->access->assetRelease($world, false)['release_id'];
        }
        if (trim($args['prompt']) === '' || str_contains($args['prompt'], "\0")) {
            throw new DraftError('invalid_prompt', '/prompt');
        }
        if (isset($args['region_edit'])) {
            if ($args['type'] !== 'image' || $input['references'] || isset($args['footprint']) || isset($args['render_size']) || isset($args['output_size'])) {
                throw new DraftError('invalid_region_input', '/region_edit');
            }
            $edit = $args['region_edit'];
            [$source, $mask] = RegionEdit::assets(new Assets($this->access), $world, $draft, $input['release_id'] ?? null, $edit, true);
            RegionEdit::validate($source, $mask);
            $input['region_edit'] = $edit;
            $input['references'] = [$edit['source_asset_id'], $edit['mask_asset_id']];
        }
        foreach ($input['references'] as $asset) {
            try {
                if ($draft === null) {
                    $reference = (new Assets($this->access))->worldReference($world, $input['release_id'], $asset, forRequest: true);
                    if (!str_starts_with($reference['metadata']['mime'], 'image/') || (isset($input['sprite_sheet']) && !in_array($reference['metadata']['mime'], ['image/png','image/webp','image/jpeg'], true))) {
                        throw new DomainException('not_found');
                    }
                } else {
                    $reference = $this->asset($world, $asset);
                    if (!$reference || (isset($input['sprite_sheet']) && !in_array($reference['mime'], ['image/png','image/webp','image/jpeg'], true))) {
                        throw new DomainException('not_found');
                    }
                }
            } catch (DomainException $error) {
                if ($error->getMessage() !== 'not_found') {
                    throw $error;
                }
                throw new DraftError('not_found', '/references');
            }
        }
        if ($args['type'] === 'image') {
            if (!in_array($args['role'], self::IMAGE_ROLES, true)) {
                throw new DraftError('invalid_role', '/role');
            }
            $definition = $draft === null ? $this->query(
                "SELECT definition FROM release_objects WHERE world_id = ? AND release_id = ? AND kind = 'world'",
                [$world, $input['release_id']],
            )->fetchColumn() : $this->query(
                "SELECT definition FROM draft_objects WHERE draft_id = ? AND kind = 'world'",
                [$draft],
            )->fetchColumn();
            $style = json_decode($definition ?: '{}', true, flags: JSON_THROW_ON_ERROR)['art_style'] ?? '';
            if (!is_string($style) || !preg_match('/\S/u', $style)) {
                throw new DraftError('STYLE_REQUIRED', '/art_style');
            }
            $input['style_sentence'] = $style;
            if (isset($args['footprint'])) {
                if ($args['role'] !== 'sprite') {
                    throw new DraftError('invalid_footprint', '/footprint', hint: 'footprint gibt es nur für Stadtbilder mit role sprite.');
                }
                $input['footprint'] = $args['footprint'];
            }
        } elseif (!$isAudio) {
            if ($args['role'] !== (PhonemeJobs::isCandidate($input) ? PhonemeJobs::ROLE : 'voice')) {
                throw new DraftError('invalid_role', '/role');
            }
            $voice = SpeechVoices::canonical($args['voice'] ?? '');
            if (isset(SpeechVoices::ACTIVE[$voice])) {
                $input['engine'] = SpeechVoices::ACTIVE[$voice];
            } elseif (in_array($voice, self::KOKORO, true)) {
                $input['engine'] = 'kokoro';
            } else {
                throw new DraftError('invalid_voice', '/voice');
            }
            $input['voice'] = $voice;
        }
        if ($guideRevision > 0) {
            $input['world_guide_revision'] = $guideRevision;
        }
        return $this->enqueue($world, $draft, $revision, $args['type'], $input, $proposal) + ['world_guide_revision' => $guideRevision];
    }

    private function enqueue(string $world, ?string $draft, ?int $revision, string $type, array $input, ?string $proposal): array
    {
        $id = bin2hex(random_bytes(16));
        $now = $this->query('SELECT UTC_TIMESTAMP(6)', [])->fetchColumn();
        $this->query(
            'INSERT INTO jobs (job_id,user_id,world_id,draft_id,draft_revision,type,input,proposal_id,created_at,updated_at)
             VALUES (?,?,?,?,?,?,?,?,?,?)',
            [$id, $this->user, $world, $draft, $revision, $type, json_encode($input, JSON_THROW_ON_ERROR), $proposal, $now, $now],
        );
        return ['job_id' => $id, 'status' => 'pending'];
    }

    private function get(string $id): array
    {
        return $this->query('SELECT * FROM jobs WHERE user_id = ? AND job_id = ? AND ' . self::IS_MEDIA . ' FOR UPDATE', [$this->user, $id])
            ->fetch() ?: throw new DraftError('not_found', '/job_id');
    }

    private function describe(array $row): array
    {
        unset($row['user_id'], $row['claimed_family'], $row['claimed_by'], $row['priority']);
        if ($row['proposal_id'] === null) {
            unset($row['proposal_id']);
        }
        $row['asset_ids'] = json_decode($row['result'] ?? '[]', true, flags: JSON_THROW_ON_ERROR);
        unset($row['result']);
        $row['input'] = json_decode($row['input'], true, flags: JSON_THROW_ON_ERROR);
        $row['actions'] = $this->canReview ? self::decisions($row['status']) : [];
        if ($this->humanReview && $row['status'] === 'review' && PhonemeJobs::isCandidate($row['input'])) {
            $row['actions'] = ['approve_phoneme','reject_phoneme'];
        }
        return $row;
    }

    private function page(array $args): array
    {
        $sql = 'SELECT * FROM jobs WHERE user_id = ? AND ' . self::IS_MEDIA;
        $params = [$this->user];
        foreach (['world_id', 'status', 'proposal_id'] as $filter) {
            if (isset($args[$filter])) {
                $sql .= " AND $filter = ?";
                $params[] = $args[$filter];
            }
        }
        $binding = ['jobs', $this->user, $args['world_id'] ?? null, $args['status'] ?? null, $args['proposal_id'] ?? null];
        if (isset($args['cursor'])) {
            $id = Cursor::decode($binding, $args['cursor']);
            $last = $this->get($id);
            $sql .= ' AND (created_at, job_id) < (?, ?)';
            array_push($params, $last['created_at'], $id);
        }
        $rows = $this->query($sql . ' ORDER BY created_at DESC, job_id DESC LIMIT 51', $params)->fetchAll();
        return [
            'items' => array_map($this->describe(...), array_slice($rows, 0, 50)),
            'next_cursor' => count($rows) > 50 ? Cursor::encode($binding, $rows[49]['job_id']) : null,
        ];
    }

    private static function decisions(string $status): array
    {
        return match ($status) {
            'pending' => ['cancel'],
            'failed', 'cancelled' => ['reopen'],
            default => [],
        };
    }

    private function review(array $args): array
    {
        if (!$this->canReview) {
            throw new DraftError('forbidden', '/job_id');
        }
        $job = $this->get($args['job_id']);
        $action = $args['action'];
        $note = trim($args['note'] ?? '');
        if (in_array($action, ['approve_phoneme','reject_phoneme'], true)) {
            return $this->reviewPhoneme($job, $action, $note, $args['sha256'] ?? '');
        }
        if (mb_strlen($note) > Proposals::NOTE_LENGTH) {
            throw new DraftError('invalid_reason', '/note');
        }
        if (!in_array($action, self::decisions($job['status']), true) || $job['lease_until'] !== null) {
            throw new DraftError('invalid_transition', '/action', hint: 'Dieser Medienauftrag kann in seinem aktuellen Zustand nicht geändert werden.');
        }
        $reopen = $action === 'reopen';
        if ($reopen) {
            try {
                $input = json_decode($job['input'], true, flags: JSON_THROW_ON_ERROR);
                if ($job['draft_id'] === null) {
                    $this->access->readerFor('development:approve')->assetRelease($job['world_id']);
                } else {
                    $this->access->operatorJobDraft($job['draft_id']);
                }
                foreach ($input['references'] ?? $input['params']['materials'] ?? [] as $reference) {
                    if ($job['draft_id'] === null) {
                        (new Assets($this->access))->worldReference($job['world_id'], $input['release_id'], $reference);
                    } elseif (!$this->asset($job['world_id'], $reference)) {
                        throw new DomainException('not_found');
                    }
                }
            } catch (DomainException $error) {
                if ($error->getMessage() !== 'not_found') {
                    throw $error;
                }
                throw new DraftError('invalid_transition', '/action', hint: 'Das Ziel oder eine Referenz des Auftrags ist nicht mehr verfügbar.');
            }
        }
        if ($job['type'] === 'scene_compile') {
            $build = $this->query('SELECT status FROM scene_builds WHERE job_id = ? FOR UPDATE', [$job['job_id']])->fetchColumn();
            if ($build !== ($reopen ? 'failed' : 'pending')) {
                throw new DraftError('invalid_transition', '/action', hint: 'Dieser Szenenbau wurde inzwischen ersetzt oder ist bereits fertig.');
            }
            $this->query('UPDATE scene_builds SET status = ? WHERE job_id = ?', [$reopen ? 'pending' : 'failed', $job['job_id']]);
        }
        $this->query(
            'UPDATE jobs SET status = ?, attempts = ?, error = ?, updated_at = UTC_TIMESTAMP(6) WHERE job_id = ?',
            [$reopen ? 'pending' : 'cancelled', $reopen ? 0 : $job['attempts'], $reopen ? null : $job['error'], $job['job_id']],
        );
        $this->query(
            'INSERT INTO job_events (job_id, user_id, kind, note, created_at) VALUES (?,?,?,?,UTC_TIMESTAMP(6))',
            [$job['job_id'], $this->access->actorId, $action, $note === '' ? null : $note],
        );
        return $this->describe($this->get($job['job_id']));
    }

    /** Only the authenticated operator web UI can preview/approve the exact reviewed candidate. */
    public function phonemePreview(string $id): array
    {
        if (!$this->humanReview || !$this->canReview) {
            throw new DraftError('forbidden', '/job_id');
        }
        $this->db->beginTransaction();
        try {
            $job = $this->get($id);
            [$asset,$meta,$bytes] = $this->reviewablePhoneme($job);
            return ['job_id' => $id,'phoneme_id' => $meta['phoneme_id'],'sha256' => $asset['sha256'],'audio_base64' => base64_encode($bytes),'metrics' => PhonemeJobs::metrics($bytes)];
        } finally {
            $this->db->rollBack();
        }
    }

    private function reviewablePhoneme(array $job): array
    {
        $input = json_decode($job['input'], true, flags:JSON_THROW_ON_ERROR);
        $ids = json_decode($job['result'] ?? '[]', true, flags:JSON_THROW_ON_ERROR);
        if (!$this->humanReview || $job['status'] !== 'review' || $job['lease_until'] !== null || $job['type'] !== 'speech'
            || (int)$job['user_id'] !== $this->access->actorId || $job['draft_id'] === null || !PhonemeJobs::isCandidate($input) || count($ids) !== 1) {
            throw new DraftError('invalid_transition', '/job_id');
        }
        $asset = $this->asset($job['world_id'], $ids[0]);
        $meta = json_decode($asset['metadata'] ?? '{}', true, flags:JSON_THROW_ON_ERROR);
        if (!$asset || json_decode($asset['roles'], true, flags:JSON_THROW_ON_ERROR) !== [PhonemeJobs::ROLE] || $asset['origin'] !== 'generated:qwen3-phoneme'
            || $asset['license'] !== 'own' || ($meta['prompt_ref'] ?? null) !== $job['job_id'] || ($meta['draft_id'] ?? null) !== $job['draft_id']
            || ($meta['phoneme_id'] ?? null) !== $input['phoneme_id'] || ($meta['phoneme_review'] ?? null) !== 'unverified') {
            throw new DraftError('invalid_phoneme_asset', '/asset_ids');
        }
        $asset['metadata'] = $meta;
        $asset['asset_id'] = $ids[0];
        $bytes = Assets::bytes($asset);
        PhonemeJobs::metrics($bytes);
        return [$asset,$meta,$bytes];
    }

    private function reviewPhoneme(array $job, string $action, string $note, string $sha): array
    {
        [$asset,$meta] = $this->reviewablePhoneme($job);
        if (!hash_equals($asset['sha256'], $sha) || $note === '' || mb_strlen($note) > 500) {
            throw new DraftError('invalid_phoneme_review', '/sha256');
        }
        $approved = $action === 'approve_phoneme';
        if ($approved) {
            if ($this->access->operatorJobDraft($job['draft_id']) !== $job['world_id']) {
                throw new DraftError('invalid_transition', '/job_id');
            }
            $meta['phoneme_review'] = 'approved';
            $meta['phoneme_review_sha256'] = $sha;
            $meta['phoneme_review_by'] = $this->access->actorId;
            $meta['phoneme_review_at'] = $this->query('SELECT UTC_TIMESTAMP(6)', [])->fetchColumn();
            $meta['tags'] = array_values(array_unique(array_merge(['phoneme-approved','phoneme-'.$meta['phoneme_id']], array_slice($meta['tags'] ?? [], 0, 30))));
            $this->query('UPDATE world_assets SET roles=?, metadata=? WHERE asset_id=? AND world_id=? AND owner_id=?', [json_encode(['voice'], JSON_THROW_ON_ERROR),json_encode($meta, JSON_THROW_ON_ERROR),$asset['asset_id'],$job['world_id'],$this->user]);
        }
        $this->query('UPDATE jobs SET status=?,error=?,updated_at=UTC_TIMESTAMP(6) WHERE job_id=?', [$approved ? 'ready' : 'cancelled',$approved ? null : 'phoneme_review_rejected',$job['job_id']]);
        $this->query('INSERT INTO job_events (job_id,user_id,kind,note,created_at) VALUES (?,?,?,?,UTC_TIMESTAMP(6))', [$job['job_id'],$this->access->actorId,$action,$note]);
        return $this->describe($this->get($job['job_id']));
    }

    private function claim(array $args): array
    {
        $types = array_unique($args['types']);
        $slots = implode(',', array_fill(0, count($types), '?'));
        $filter = ($args['without_references'] ?? false) ? " AND JSON_LENGTH(input, '$.references') = 0" : '';
        if (!($args['phoneme_supported'] ?? false)) {
            $filter .= " AND (j.type <> 'speech' OR JSON_EXTRACT(input, '$.speech_mode') IS NULL)";
        }
        if (!($args['sprite_sheet_supported'] ?? false)) {
            $filter .= " AND (j.type <> 'image' OR JSON_EXTRACT(input, '$.sprite_sheet') IS NULL)";
        }
        if (!($args['region_edit_supported'] ?? false)) {
            $filter .= " AND (j.type <> 'image' OR JSON_EXTRACT(input, '$.region_edit') IS NULL)";
        }
        if (!($args['image_sizes'] ?? false)) {
            $filter .= " AND (j.type <> 'image' OR (JSON_EXTRACT(input, '$.render_size') IS NULL AND JSON_EXTRACT(input, '$.output_size') IS NULL AND JSON_UNQUOTE(JSON_EXTRACT(input, '$.role')) <> 'prop'))";
        }
        $voices = SpeechVoices::claimVoices($args['speech_voices'] ?? [], self::KOKORO);
        if (isset($args['speech_voices'])) {
            if (!$voices) {
                $filter .= " AND j.type <> 'speech'";
            } else {
                $voiceSlots = implode(',', array_fill(0, count($voices), '?'));
                $filter .= " AND (j.type <> 'speech' OR JSON_UNQUOTE(JSON_EXTRACT(input, '$.voice')) IN ($voiceSlots))";
            }
        }
        // Der Index der Entwicklungsaufträge gilt über alle Konten und würde hier fremde Zeilen mitsperren.
        $id = $this->query(
            "SELECT j.job_id FROM jobs j IGNORE INDEX (development_queue)
             LEFT JOIN drafts d ON d.draft_id = j.draft_id JOIN worlds w ON w.world_id = j.world_id
             JOIN users u ON u.id = j.user_id AND u.blocked_at IS NULL
             WHERE (j.user_id = ? OR ? = 1 AND j.type IN ('image','speech','music','sfx'))
             AND j.status = 'pending' AND j.type IN ($slots)
             AND (d.status = 'open' OR j.draft_id IS NULL AND w.status = 'active' AND w.active_release_id IS NOT NULL)
             AND w.blocked = 0 AND w.status IN ('reserved','active') $filter
             ORDER BY j.created_at, j.job_id LIMIT 1 FOR UPDATE",
            [$this->user, (int) $this->operator, ...$types, ...$voices],
        )->fetchColumn();
        if (!$id) {
            return ['job_id' => null];
        }
        $this->query(
            "UPDATE jobs SET status = 'claimed', attempts = attempts + 1, claimed_family = ?,
             lease_until = UTC_TIMESTAMP(6) + INTERVAL 15 MINUTE, updated_at = UTC_TIMESTAMP(6) WHERE job_id = ?",
            [$this->family, $id],
        );
        return $this->describe($this->access->leasedMediaJob($id, $this->family, true));
    }

    private function asset(string $world, string $asset, ?string $after = null, ?int $owner = null): array|false
    {
        return $this->query(
            "SELECT metadata, roles, contribution_id, mime, LOWER(HEX(sha256)) AS sha256, origin, license
             FROM world_assets WHERE world_id = ? AND owner_id = ? AND asset_id = ?
             AND status = 'ready' AND created_at > ? FOR UPDATE",
            [$world, $owner ?? $this->user, $asset, $after ?? '1000-01-01'],
        )->fetch();
    }

    private function finish(string $tool, array $args): array
    {
        $isCompleted = $tool === 'complete_job';
        if ($isCompleted && !isset($args['asset_ids'])) {
            throw new DraftError('INVALID_ARGUMENT', '/arguments/asset_ids', hint: 'Medienaufträge brauchen asset_ids.');
        }
        $job = $this->access->leasedMediaJob($args['job_id'], $this->family, true);
        $result = null;
        $error = null;
        if ($isCompleted) {
            $input = json_decode($job['input'], true, flags: JSON_THROW_ON_ERROR);
            $role = ['answer_image' => 'answer', 'icon' => 'achievement'][$input['role']] ?? $input['role'];
            if (isset($input['sprite_sheet'])) {
                SpriteSheet::verifyCount($input['sprite_sheet'], $args['asset_ids']);
            }
            foreach ($args['asset_ids'] as $index => $id) {
                $row = $this->asset($job['world_id'], $id, $job['updated_at'], (int) $job['user_id']);
                $meta = json_decode($row['metadata'] ?? '{}', true, flags: JSON_THROW_ON_ERROR);
                if (($meta['draft_id'] ?? null) !== $job['draft_id'] || ($meta['prompt_ref'] ?? null) !== $job['job_id']
                    || !in_array($role, json_decode($row['roles'], true, flags: JSON_THROW_ON_ERROR), true)) {
                    throw new DraftError('not_found', '/asset_ids');
                }
                if (isset($input['sprite_sheet'])) {
                    SpriteSheet::verifyFrame($meta, $index);
                }
                if (isset($input['region_edit']) && (count($args['asset_ids']) !== 1 || ($meta['region_edit_verified'] ?? false) !== true || $row['mime'] !== 'image/png')) {
                    throw new DraftError('invalid_region_output', '/asset_ids');
                }
                if ($job['type'] === 'image' && isset($input['output_size']) &&
                    (($meta['width'] ?? null) !== $input['output_size']['width'] || ($meta['height'] ?? null) !== $input['output_size']['height'])) {
                    throw new DraftError('invalid_image_size', '/asset_ids', hint: 'Die Bildausgabe entspricht nicht der beauftragten Zielgröße.');
                }
            }
            if (in_array($job['type'], AudioJobs::TYPES, true)) {
                if (count($args['asset_ids']) !== 1 || count(json_decode($row['roles'], true, flags: JSON_THROW_ON_ERROR)) !== 1
                    || $row['origin'] !== 'generated:' . $input['engine'] || $row['license'] !== 'own') {
                    throw new DraftError('invalid_asset', '/asset_ids');
                }
                AudioJobs::checkOutput($job['type'], $role, $row['mime']);
            }
            if ($job['type'] === 'scene_compile') {
                if (count($args['asset_ids']) !== 1 || $row['mime'] !== 'model/gltf-binary'
                    || $row['origin'] !== 'generated:' . Generators::ID . '@' . Generators::VERSION || $row['license'] !== 'own') {
                    throw new DraftError('invalid_asset', '/asset_ids');
                }
                $manifest = Generators::manifest($input, $args['result'] ?? [], $meta['triangles'] ?? 0);
            }
            if (PhonemeJobs::isCandidate($input)) {
                if (count($args['asset_ids']) !== 1 || json_decode($row['roles'], true, flags:JSON_THROW_ON_ERROR) !== [PhonemeJobs::ROLE]
                    || $row['mime'] !== 'audio/wav' || $row['origin'] !== 'generated:qwen3-phoneme' || $row['license'] !== 'own'
                    || ($meta['phoneme_id'] ?? null) !== $input['phoneme_id'] || ($meta['phoneme_review'] ?? null) !== 'unverified') {
                    throw new DraftError('invalid_phoneme_asset', '/asset_ids');
                }
            }
            $status = PhonemeJobs::isCandidate($input) ? 'review' : 'ready';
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
        if ($job['type'] === 'scene_compile') {
            $this->query(
                'UPDATE scene_builds SET status = ?, output_asset_id = ?, manifest = ? WHERE job_id = ?',
                [$status, $args['asset_ids'][0] ?? null, $manifest ?? null, $job['job_id']],
            );
        }
        return $this->describe($this->query('SELECT * FROM jobs WHERE job_id = ?', [$job['job_id']])->fetch());
    }
}
