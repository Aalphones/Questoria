<?php

declare(strict_types=1);

namespace App\Auth;

use PDO;

final readonly class McpAuth
{
    public const CALLS_PER_MINUTE = 120;

    public function __construct(private PDO $pdo)
    {
    }

    public function authenticate(): ?array
    {
        $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
        if (!preg_match('/^Bearer ([a-f0-9]{64})$/iD', $header, $match)) {
            return null;
        }
        $query = $this->pdo->prepare(
            "SELECT t.user_id, t.client_id, t.family, t.scope, c.disabled_scopes FROM mcp_tokens t
             JOIN users u ON u.id = t.user_id AND u.blocked_at IS NULL
             JOIN oauth_codes c ON c.family = t.family AND c.user_id = t.user_id AND c.client_id = t.client_id
             WHERE t.token_hash = ? AND t.kind = 'access' AND t.revoked = 0 AND t.expires_at > UTC_TIMESTAMP()
             AND c.status = 'used' AND BINARY c.resource = ?",
        );
        $query->execute([hash('sha256', $match[1]), rtrim($_ENV['MCP_ISSUER'], '/') . '/mcp']);
        $row = $query->fetch();
        if (!$row) {
            return null;
        }
        $row['scopes'] = Scopes::allowed((int) $row['user_id'], array_diff(
            explode(' ', $row['scope']),
            explode(' ', $row['disabled_scopes']),
        ));
        $row['scope'] = implode(' ', $row['scopes']);
        unset($row['disabled_scopes']);

        if (!$row['scopes']) {
            return null;
        }
        $retry = $this->countCall($row['family']);
        if ($retry > 0) {
            return ['retry_after' => $retry];
        }
        $this->pdo->prepare(
            'UPDATE mcp_tokens SET last_used_at = UTC_TIMESTAMP() WHERE token_hash = ?
             AND (last_used_at IS NULL OR last_used_at < UTC_TIMESTAMP() - INTERVAL 1 MINUTE)',
        )->execute([hash('sha256', $match[1])]);

        return $row;
    }

    public function callsThisMinute(string $family): int
    {
        $query = $this->pdo->prepare(
            'SELECT calls FROM mcp_rate WHERE family = ? AND window_start = UTC_TIMESTAMP() - INTERVAL SECOND(UTC_TIMESTAMP()) SECOND',
        );
        $query->execute([$family]);
        return (int) $query->fetchColumn();
    }

    private function countCall(string $family): int
    {
        $this->pdo->exec('DELETE FROM mcp_rate WHERE window_start < UTC_TIMESTAMP() - INTERVAL 1 HOUR');
        // LAST_INSERT_ID liefert den eigenen Zählerstand auch bei parallelen Zugriffen.
        $this->pdo->prepare(
            'INSERT INTO mcp_rate (family, window_start, calls)
             VALUES (?, UTC_TIMESTAMP() - INTERVAL SECOND(UTC_TIMESTAMP()) SECOND, LAST_INSERT_ID(1))
             ON DUPLICATE KEY UPDATE calls = LAST_INSERT_ID(calls + 1)',
        )->execute([$family]);

        return (int) $this->pdo->query(
            'SELECT IF(LAST_INSERT_ID() > ' . self::CALLS_PER_MINUTE . ', 60 - SECOND(UTC_TIMESTAMP()), 0)',
        )->fetchColumn();
    }

    public function issue(array $grant, string $kind, string $scope, int $seconds): string
    {
        $plain = bin2hex(random_bytes(32));
        $this->pdo->prepare(
            'INSERT INTO mcp_tokens (token_hash, user_id, client_id, family, kind, scope, created_at, expires_at)
             VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP() + INTERVAL ? SECOND)',
        )->execute([hash('sha256', $plain), $grant['user_id'], $grant['client_id'], $grant['family'], $kind, $scope, $seconds]);

        return $plain;
    }

    private function claimUpload(string $hash, string $scope): bool
    {
        $owner = $this->pdo->prepare("SELECT user_id FROM mcp_tokens WHERE token_hash = ? AND kind = 'upload'");
        $owner->execute([$hash]);
        // Ein unbekannter Schlüssel ergibt Konto 0 und damit kein Recht.
        if (!Scopes::allowed((int) $owner->fetchColumn(), [$scope])) {
            return false;
        }
        $consume = $this->pdo->prepare(
            "UPDATE mcp_tokens t JOIN oauth_codes c ON c.family = t.family AND c.user_id = t.user_id
             AND c.client_id = t.client_id AND c.status = 'used'
             SET t.revoked = 1 WHERE t.token_hash = ? AND t.kind = 'upload'
             AND t.scope = ? AND t.revoked = 0 AND t.expires_at > UTC_TIMESTAMP()
             AND FIND_IN_SET(t.scope, REPLACE(c.disabled_scopes, ' ', ',')) = 0",
        );
        $consume->execute([$hash, $scope]);
        return $consume->rowCount() > 0;
    }

    public function consumeUpload(string $key): ?array
    {
        $hash = hash('sha256', $key);
        if (!$this->claimUpload($hash, 'assets:write')) {
            return null;
        }
        // Der Schlüssel gehört der Verbindung, der Upload dem Auftraggeber.
        $query = $this->pdo->prepare(
            "SELECT u.upload_id, u.bytes, u.user_id, u.draft_id, w.owner_id, w.visibility, t.user_id AS actor_id,
               EXISTS (SELECT 1 FROM world_grants g WHERE g.world_id = w.world_id AND g.user_id = u.user_id
                       AND g.permission = 'play' AND g.status = 'active') AS can_play
             FROM asset_uploads u
             JOIN users account ON account.id = u.user_id AND account.blocked_at IS NULL
             JOIN mcp_tokens t ON t.token_hash = u.token_hash
             LEFT JOIN drafts d ON d.draft_id = u.draft_id AND d.created_by = u.user_id
             LEFT JOIN jobs j ON j.job_id = u.job_id AND j.claimed_family = t.family AND j.status = 'claimed'
                 AND j.lease_until > UTC_TIMESTAMP(6)
             JOIN worlds w ON w.world_id = u.world_id
             WHERE u.token_hash = ? AND u.status = 'prepared' AND u.expires_at > UTC_TIMESTAMP()
             AND w.blocked = 0 AND (u.job_id IS NULL OR j.job_id IS NOT NULL)
             AND (u.draft_id IS NULL AND w.status = 'active' AND w.active_release_id IS NOT NULL
                  OR d.status = 'open' AND (
                    w.owner_id = u.user_id AND d.contribution_id IS NULL AND w.status IN ('reserved','active')
                    OR w.owner_id <> u.user_id AND d.contribution_id IS NOT NULL AND w.status = 'active'
                  ))",
        );
        $query->execute([$hash]);
        $upload = $query->fetch();
        if (!$upload || ($upload['actor_id'] !== $upload['user_id'] && !Scopes::isOperator((int) $upload['actor_id']))
            || ($upload['draft_id'] === null && $upload['owner_id'] !== $upload['user_id']
            && $upload['visibility'] !== 'community' && !$upload['can_play'] && !Scopes::isOperator((int) $upload['user_id']))) {
            return null;
        }
        return array_intersect_key($upload, ['upload_id' => true, 'bytes' => true]);
    }

    public function consumeConceptUpload(string $key): ?array
    {
        $hash = hash('sha256', $key);
        if (!$this->claimUpload($hash, 'concept:write')) {
            return null;
        }
        $query = $this->pdo->prepare(
            "SELECT f.file_id, f.document_id, f.mime, f.bytes, d.owner_id FROM document_files f
             JOIN documents d ON d.document_id = f.document_id
             JOIN users account ON account.id = d.owner_id AND account.blocked_at IS NULL
             JOIN mcp_tokens t ON t.token_hash = f.token_hash AND t.user_id = d.owner_id
             WHERE f.token_hash = ? AND f.status = 'pending'",
        );
        $query->execute([$hash]);
        return $query->fetch() ?: null;
    }
}
