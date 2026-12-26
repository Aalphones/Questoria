<?php

declare(strict_types=1);

namespace App\OAuth;

use App\Auth\Audit;
use App\Auth\Scopes;
use App\Exceptions\ApiException;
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
                   t.scope, g.disabled_scopes
            FROM (
                SELECT user_id, client_id, family, MIN(created_at) AS connected_at, MAX(last_used_at) AS last_used_at,
                       GROUP_CONCAT(DISTINCT IF(revoked = 0 AND expires_at > UTC_TIMESTAMP(), scope, NULL) SEPARATOR ' ') AS scope
                FROM mcp_tokens
                WHERE user_id = ? AND kind IN ('access', 'refresh')
                GROUP BY user_id, client_id, family
                HAVING MAX(revoked = 0 AND expires_at > UTC_TIMESTAMP()) = 1
            ) t JOIN oauth_clients c ON c.client_id = t.client_id
            JOIN oauth_codes g ON g.family = t.family AND g.user_id = t.user_id AND g.client_id = t.client_id AND g.status = 'used'
            ORDER BY t.connected_at DESC
            SQL);
        $query->execute([$userId]);
        $apps = [];
        $catalog = Scopes::allowed($userId, Scopes::ALL);
        foreach ($query as $row) {
            $granted = array_values(array_intersect($catalog, explode(' ', $row['scope'])));
            $redirects = json_decode($row['redirect_uris'], true, 8, JSON_THROW_ON_ERROR);
            $apps[] = [
                'family' => $row['family'],
                'client_name' => $row['client_name'],
                'client_host' => parse_url($redirects[0], PHP_URL_HOST),
                'available' => $catalog,
                'granted' => $granted,
                'scopes' => array_values(array_diff($granted, explode(' ', $row['disabled_scopes']))),
                'connected_at' => self::iso($row['connected_at']),
                'last_used_at' => self::iso($row['last_used_at']),
            ];
        }

        return $apps;
    }

    /** @param ?int $actorId wer schaltet, falls nicht das Konto der Verbindung selbst */
    public function setPermission(int $userId, string $family, string $scope, bool $enabled, ?int $actorId = null): void
    {
        if (!preg_match('/^[0-9a-f]{32}$/D', $family)) {
            throw new ApiException(404, 'Verbindung nicht gefunden');
        }
        $this->pdo->beginTransaction();
        try {
            $query = $this->pdo->prepare(
                "SELECT g.id, g.client_id, g.disabled_scopes, t.scope
                 FROM oauth_codes g JOIN mcp_tokens t
                 ON t.family = g.family AND t.user_id = g.user_id AND t.client_id = g.client_id
                 WHERE g.user_id = ? AND g.family = ? AND g.status = 'used'
                 AND t.kind IN ('access', 'refresh') AND t.revoked = 0 AND t.expires_at > UTC_TIMESTAMP() FOR UPDATE",
            );
            $query->execute([$userId, $family]);
            $rows = $query->fetchAll();
            if (!$rows) {
                throw new ApiException(404, 'Verbindung nicht gefunden');
            }
            $issued = explode(' ', implode(' ', array_column($rows, 'scope')));
            if (!in_array($scope, $issued, true) || !Scopes::allowed($userId, [$scope])) {
                throw new ApiException(422, 'Dieses Recht wurde nicht erteilt.');
            }
            $grant = $rows[0];
            $disabled = array_diff(explode(' ', $grant['disabled_scopes']), ['', $scope]);
            if (!$enabled) {
                $disabled[] = $scope;
            }
            $this->pdo->prepare('UPDATE oauth_codes SET disabled_scopes = ? WHERE id = ? AND user_id = ?')
                ->execute([implode(' ', $disabled), $grant['id'], $userId]);
            $this->audit($userId, $actorId, $enabled ? 'oauth.enable' : 'oauth.disable', 'family:' . $family, $scope);
            $this->pdo->commit();
        } catch (Throwable $failure) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $failure;
        }
    }

    private static function iso(?string $date): ?string
    {
        return $date === null ? null : str_replace(' ', 'T', $date) . 'Z';
    }

    private function audit(int $userId, ?int $actorId, string $action, string $target, ?string $reason = null): void
    {
        $actor = $actorId ?? $userId;
        if ($actor !== $userId) {
            $target .= ' account:' . $userId;
        }
        (new Audit($this->pdo))->record($actor, $action, $target, $reason);
    }

    public function disconnect(int $userId, string $family, ?int $actorId = null): bool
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
            $this->audit($userId, $actorId, 'oauth.disconnect', 'client:' . $client);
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
