<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Scopes;
use App\Database\Connection;
use App\Services\AuthService;
use DomainException;
use PDO;

final readonly class Access
{
    /** Status, in denen der Mitwirkende seinen Beitragsentwurf noch ändern darf. */
    public const EDITABLE = ['draft', 'submitted', 'changes_requested'];

    private function __construct(
        private PDO $db,
        public int $accountId,
        private array $scopes,
        private bool $player,
        private bool $mcp = false,
        ?int $actorId = null,
    ) {
        $this->actorId = $actorId ?? $accountId;
    }

    public int $actorId;

    /** Bereits vom MCP-Controller geprüft und gezählt. */
    public static function mcp(array $token): self
    {
        return new self(Connection::pdo(), (int) $token['user_id'], $token['scopes'], false, true);
    }

    /** Bestimmt den Besitzkontext. Die Fachoperation prüft danach Rechte, Status und Objektbeziehungen. */
    public static function operate(array $token, array $args): self
    {
        $access = self::mcp($token);
        $actor = $access->accountId;
        if (!Scopes::isOperator($actor)) {
            return $access;
        }

        $context = $args['context'] ?? [];
        $targets = [
            [$args['draft_id'] ?? $context['draft_id'] ?? null, 'drafts', 'draft_id', 'created_by'],
            [$args['review_id'] ?? null, 'release_reviews', 'review_id', 'created_by'],
            [$args['contribution_id'] ?? null, 'contributions', 'contribution_id', 'contributor_id'],
            [$args['job_id'] ?? null, 'jobs', 'job_id', 'user_id'],
            [$args['upload_id'] ?? null, 'asset_uploads', 'upload_id', 'user_id'],
            [$args['release_id'] ?? $context['release_id'] ?? null, 'world_releases', 'release_id', null],
            [$args['world_id'] ?? null, 'worlds', 'world_id', 'owner_id'],
            [$args['build_id'] ?? null, 'scene_builds', 'build_id', 'user_id'],
        ];
        foreach ($targets as [$id, $table, $key, $creator]) {
            if ($id === null) {
                continue;
            }
            $createdBy = $creator === null ? 'NULL' : "target.$creator";
            $row = $access->fetch(
                "SELECT w.owner_id, $createdBy AS created_by FROM $table target
                 JOIN worlds w ON w.world_id = target.world_id WHERE target.$key = ?",
                [$id],
            );
            if ($row && $actor !== (int) $row['created_by'] && $actor !== (int) $row['owner_id']) {
                return new self($access->db, (int) $row['owner_id'], $token['scopes'], false, true, $actor);
            }
            break;
        }
        return $access;
    }

    /** Abruf über eine kurzlebige Leseadresse: nur lesen, die Rechte gelten zum Zeitpunkt des Abrufs. */
    public static function ticket(int $accountId, ?int $actorId = null): self
    {
        $actorId ??= $accountId;
        if ($actorId !== $accountId && !Scopes::isOperator($actorId)) {
            throw new DomainException('not_found');
        }
        return new self(Connection::pdo(), $accountId, Scopes::allowed($actorId, [Scopes::READ, 'preview:read']), false, actorId: $actorId);
    }

    public static function cli(string $email, string $password): self
    {
        if (PHP_SAPI !== 'cli') {
            throw new DomainException('unauthorized');
        }
        $login = (new AuthService())->login($email, $password);

        $id = $login['user']['id'];

        return new self(Connection::pdo(), $id, Scopes::allowed($id, [Scopes::READ, 'draft:write', 'preview:read']), false);
    }

    public static function session(string $token): self
    {
        $user = (new AuthService())->userFromToken($token);

        return new self(Connection::pdo(), $user['id'], [], true);
    }

    public function canReadAllReleases(): bool
    {
        return ($this->player || ($this->mcp && in_array(Scopes::READ, $this->scopes, true)))
            && Scopes::isOperator($this->accountId);
    }

    public function requireScope(string $scope): void
    {
        if (!in_array($scope, $this->scopes, true)) {
            throw new DomainException('forbidden');
        }
    }

    // Die Vollprüfung liest intern den Entwurf. Einreichen oder Vorschau allein erlauben keine MCP-Lesewerkzeuge.
    public function submissionSnapshot(string $draft, int $revision, string $scope = 'release:submit'): array
    {
        return (new DraftValidator($this->readerFor($scope)))->inspect($draft, $revision, 'full');
    }

    /** Lesezugriff nur innerhalb eines Vorgangs, dessen Recht ein anderer Scope ist (etwa Einreichen). */
    public function readerFor(string $scope): self
    {
        $this->requireScope($scope);
        return new self($this->db, $this->accountId, [Scopes::READ], false, actorId: $this->actorId);
    }

    /** Schreibzugriff auf eigene Entwürfe nur innerhalb eines Vorgangs mit anderem Recht (Übernahme eines Beitrags). */
    public function writerFor(string $scope): self
    {
        $this->requireScope($scope);
        return new self($this->db, $this->accountId, [Scopes::READ, 'draft:write'], false, actorId: $this->actorId);
    }

    /**
     * Eingereichter Beitrag zur eigenen Welt samt Lesesicht des Mitwirkenden auf dessen Entwurf. Nur so prüft und
     * verpackt der Owner den Beitrag mit genau den Medien, die der Beitragsentwurf selbst verwenden darf.
     *
     * @return array{0: array, 1: self}
     */
    public function reviewerView(string $id): array
    {
        $row = $this->reviewContribution($id);
        return [$row, new self($this->db, (int) $row['contributor_id'], [Scopes::READ], false, actorId: $this->actorId)];
    }

    public function profile(int $profileId): void
    {
        $this->requirePlayer();
        $this->check('SELECT 1 FROM player_profiles WHERE id = ? AND user_id = ?', [$profileId, $this->accountId]);
    }

    /** @return array{id: int, user_id: int} */
    public function learner(int $profile, bool $write = false): array
    {
        $this->requireScope($write ? Scopes::LEARNING_WRITE : Scopes::LEARNING_READ);
        $operator = Scopes::isOperator($this->accountId);

        return $this->check(
            'SELECT id, user_id FROM player_profiles WHERE id = ?' . ($operator ? '' : ' AND user_id = ?'),
            $operator ? [$profile] : [$profile, $this->accountId],
        );
    }

    public function ownWorld(string $world, bool $write = false): void
    {
        $this->requireScope($write ? 'draft:write' : Scopes::READ);
        $this->check(
            "SELECT 1 FROM worlds WHERE world_id = ? AND owner_id = ? AND blocked = 0 AND status IN ('reserved','active')"
            . ($write ? ' FOR UPDATE' : ''),
            [$world, $this->accountId],
        );
    }

    /** Owner-Entwurf der eigenen Welt oder Entwurf eines eigenen Beitrags. */
    public function draft(string $world, string $draft, bool $write = false): void
    {
        $this->requireScope($write ? 'draft:write' : Scopes::READ);
        $owned = $this->fetch(
            "SELECT 1 FROM drafts d JOIN worlds w ON w.world_id = d.world_id AND w.owner_id = d.created_by
             WHERE w.world_id = ? AND d.draft_id = ? AND w.owner_id = ? AND d.contribution_id IS NULL AND w.blocked = 0
             AND w.status IN ('reserved','active') AND d.status IN ('open','closed')"
            . ($write ? " AND d.status = 'open' FOR UPDATE" : ''),
            [$world, $draft, $this->accountId],
        );
        if (!$owned) {
            $this->contributionDraft($world, $draft, $write);
        }
    }

    /**
     * Entwurf eines eigenen Beitrags zu einer fremden Welt. Solange die Richtlinie an ist und der Account den
     * aktiven Release spielen darf; Schreiben verlangt zusätzlich einen offenen Entwurf und einen bearbeitbaren
     * Beitrag. Owner-Entwürfe sind für den Mitwirkenden unbekannt.
     *
     * @return array{contribution_id: string, status: string, base_release_id: string, allowed_kinds: list<string>}
     */
    public function contributionDraft(string $world, string $draft, bool $write = false): array
    {
        $row = $this->check(
            "SELECT c.contribution_id, c.status, c.base_release_id, c.allowed_kinds, w.contribution_policy FROM drafts d
             JOIN contributions c ON c.contribution_id = d.contribution_id AND c.draft_id = d.draft_id
             AND c.contributor_id = d.created_by
             JOIN worlds w ON w.world_id = d.world_id
             WHERE d.world_id = ? AND d.draft_id = ? AND d.created_by = ? AND w.owner_id <> d.created_by
             AND w.blocked = 0 AND w.status = 'active' AND d.status IN ('open','closed')"
            . ($write ? " AND d.status = 'open' FOR UPDATE" : ''),
            [$world, $draft, $this->accountId],
        );
        if (!ContributionPolicy::read($row['contribution_policy'])['enabled']) {
            throw new DomainException('not_found');
        }
        $this->visibleRelease($world, null);
        if ($write && !in_array($row['status'], self::EDITABLE, true)) {
            throw new DraftError('contribution_closed', '/draft_id');
        }
        unset($row['contribution_policy']);
        $row['allowed_kinds'] = json_decode($row['allowed_kinds'], true, flags: JSON_THROW_ON_ERROR);
        return $row;
    }

    /** Eigener Beitrag in jedem Status, ohne Prüfung von Richtlinie und Spielrecht (Liste, Zurückziehen). */
    public function contribution(string $id): array
    {
        return $this->check(
            'SELECT c.*, d.revision FROM contributions c
             JOIN drafts d ON d.draft_id = c.draft_id AND d.contribution_id = c.contribution_id
             WHERE c.contribution_id = ? AND c.contributor_id = ?',
            [$id, $this->accountId],
        );
    }

    /** Eingereichter Beitrag zur eigenen Welt. Unfertige und zurückgezogene Beiträge sieht der Owner nicht. */
    public function reviewContribution(string $id): array
    {
        return $this->check(
            "SELECT c.*, d.revision FROM contributions c
             JOIN drafts d ON d.draft_id = c.draft_id AND d.contribution_id = c.contribution_id
             JOIN worlds w ON w.world_id = c.world_id
             WHERE c.contribution_id = ? AND w.owner_id = ? AND w.owner_id <> c.contributor_id AND w.blocked = 0
             AND c.status NOT IN ('draft','withdrawn')",
            [$id, $this->accountId],
        );
    }

    /**
     * Grundlage für `begin_contribution`: fremde Welt mit eingeschalteter Richtlinie, Spielrecht und der Release
     * ist der aktive. Liefert die Richtlinie, deren Arten der Beitrag behält.
     */
    public function contributionBase(string $world, string $release): array
    {
        $this->requireScope('contribution:create');
        $policy = $this->contributable($world, $release);
        $active = $this->check('SELECT active_release_id FROM worlds WHERE world_id = ?', [$world])['active_release_id'];
        if ($active !== $release) {
            throw new DraftError('base_conflict', '/base_release');
        }
        return $policy;
    }

    /** Veröffentlichter Stand einer fremden Welt als Beitragsbasis lesen. Keine Entwürfe, keine privaten Medien. */
    public function contributionSource(string $world, string $release): void
    {
        $this->requireScope(Scopes::READ);
        $this->contributable($world, $release);
    }

    private function contributable(string $world, string $release): array
    {
        $row = $this->check(
            "SELECT contribution_policy FROM worlds WHERE world_id = ? AND owner_id <> ? AND blocked = 0 AND status = 'active'",
            [$world, $this->accountId],
        );
        $policy = ContributionPolicy::read($row['contribution_policy']);
        if (!$policy['enabled']) {
            throw new DomainException('not_found');
        }
        $this->visibleRelease($world, $release);
        return $policy;
    }

    public function draftObject(string $world, string $draft, string $kind, string $id): void
    {
        $this->draft($world, $draft);
        $this->check(
            'SELECT 1 FROM draft_objects WHERE world_id = ? AND draft_id = ? AND kind = ? AND object_id = ?',
            [$world, $draft, $kind, $id],
        );
    }

    /** Offener eigener Entwurf, in den Medien hochgeladen oder beauftragt werden dürfen; liefert die Welt. */
    public function assetDraft(string $draft, bool $lock = false): string
    {
        $this->requireScope('assets:write');
        return $this->openAssetDraft($draft, $lock);
    }

    /** @return array{world: string, draft: ?string, owner: int, job: ?string} */
    public function assetTarget(array $args, string $family, bool $lock = false): array
    {
        $this->requireScope('assets:write');
        $draft = $args['draft_id'] ?? null;
        $world = $args['world_id'] ?? null;
        $job = $args['job_id'] ?? null;
        if (count(array_filter([$draft, $world, $job], static fn ($id) => $id !== null)) !== 1) {
            throw new DraftError('invalid_target', '/arguments', hint: 'Genau eine Ziel-ID angeben: draft_id, world_id oder job_id.');
        }
        $owner = $this;
        if ($job !== null) {
            $this->requireScope('jobs:work');
            $request = $this->leasedMediaJob($job, $family, $lock);
            $draft = $request['draft_id'];
            $world = $request['world_id'];
            $owner = $this->jobRequester((int) $request['user_id']);
        }
        if ($draft !== null) {
            $world = $owner->assetDraft($draft, $lock);
        } else {
            $owner->assetRelease($world, false, $lock);
        }
        return ['world' => $world, 'draft' => $draft, 'owner' => $owner->accountId, 'job' => $job];
    }

    public function leasedMediaJob(string $job, string $family, bool $lock = false): array
    {
        $this->requireScope('jobs:work');
        $operator = (int) Scopes::isOperator($this->accountId);
        return $this->check(
            "SELECT j.* FROM jobs j JOIN users u ON u.id = j.user_id AND u.blocked_at IS NULL
             WHERE j.job_id = ? AND j.claimed_family = ? AND j.claimed_by IS NULL
             AND j.status = 'claimed' AND j.lease_until > UTC_TIMESTAMP(6)
             AND (j.user_id = ? AND j.type IN ('image','speech','scene_compile','music','sfx') OR ? = 1 AND j.type IN ('image','speech','music','sfx'))"
            . ($lock ? ' FOR UPDATE' : ''),
            [$job, $family, $this->accountId, $operator],
        );
    }

    /** Die Auftragsdaten bestimmen die Lesesicht und das Kontingent für diesen Vorgang. */
    public function jobRequester(int $owner): self
    {
        $this->requireScope('jobs:work');
        if ($owner !== $this->accountId && !Scopes::isOperator($this->accountId)) {
            throw new DomainException('not_found');
        }
        return new self($this->db, $owner, [Scopes::READ, 'assets:write'], false, true, $this->actorId);
    }

    public function assetRelease(string $world, bool $read = true, bool $lock = false, ?string $release = null): array
    {
        $this->requireScope($read ? Scopes::READ : 'assets:write');
        $row = $this->visibleRelease($world, $release, allowOperator: true, lock: $lock, assetWrite: !$read);
        if ($row['blocked']) {
            throw new DomainException('not_found');
        }
        return $row;
    }

    public function operatorJobDraft(string $draft): string
    {
        $this->requireScope('development:approve');
        return $this->openAssetDraft($draft, true);
    }

    private function openAssetDraft(string $draft, bool $lock): string
    {
        $query = $this->db->prepare(
            "SELECT d.world_id, d.contribution_id FROM drafts d JOIN worlds w ON w.world_id = d.world_id
             WHERE BINARY d.draft_id = ? AND d.created_by = ? AND d.status = 'open' AND w.blocked = 0
             AND (w.owner_id = d.created_by AND d.contribution_id IS NULL AND w.status IN ('reserved','active')
                  OR d.contribution_id IS NOT NULL)" . ($lock ? ' FOR UPDATE' : ''),
        );
        $query->execute([$draft, $this->accountId]);
        $row = $query->fetch() ?: throw new DomainException('not_found');
        if ($row['contribution_id'] !== null) {
            $this->contributionDraft($row['world_id'], $draft, true);
        }
        return $row['world_id'];
    }

    /**
     * Medien, die ein Entwurf verwenden darf. Null heißt: Owner-Entwurf, alle eigenen Medien der Welt. Ein
     * Beitragsentwurf sieht nur Medien seines Beitrags und die des Basisreleases, nie das Archiv des Owners.
     *
     * @return array{contribution_id: string, release_assets: list<string>}|null
     */
    public function draftAssets(string $world, string $draft): ?array
    {
        $contribution = $this->check(
            'SELECT contribution_id FROM drafts WHERE world_id = ? AND draft_id = ? AND created_by = ?',
            [$world, $draft, $this->accountId],
        )['contribution_id'];
        if ($contribution === null) {
            return null;
        }
        $base = $this->contributionDraft($world, $draft)['base_release_id'];
        $manifest = $this->check(
            'SELECT manifest FROM world_releases WHERE world_id = ? AND release_id = ?',
            [$world, $base],
        )['manifest'];
        $assets = json_decode($manifest, true, flags: JSON_THROW_ON_ERROR)['asset_hashes'] ?? [];
        return ['contribution_id' => $contribution, 'release_assets' => array_map('strval', array_keys($assets))];
    }

    public function sourceRelease(string $world, string $release, bool $write = false): void
    {
        $this->ownWorld($world, $write);
        $this->check(
            'SELECT 1 FROM world_releases WHERE world_id = ? AND release_id = ?',
            [$world, $release],
        );
    }

    // Nur die Übersicht für MCP. Quellinhalte verlangen zusätzlich Besitz.
    public function overview(string $world, string $release): void
    {
        $this->requireScope(Scopes::READ);
        $this->visibleRelease($world, $release, allowOperator: true);
    }

    /** Konto aus dem geprüften Profil. Auch beim Betreiber zählt das Spielrecht dieses Kontos. */
    public static function learningRelease(int $account, string $world, ?string $release = null): array
    {
        return (new self(Connection::pdo(), $account, [], true))->visibleRelease($world, $release, allowOperator: true);
    }

    public function play(string $world, string $release): void
    {
        $this->requirePlayer();
        $this->visibleRelease($world, $release, allowOperator: true);
    }

    public function playableWorld(string $world): void
    {
        $this->requirePlayer();
        $this->visibleRelease($world, null, allowOperator: true);
    }

    public function reportable(string $world, ?string $release): void
    {
        if (!$this->player) {
            $this->requireScope('world:report');
        }
        $this->visibleRelease($world, $release);
    }

    /** Rolle für `get_world_access`: Besitz vor Freigabe vor Community, danach Betreiberzugriff. */
    public function role(string $world): string
    {
        $this->requireScope(Scopes::READ);
        // Nur die Auskunft über die eigene Sperre bleibt auch nach einer Sperre lesbar.
        if ($this->fetch(
            "SELECT 1 FROM worlds WHERE world_id = ? AND owner_id = ? AND status IN ('reserved','active')",
            [$world, $this->accountId],
        )) {
            return 'owner';
        }
        $row = $this->visibleRelease($world, null, allowOperator: true);
        return match (true) {
            (bool) $row['blocked'] => 'operator',
            (bool) $row['shared'] => 'shared',
            $row['visibility'] === 'community' => 'community',
            default => 'operator',
        };
    }

    /** Beiträge und Meldungen brauchen immer das reguläre Spielrecht. */
    private function visibleRelease(string $world, ?string $release, bool $allowOperator = false, bool $lock = false, bool $assetWrite = false): array
    {
        $row = $this->check(
            "SELECT w.owner_id, w.visibility, w.blocked, r.release_id, r.manifest, EXISTS (
                SELECT 1 FROM world_grants g WHERE g.world_id = w.world_id AND g.user_id = ?
                AND g.permission = 'play' AND g.status = 'active'
             ) AS shared FROM worlds w JOIN world_releases r ON r.world_id = w.world_id
             WHERE w.world_id = ? AND r.release_id = COALESCE(?, w.active_release_id)
             AND w.status = 'active' AND w.active_release_id IS NOT NULL" . ($lock ? ' FOR UPDATE' : ''),
            [$this->accountId, $world, $release],
        );
        $regular = !$row['blocked'] && ((int) $row['owner_id'] === $this->accountId
            || $row['visibility'] === 'community' || $row['shared']);
        $operator = $assetWrite ? Scopes::isOperator($this->accountId) : $this->canReadAllReleases();
        if (!$regular && !($allowOperator && $operator)) {
            throw new DomainException('not_found');
        }
        return $row;
    }

    private function requirePlayer(): void
    {
        if (!$this->player) {
            throw new DomainException('forbidden');
        }
    }

    private function check(string $sql, array $params): array
    {
        return $this->fetch($sql, $params) ?: throw new DomainException('not_found');
    }

    private function fetch(string $sql, array $params): array|false
    {
        // MySQL ignoriert bei ascii_bin nachgestellte Leerzeichen.
        foreach ($params as $value) {
            if (is_string($value) && ($value === '' || rtrim($value) !== $value)) {
                return false;
            }
        }
        $query = $this->db->prepare($sql);
        $query->execute($params);
        return $query->fetch(PDO::FETCH_ASSOC);
    }
}
