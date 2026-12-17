<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Database\Connection;
use App\Exceptions\ApiException;
use App\Http\JsonResponse;
use App\OAuth\Connections;

final readonly class AccountController
{
    private Connections $connections;

    public function __construct(private array $user)
    {
        header('Cache-Control: private, no-store');
        $this->connections = new Connections(Connection::pdo());
    }

    public function apps(): array
    {
        return ['apps' => $this->connections->list((int) $this->user['id'])];
    }

    public function disconnect(string $family): never
    {
        if (!$this->connections->disconnect((int) $this->user['id'], $family)) {
            throw new ApiException(404, 'Verbindung nicht gefunden');
        }
        JsonResponse::noContent();
    }
}
