<?php

declare(strict_types=1);

namespace App\OAuth;

use App\Auth\McpAuth;
use App\Auth\Scopes;
use PDO;
use Throwable;

final readonly class GrantService
{
    public function __construct(private PDO $pdo)
    {
    }

    public function exchange(array $form): array
    {
        $this->pdo->beginTransaction();
        try {
            $grant = match ($form['grant_type'] ?? '') {
                'authorization_code' => $this->exchangeCode($form),
                'refresh_token' => $this->rotate($form),
                default => throw new OAuthError('unsupported_grant_type', 'Unbekannter Grant.'),
            };
            if ($grant['resource'] !== rtrim($_ENV['MCP_ISSUER'], '/') . '/mcp') {
                throw new OAuthError('invalid_target', 'Falsche MCP-Ressource.');
            }
            $requested = explode(' ', $grant['scope']);
            $scope = implode(' ', Scopes::allowed((int) $grant['user_id'], $requested));
            if (!$scope) {
                throw new OAuthError('invalid_scope', 'Freigabe erloschen.');
            }
            $auth = new McpAuth($this->pdo);
            $result = [
                'access_token' => $auth->issue($grant, 'access', $scope, 3600),
                'token_type' => 'Bearer', 'expires_in' => 3600, 'scope' => $scope,
            ];
            if (in_array('offline_access', $requested, true)) {
                $result['refresh_token'] = $auth->issue($grant, 'refresh', $scope . ' offline_access', 2592000);
            }
            $this->pdo->commit();

            return $result;
        } catch (Throwable $failure) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $failure;
        }
    }

    private function exchangeCode(array $form): array
    {
        $repository = new OAuthRepository($this->pdo);
        $row = $repository->findByCodeHash(hash('sha256', $form['code'] ?? ''));
        $verifier = $form['code_verifier'] ?? '';
        $challenge = rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '=');
        if (!$row || $row['client_id'] !== ($form['client_id'] ?? null)
            || $row['redirect_uri'] !== ($form['redirect_uri'] ?? null)
            || !preg_match('/^[A-Za-z0-9._~-]{43,128}$/D', $verifier)
            || !hash_equals($row['challenge'], $challenge)) {
            throw new OAuthError('invalid_grant', 'Code oder Client ungültig.');
        }
        if (!$repository->transition((int) $row['id'], OAuthRepository::STATUS_APPROVED, OAuthRepository::STATUS_USED)) {
            $this->rejectReuse($row);
        }

        return $row;
    }

    private function rotate(array $form): array
    {
        $query = $this->pdo->prepare(
            "SELECT t.*, c.resource, c.disabled_scopes FROM mcp_tokens t JOIN oauth_codes c
             ON c.family = t.family AND c.user_id = t.user_id AND c.client_id = t.client_id AND c.status = 'used'
             WHERE t.token_hash = ? AND t.kind = 'refresh' AND t.expires_at > UTC_TIMESTAMP() FOR UPDATE",
        );
        $query->execute([hash('sha256', $form['refresh_token'] ?? '')]);
        $row = $query->fetch();
        if (!$row || $row['client_id'] !== ($form['client_id'] ?? null)) {
            throw new OAuthError('invalid_grant', 'Verbindung abgelaufen.');
        }
        if ($row['revoked']) {
            $this->rejectReuse($row);
        }
        if (in_array('offline_access', explode(' ', $row['disabled_scopes']), true)) {
            throw new OAuthError('invalid_grant', 'Verlängerung im Profil deaktiviert.');
        }
        if (isset($form['scope'])) {
            if (array_diff(explode(' ', $form['scope']), explode(' ', $row['scope']))) {
                throw new OAuthError('invalid_scope', 'Rechte dürfen nicht erweitert werden.');
            }
            $row['scope'] = $form['scope'] . ' offline_access';
        }
        $this->pdo->prepare('UPDATE mcp_tokens SET revoked = 1 WHERE token_hash = ?')->execute([$row['token_hash']]);

        return $row;
    }

    private function rejectReuse(array $row): never
    {
        $this->pdo->prepare('UPDATE mcp_tokens SET revoked = 1 WHERE family = ?')->execute([$row['family']]);
        $this->pdo->commit();
        throw new OAuthError('invalid_grant', 'Verbindung abgelaufen oder bereits verwendet.');
    }

    public function revoke(array $form): array
    {
        $query = $this->pdo->prepare("SELECT family, client_id FROM mcp_tokens WHERE token_hash = ? AND kind <> 'upload'");
        $query->execute([hash('sha256', $form['token'] ?? '')]);
        $row = $query->fetch();
        if ($row && ($form['client_id'] ?? $row['client_id']) === $row['client_id']) {
            $this->pdo->prepare('UPDATE mcp_tokens SET revoked = 1 WHERE family = ?')->execute([$row['family']]);
        }

        return [];
    }
}
