<?php

declare(strict_types=1);

namespace App\OAuth;

use PDO;

final class OAuthRepository
{
    public const STATUS_PENDING = 'pending';
    public const STATUS_APPROVED = 'approved';
    public const STATUS_DENIED = 'denied';
    public const STATUS_USED = 'used';

    public function __construct(private readonly PDO $pdo)
    {
    }

    public function bindUser(array $row, int $user, string $requestId): void
    {
        $statement = $this->pdo->prepare(
            'UPDATE oauth_codes SET user_id = ?, request_id = ?
             WHERE id = ? AND request_id = ? AND user_id IS NULL AND status = ? AND expires_at > UTC_TIMESTAMP()',
        );
        $statement->execute([$user, $requestId, $row['id'], $row['request_id'], self::STATUS_PENDING]);
        if ($statement->rowCount() !== 1) {
            throw new OAuthError('invalid_request', 'Anfrage ungültig oder abgelaufen.');
        }
    }

    public function insertRequest(array $fields): void
    {
        $statement = $this->pdo->prepare(
            'INSERT INTO oauth_codes (request_id, client_id, redirect_uri, challenge, scope, resource, state, status, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP() + INTERVAL ? SECOND, UTC_TIMESTAMP())'
        );
        $statement->execute([
            $fields['request_id'],
            $fields['client_id'],
            $fields['redirect_uri'],
            $fields['challenge'],
            $fields['scope'],
            $fields['resource'],
            $fields['state'],
            self::STATUS_PENDING,
            $fields['expires_seconds'],
        ]);
    }

    /** @return array<string, mixed>|null */
    public function findRequest(string $requestId): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT *, (expires_at > UTC_TIMESTAMP()) AS not_expired, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), expires_at) AS seconds_left
             FROM oauth_codes WHERE request_id = ?'
        );
        $statement->execute([$requestId]);
        $row = $statement->fetch();

        return $row === false ? null : $row;
    }

    /** @return array<string, mixed>|null */
    public function findByCodeHash(string $codeHash): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT *, (expires_at > UTC_TIMESTAMP()) AS not_expired FROM oauth_codes WHERE code_hash = ?'
        );
        $statement->execute([$codeHash]);
        $row = $statement->fetch();

        return $row === false ? null : $row;
    }

    /**
     * Setzt den Status nur, wenn die Zeile noch `$fromStatus` hat (kein Doppel-Einlösen). Ein Code erneuert die Frist;
     * `$scope` ersetzt die angefragten Scopes durch die erteilten, `$userId` hält fest, wer zugestimmt hat.
     *
     * @return bool true, wenn genau diese Anfrage gewechselt hat
     */
    public function transition(
        int $id,
        string $fromStatus,
        string $toStatus,
        ?string $codeHash = null,
        ?string $family = null,
        ?int $expiresSeconds = null,
        ?string $scope = null,
        ?int $userId = null
    ): bool {
        $statement = $this->pdo->prepare(
            'UPDATE oauth_codes
             SET status = ?, code_hash = COALESCE(?, code_hash), family = COALESCE(?, family), scope = COALESCE(?, scope),
                 user_id = COALESCE(?, user_id),
                 expires_at = IF(? IS NULL, expires_at, UTC_TIMESTAMP() + INTERVAL ? SECOND)
             WHERE id = ? AND status = ? AND expires_at > UTC_TIMESTAMP()'
        );
        $statement->execute([$toStatus, $codeHash, $family, $scope, $userId, $expiresSeconds, $expiresSeconds, $id, $fromStatus]);

        return $statement->rowCount() === 1;
    }

    /** Räumt Zeilen auf, die seit mehr als einem Tag abgelaufen sind. */
    public function deleteStale(): void
    {
        // Aktive Tokenfamilien brauchen die Ressourcenbindung auch nach Ablauf des Codes.
        $this->pdo->exec(
            'DELETE FROM oauth_codes WHERE expires_at < UTC_TIMESTAMP() - INTERVAL 1 DAY
             AND NOT EXISTS (SELECT 1 FROM mcp_tokens t WHERE t.family = oauth_codes.family
             AND t.revoked = 0 AND t.expires_at > UTC_TIMESTAMP())',
        );
    }
}
