<?php

declare(strict_types=1);

namespace App\OAuth;

use App\Auth\Audit;
use PDO;
use Throwable;

final readonly class Connections
{
    public function __construct(private PDO $pdo)
    {
    }

    public function list(int $userId): array
    {
        // Auch bei abgelaufenem Access-Token bleibt ein erneuerbarer Zugang trennbar.
        $query = $this->pdo->prepare(<<<'SQL'
            SELECT t.family, c.name AS client_name, c.redirect_uris, t.connected_at, t.last_used_at,
                   (SELECT a.scope FROM mcp_tokens a
                    WHERE a.family = t.family AND a.user_id = t.user_id AND a.kind = 'access' AND a.revoked = 0
                    ORDER BY a.created_at DESC, a.token_hash DESC LIMIT 1) AS scope
            FROM (
                SELECT user_id, client_id, family, MIN(created_at) AS connected_at, MAX(last_used_at) AS last_used_at
                FROM mcp_tokens
                WHERE user_id = ? AND kind IN ('access', 'refresh')
                GROUP BY user_id, client_id, family
                HAVING MAX(revoked = 0 AND expires_at > UTC_TIMESTAMP()) = 1
            ) t JOIN oauth_clients c ON c.client_id = t.client_id
            ORDER BY t.connected_at DESC
            SQL);
        $query->execute([$userId]);
        $apps = [];
        foreach ($query as $row) {
            $redirects = json_decode($row['redirect_uris'], true, 8, JSON_THROW_ON_ERROR);
            $apps[] = [
                'family' => $row['family'],
                'client_name' => $row['client_name'],
                'client_host' => parse_url($redirects[0], PHP_URL_HOST),
                'scopes' => explode(' ', $row['scope']),
                'connected_at' => self::iso($row['connected_at']),
                'last_used_at' => self::iso($row['last_used_at']),
            ];
        }

        return $apps;
    }

    private static function iso(?string $date): ?string
    {
        return $date === null ? null : str_replace(' ', 'T', $date) . 'Z';
    }

    public function disconnect(int $userId, string $family): bool
    {
        if (!preg_match('/^[0-9a-f]{32}$/D', $family)) {
            return false;
        }
        $this->pdo->beginTransaction();
        try {
            $query = $this->pdo->prepare(
                "SELECT client_id FROM mcp_tokens WHERE user_id = ? AND family = ?
                 AND kind IN ('access', 'refresh') AND revoked = 0 AND expires_at > UTC_TIMESTAMP() FOR UPDATE",
            );
            $query->execute([$userId, $family]);
            $client = $query->fetchColumn();
            if (!$client) {
                $this->pdo->rollBack();

                return false;
            }
            $this->pdo->prepare('UPDATE mcp_tokens SET revoked = 1 WHERE user_id = ? AND family = ?')
                ->execute([$userId, $family]);
            (new Audit($this->pdo))->record($userId, 'oauth.disconnect', 'client:' . $client);
            $this->pdo->commit();

            return true;
        } catch (Throwable $failure) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $failure;
        }
    }
}
