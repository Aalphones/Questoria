<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Accounts\UserAdmin;
use App\Auth\Scopes;
use App\Http\JsonResponse;
use App\Http\RequestBody;

final readonly class UserAdminController
{
    private UserAdmin $admin;

    public function __construct(array $user)
    {
        $this->admin = new UserAdmin((int) $user['id']);
    }

    public function index(): array
    {
        return ['users' => $this->admin->list(), 'author_scopes' => Scopes::author()];
    }

    public function create(): never
    {
        // Vor dem Lesen der Eingabe, damit Nichtbetreiber immer 404 erhalten.
        $this->admin->requireOperator();
        JsonResponse::send(201, ['user' => $this->admin->create(RequestBody::json())]);
    }

    public function update(string $id): array
    {
        $this->admin->requireOperator();
        return ['user' => $this->admin->update((int) $id, RequestBody::json())];
    }

    public function password(string $id): never
    {
        $this->admin->requireOperator();
        $this->admin->password((int) $id, RequestBody::json()['new_password'] ?? null);
        JsonResponse::noContent();
    }

    public function delete(string $id): never
    {
        $this->admin->delete((int) $id);
        JsonResponse::noContent();
    }
}
