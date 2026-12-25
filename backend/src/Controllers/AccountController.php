<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Database\Connection;
use App\Exceptions\ApiException;
use App\Http\JsonResponse;
use App\Http\RequestBody;
use App\Http\SessionCookie;
use App\OAuth\Connections;
use App\Repositories\UserRepository;
use App\Services\AuthService;
use App\Validators\CreateUserValidator;

final readonly class AccountController
{
    private Connections $connections;

    public function __construct(private array $user)
    {
        header('Cache-Control: private, no-store');
        $this->connections = new Connections(Connection::pdo());
    }

    public function update(): array
    {
        $body = RequestBody::json();
        if (!array_key_exists('email', $body)) {
            throw new ApiException(422, 'E-Mail-Adresse fehlt');
        }
        $email = (new CreateUserValidator())->email($body['email']);
        $users = new UserRepository();
        $user = $users->transaction(function () use ($users, $body, $email) {
            $row = $this->verifyPassword($users, $body);
            $users->update($row['id'], ['email' => $email]);
            $row['email'] = $email;
            return (new AuthService())->publicUser($row);
        });
        return ['user' => $user];
    }

    public function password(): never
    {
        $body = RequestBody::json();
        $password = (new CreateUserValidator())->password($body['new_password'] ?? null);
        $users = new UserRepository();
        $token = $users->transaction(function () use ($users, $body, $password) {
            $id = (int) $this->verifyPassword($users, $body)['id'];
            $users->update($id, ['password_hash' => password_hash($password, PASSWORD_DEFAULT)]);
            return (new AuthService())->issue($id, $users->endSessions($id));
        });
        SessionCookie::issue($token);
        JsonResponse::noContent();
    }

    private function verifyPassword(UserRepository $users, array $body): array
    {
        $row = $users->lock((int) $this->user['id']);
        $password = $body['current_password'] ?? null;
        if (!is_string($password) || !password_verify($password, $row['password_hash'])) {
            throw new ApiException(422, 'Das aktuelle Passwort stimmt nicht');
        }
        return $row;
    }

    public function apps(): array
    {
        return ['apps' => $this->connections->list((int) $this->user['id'])];
    }

    public function permission(string $family): array
    {
        $body = RequestBody::json();
        if (!is_string($body['scope'] ?? null) || !is_bool($body['enabled'] ?? null)) {
            throw new ApiException(422, 'Recht und gewünschter Zustand fehlen');
        }
        $this->connections->setPermission((int) $this->user['id'], $family, $body['scope'], $body['enabled']);
        return $this->apps();
    }

    public function disconnect(string $family): never
    {
        if (!$this->connections->disconnect((int) $this->user['id'], $family)) {
            throw new ApiException(404, 'Verbindung nicht gefunden');
        }
        JsonResponse::noContent();
    }
}
