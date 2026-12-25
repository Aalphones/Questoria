<?php

declare(strict_types=1);

namespace App\OAuth;

use App\Auth\McpAuth;
use App\Auth\Scopes;
use PDO;
use Throwable;

final readonly class GrantService
{
    private const ACCESS_SECONDS = 3600;
    private const REFRESH_SECONDS = 5184000;
    /** Chat und geplanter Lauf erneuern gleichzeitig. So lange darf ein eingelöstes Refresh-Token noch einmal kommen. */
    private const GRACE_SECONDS = 30;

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
            $scope = implode(' ', Scopes::allowed((int) $grant['user_id'], explode(' ', $grant['scope'])));
            if (!$scope) {
                throw new OAuthError('invalid_scope', 'Freigabe erloschen.');
            }
            $auth = new McpAuth($this->pdo);
            // Die Tokens tragen die volle Zustimmung, sonst bliebe ein nur vorübergehend abgeschaltetes Recht nach der
            // Erneuerung verloren. Was davon gerade gilt, prüft jede Anfrage neu.
            $result = [
                'access_token' => $auth->issue($grant, 'access', $grant['scope'], self::ACCESS_SECONDS),
                'token_type' => 'Bearer', 'expires_in' => self::ACCESS_SECONDS, 'scope' => $scope,
                'refresh_token' => $auth->issue($grant, 'refresh', $grant['scope'], self::REFRESH_SECONDS),
            ];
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
            "SELECT t.*, t.expires_at > UTC_TIMESTAMP() AS not_expired, c.resource FROM mcp_tokens t JOIN oauth_codes c
             ON c.family = t.family AND c.user_id = t.user_id AND c.client_id = t.client_id AND c.status = 'used'
             WHERE t.token_hash = ? AND t.kind = 'refresh' FOR UPDATE",
        );
        $query->execute([hash('sha256', $form['refresh_token'] ?? '')]);
        $row = $query->fetch();
        if (!$row || $row['client_id'] !== ($form['client_id'] ?? null) || (!$row['revoked'] && !$row['not_expired'])) {
            throw new OAuthError('invalid_grant', 'Verbindung abgelaufen.');
        }
        if (!$row['revoked']) {
            $this->pdo->prepare(
                'UPDATE mcp_tokens SET revoked = 1, expires_at = LEAST(expires_at, UTC_TIMESTAMP() + INTERVAL ? SECOND)
                 WHERE token_hash = ?',
            )->execute([self::GRACE_SECONDS, $row['token_hash']]);
        } elseif (!$this->revokeSuccessor($row['token_hash'])) {
            $this->rejectReuse($row);
        }
        if (isset($form['scope'])) {
            $requested = array_diff(explode(' ', $form['scope']), ['offline_access']);
            if (array_diff($requested, explode(' ', $row['scope']))) {
                throw new OAuthError('invalid_scope', 'Rechte dürfen nicht erweitert werden.');
            }
            $row['scope'] = implode(' ', $requested);
        }

        return $row;
    }

    /**
     * Widerruft den Nachfolger eines gerade erst eingelösten Refresh-Tokens, damit genau ein Zweig bleibt.
     *
     * Ohne gültigen Nachfolger wurde die Verbindung getrennt oder gesperrt; ein widerrufenes Token mit langer
     * Restlaufzeit wurde nicht eingelöst. Beides ergibt false. Die Frist prüft erst diese Anweisung, weil die
     * Abfrage davor auf die Zeilensperre warten kann und dann noch die Uhrzeit vor dem Warten kennt.
     */
    private function revokeSuccessor(string $usedHash): bool
    {
        $revoke = $this->pdo->prepare(
            "UPDATE mcp_tokens successor JOIN mcp_tokens used ON used.family = successor.family
             SET successor.revoked = 1
             WHERE used.token_hash = ? AND used.expires_at > UTC_TIMESTAMP()
             AND used.expires_at <= UTC_TIMESTAMP() + INTERVAL ? SECOND
             AND successor.kind = 'refresh' AND successor.revoked = 0 AND successor.expires_at > UTC_TIMESTAMP()",
        );
        $revoke->execute([$usedHash, self::GRACE_SECONDS]);

        return $revoke->rowCount() > 0;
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
