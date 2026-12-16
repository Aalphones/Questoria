<?php

declare(strict_types=1);

namespace App\Auth;

use PDO;

final readonly class McpAuth
{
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
            "SELECT t.user_id, t.client_id, t.family, t.scope FROM mcp_tokens t
             JOIN oauth_codes c ON c.family = t.family AND c.user_id = t.user_id AND c.client_id = t.client_id
             WHERE t.token_hash = ? AND t.kind = 'access' AND t.revoked = 0 AND t.expires_at > UTC_TIMESTAMP()
             AND c.status = 'used' AND BINARY c.resource = ?",
        );
        $query->execute([hash('sha256', $match[1]), rtrim($_ENV['MCP_ISSUER'], '/') . '/mcp']);
        $row = $query->fetch();
        if (!$row) {
            return null;
        }
        $row['scopes'] = Scopes::allowed((int) $row['user_id'], explode(' ', $row['scope']));

        return $row['scopes'] ? $row : null;
    }

    public function issue(array $grant, string $kind, string $scope, int $seconds): string
    {
        $plain = bin2hex(random_bytes(32));
        $this->pdo->prepare(
            'INSERT INTO mcp_tokens (token_hash, user_id, client_id, family, kind, scope, expires_at)
             VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP() + INTERVAL ? SECOND)',
        )->execute([hash('sha256', $plain), $grant['user_id'], $grant['client_id'], $grant['family'], $kind, $scope, $seconds]);

        return $plain;
    }

    public function consumeUpload(string $key): bool
    {
        $hash = hash('sha256', $key);
        $query = $this->pdo->prepare("SELECT user_id FROM mcp_tokens WHERE token_hash = ? AND kind = 'upload'");
        $query->execute([$hash]);
        $user = $query->fetchColumn();
        if (!$user || !Scopes::allowed((int) $user, [Scopes::UPLOAD])) {
            return false;
        }
        $consume = $this->pdo->prepare(
            "UPDATE mcp_tokens SET revoked = 1 WHERE token_hash = ? AND kind = 'upload' AND revoked = 0 AND expires_at > UTC_TIMESTAMP()",
        );
        $consume->execute([$hash]);

        return $consume->rowCount() === 1;
    }
}
