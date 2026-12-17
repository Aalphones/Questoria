<?php

declare(strict_types=1);

namespace App\Auth;

use PDO;

final readonly class Audit
{
    public function __construct(private PDO $pdo)
    {
    }

    public function record(?int $userId, string $action, string $target): void
    {
        $this->pdo->prepare('INSERT INTO audit_log (user_id, action, target) VALUES (?, ?, ?)')
            ->execute([$userId, $action, $target]);
    }
}
