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
    private function __construct(
        private PDO $db,
        public int $accountId,
        private array $scopes,
        private bool $player,
    ) {
    }

    /** Bereits vom MCP-Controller geprüft und gezählt. */
    public static function mcp(array $token): self
    {
        return new self(Connection::pdo(), (int) $token['user_id'], $token['scopes'], false);
    }

    public static function cli(string $email, string $password): self
    {
        if (PHP_SAPI !== 'cli') {
            throw new DomainException('unauthorized');
        }
        $login = (new AuthService())->login($email, $password);

        return new self(Connection::pdo(), $login['user']['id'], [Scopes::READ, 'draft:write', 'preview:read'], false);
    }

    public static function session(string $token): self
    {
        $user = (new AuthService())->userFromToken($token);

        return new self(Connection::pdo(), $user['id'], [], true);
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
        $this->requireScope($scope);
        $reader = new self($this->db, $this->accountId, [Scopes::READ], false);
        return (new DraftValidator($reader))->inspect($draft, $revision, 'full');
    }

    public function profile(int $profileId): void
    {
        $this->requirePlayer();
        $this->check('SELECT 1 FROM player_profiles WHERE id = ? AND user_id = ?', [$profileId, $this->accountId]);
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

    public function draft(string $world, string $draft, bool $write = false): void
    {
        $this->requireScope($write ? 'draft:write' : Scopes::READ);
        $this->check(
            "SELECT 1 FROM drafts d JOIN worlds w ON w.world_id = d.world_id AND w.owner_id = d.created_by
             WHERE w.world_id = ? AND d.draft_id = ? AND w.owner_id = ? AND w.blocked = 0
             AND w.status IN ('reserved','active') AND d.status IN ('open','closed')"
            . ($write ? " AND d.status = 'open' FOR UPDATE" : ''),
            [$world, $draft, $this->accountId],
        );
    }

    public function draftObject(string $world, string $draft, string $kind, string $id): void
    {
        $this->draft($world, $draft);
        $this->check(
            'SELECT 1 FROM draft_objects WHERE world_id = ? AND draft_id = ? AND kind = ? AND object_id = ?',
            [$world, $draft, $kind, $id],
        );
    }

    public function assetDraft(string $draft, bool $lock = false): string
    {
        $this->requireScope('assets:write');
        $query = $this->db->prepare(
            "SELECT d.world_id FROM drafts d JOIN worlds w ON w.world_id = d.world_id AND w.owner_id = d.created_by
             WHERE BINARY d.draft_id = ? AND d.created_by = ? AND d.status = 'open' AND w.blocked = 0
             AND w.status IN ('reserved','active')" . ($lock ? ' FOR UPDATE' : ''),
        );
        $query->execute([$draft, $this->accountId]);
        return $query->fetchColumn() ?: throw new DomainException('not_found');
    }

    public function sourceAsset(string $world, string $asset): void
    {
        $this->ownWorld($world);
        $this->check(
            "SELECT 1 FROM world_assets WHERE world_id = ? AND asset_id = ? AND owner_id = ? AND status <> 'blocked'",
            [$world, $asset, $this->accountId],
        );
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
        $this->visibleRelease($world, $release);
    }

    public function play(string $world, string $release): void
    {
        $this->requirePlayer();
        $this->visibleRelease($world, $release);
    }

    public function playableWorld(string $world): void
    {
        $this->requirePlayer();
        $this->visibleRelease($world, null);
    }

    /** Rolle für `get_world_access`: Besitz vor Freigabe vor Community. */
    public function role(string $world): string
    {
        try {
            $this->ownWorld($world);
            return 'owner';
        } catch (DomainException $error) {
            if ($error->getMessage() !== 'not_found') {
                throw $error;
            }
        }
        $this->visibleRelease($world, null);
        try {
            $this->check(
                "SELECT 1 FROM world_grants WHERE world_id = ? AND user_id = ? AND permission = 'play' AND status = 'active'",
                [$world, $this->accountId],
            );
            return 'shared';
        } catch (DomainException) {
            return 'community';
        }
    }

    // Gesperrte und zurückgezogene Welten sind für niemanden spielbar, auch nicht über eine Freigabe.
    private function visibleRelease(string $world, ?string $release): void
    {
        $this->check(
            "SELECT 1 FROM worlds w JOIN world_releases r ON r.world_id = w.world_id
             WHERE w.world_id = ? AND r.release_id = COALESCE(?, w.active_release_id) AND w.blocked = 0 AND w.status = 'active'
             AND w.active_release_id IS NOT NULL
             AND (w.owner_id = ? OR w.visibility = 'community' OR EXISTS (
                 SELECT 1 FROM world_grants g WHERE g.world_id = w.world_id AND g.user_id = ?
                 AND g.permission = 'play' AND g.status = 'active'
             ))",
            [$world, $release, $this->accountId, $this->accountId],
        );
    }

    private function requirePlayer(): void
    {
        if (!$this->player) {
            throw new DomainException('forbidden');
        }
    }

    private function check(string $sql, array $params): void
    {
        // MySQL ignoriert bei ascii_bin nachgestellte Leerzeichen.
        foreach ($params as $value) {
            if (is_string($value) && ($value === '' || rtrim($value) !== $value)) {
                throw new DomainException('not_found');
            }
        }
        $query = $this->db->prepare($sql);
        $query->execute($params);
        if (!$query->fetchColumn()) {
            throw new DomainException('not_found');
        }
    }
}
