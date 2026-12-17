<?php

declare(strict_types=1);

namespace App\Auth;

use PDO;

final readonly class Audit
{
    public function __construct(private PDO $pdo)
    {
    }

    public function record(?int $userId, string $action, string $target, ?string $reason = null): void
    {
        $this->pdo->prepare('INSERT INTO audit_log (user_id, action, target, reason) VALUES (?, ?, ?, ?)')
            ->execute([$userId, $action, $target, $reason]);
    }
}
