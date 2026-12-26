<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth\Audit;
use App\Auth\Scopes;
use App\Database\Connection;
use App\Development\Proposals;
use App\Documents\ConceptFiles;
use App\Exceptions\ApiException;
use App\Http\JsonResponse;
use App\Http\RequestBody;
use App\Repositories\ProfileRepository;
use App\Repositories\UserRepository;
use App\Services\AvatarStorage;
use App\Validators\CreateUserValidator;
use App\Validators\ProfileValidator;

final readonly class UserAdminController
{
    private int $operator;
    private UserRepository $users;
    private ProfileRepository $profiles;
    private CreateUserValidator $validator;
    private Audit $audit;

    public function __construct(array $user)
    {
        $this->operator = (int) $user['id'];
        $this->users = new UserRepository();
        $this->profiles = new ProfileRepository();
        $this->validator = new CreateUserValidator();
        $this->audit = new Audit(Connection::pdo());
    }

    private function requireOperator(): void
    {
        if (!Scopes::isOperator($this->operator)) {
            throw new ApiException(404, 'Nicht gefunden');
        }
    }

    public function index(): array
    {
        $this->requireOperator();
        return ['users' => $this->users->managedUsers(), 'author_scopes' => Scopes::author()];
    }

    public function create(): never
    {
        $this->requireOperator();
        $data = $this->validator->validate(RequestBody::json());
        $user = $this->users->transaction(function () use ($data) {
            $id = $this->users->createAccount($data);
            $this->audit->record($this->operator, 'user.create', (string) $id, $data['role']);
            if ($data['disabled_scopes'] !== '') {
                $this->audit->record($this->operator, 'user.scopes', (string) $id, $data['disabled_scopes']);
            }
            return $this->users->managedUsers($id)[0];
        });
        JsonResponse::send(201, ['user' => $user]);
    }

    public function update(string $id): array
    {
        $this->requireOperator();
        $target = (int) $id;
        $body = RequestBody::json();
        [$user, $previous] = $this->users->transaction(function () use ($target, $body) {
            $account = $this->users->lock($target);
            $fields = [];
            if (array_key_exists('username', $body)) {
                $fields['username'] = $this->validator->username($body['username']);
            }
            if (array_key_exists('email', $body)) {
                $fields['email'] = $this->validator->email($body['email']);
            }
            if (array_key_exists('blocked', $body)) {
                if (!is_bool($body['blocked'])) {
                    throw new ApiException(422, 'Ungültiger Sperrstatus');
                }
                $fields['blocked'] = $body['blocked'];
            }
            if (array_key_exists('role', $body)) {
                $fields['role'] = $this->validator->role($body['role']);
            }
            if (array_key_exists('disabled_scopes', $body)) {
                $fields['disabled_scopes'] = $this->validator->disabledScopes($body['disabled_scopes']);
            }
            if (Scopes::isOperator($target) && (isset($fields['role']) || isset($fields['disabled_scopes']))) {
                throw new ApiException(409, 'Rolle und Rechte von Betreibern stehen fest');
            }
            if (Scopes::isOperator($target) && (($fields['blocked'] ?? false)
                || ($fields['username'] ?? $account['username']) !== $account['username'])) {
                throw new ApiException(409, 'Betreiber können nicht gesperrt oder umbenannt werden');
            }
            $profile = $this->profiles->primary($account);
            $changes = (new ProfileValidator())->validateUpdate(
                array_intersect_key($body, ['display_name' => true, 'avatar' => true]),
                $profile['avatar'],
            );
            $this->users->update($target, $fields);
            $this->profiles->update((int) $profile['id'], $target, $changes);
            if (isset($fields['blocked']) && $fields['blocked'] !== ($account['blocked_at'] !== null)) {
                if ($fields['blocked']) {
                    $this->users->endAccess($target);
                }
                $this->audit->record($this->operator, $fields['blocked'] ? 'user.block' : 'user.unblock', (string) $target);
            }
            foreach (['role' => 'user.role', 'disabled_scopes' => 'user.scopes'] as $field => $action) {
                if (isset($fields[$field]) && $fields[$field] !== $account[$field]) {
                    $this->audit->record($this->operator, $action, (string) $target, $fields[$field]);
                }
            }
            if ($changes || isset($fields['username']) || array_key_exists('email', $fields)) {
                $this->audit->record($this->operator, 'user.update', (string) $target);
            }
            return [$this->users->managedUsers($target)[0], $profile['avatar']];
        });
        if ($previous !== $user['avatar']) {
            AvatarStorage::remove($previous);
        }
        return ['user' => $user];
    }

    public function password(string $id): never
    {
        $this->requireOperator();
        $target = (int) $id;
        $password = $this->validator->password(RequestBody::json()['new_password'] ?? null);
        $this->users->transaction(function () use ($target, $password) {
            $this->users->lock($target);
            $this->users->update($target, ['password_hash' => password_hash($password, PASSWORD_DEFAULT)]);
            $this->users->endAccess($target);
            $this->audit->record($this->operator, 'user.password', (string) $target);
        });
        JsonResponse::noContent();
    }

    public function delete(string $id): never
    {
        $this->requireOperator();
        $target = (int) $id;
        [$avatars, $conceptFiles] = $this->users->transaction(function () use ($target) {
            $this->users->lock($target);
            if (Scopes::isOperator($target)) {
                throw new ApiException(409, 'Betreiber können nicht gelöscht werden');
            }
            $avatars = $this->profiles->avatars($target);
            $conceptFiles = ConceptFiles::ownedBy($target);
            (new Proposals($this->operator))->cancelOwnedBy($target);
            $this->users->delete($target);
            $this->audit->record($this->operator, 'user.delete', (string) $target);
            return [$avatars, $conceptFiles];
        });
        foreach ($avatars as $avatar) {
            AvatarStorage::remove($avatar);
        }
        ConceptFiles::remove($conceptFiles);
        JsonResponse::noContent();
    }
}
