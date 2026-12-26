<?php

declare(strict_types=1);

namespace App\Accounts;

use App\Auth\Audit;
use App\Auth\Scopes;
use App\Database\Connection;
use App\Development\Proposals;
use App\Documents\ConceptFiles;
use App\Exceptions\ApiException;
use App\Repositories\ProfileRepository;
use App\Repositories\UserRepository;
use App\Services\AvatarStorage;
use App\Validators\CreateUserValidator;
use App\Validators\ProfileValidator;

/** Kontenverwaltung durch Betreiber samt Schutz der Betreiberkonten. */
final readonly class UserAdmin
{
    private UserRepository $users;
    private ProfileRepository $profiles;
    private CreateUserValidator $validator;
    private Audit $audit;

    public function __construct(private int $operator)
    {
        $this->users = new UserRepository();
        $this->profiles = new ProfileRepository();
        $this->validator = new CreateUserValidator();
        $this->audit = new Audit(Connection::pdo());
    }

    public function requireOperator(): void
    {
        if (!Scopes::isOperator($this->operator)) {
            throw new ApiException(404, 'Nicht gefunden');
        }
    }

    public function list(): array
    {
        $this->requireOperator();
        return $this->users->managedUsers();
    }

    /** Ein Konto samt den Rechten, die es gerade wirklich hat. */
    public function get(int $target): array
    {
        $this->requireOperator();
        $user = $this->users->managedUsers($target)[0] ?? throw new ApiException(404, 'Nutzer nicht gefunden');
        return $user + ['effective_scopes' => Scopes::allowed($target, Scopes::ALL)];
    }

    public function create(array $input): array
    {
        $this->requireOperator();
        $data = $this->validator->validate($input);
        return $this->users->transaction(function () use ($data) {
            $id = $this->users->createAccount($data);
            $this->audit->record($this->operator, 'user.create', (string) $id, $data['role']);
            if ($data['disabled_scopes'] !== '') {
                $this->audit->record($this->operator, 'user.scopes', (string) $id, $data['disabled_scopes']);
            }
            return $this->users->managedUsers($id)[0];
        });
    }

    /** Ändert nur die mitgeschickten Felder. */
    public function update(int $target, array $input): array
    {
        $this->requireOperator();
        [$user, $previous] = $this->users->transaction(function () use ($target, $input) {
            $account = $this->users->lock($target);
            $fields = [];
            if (array_key_exists('username', $input)) {
                $fields['username'] = $this->validator->username($input['username']);
            }
            if (array_key_exists('email', $input)) {
                $fields['email'] = $this->validator->email($input['email']);
            }
            if (array_key_exists('blocked', $input)) {
                if (!is_bool($input['blocked'])) {
                    throw new ApiException(422, 'Ungültiger Sperrstatus');
                }
                $fields['blocked'] = $input['blocked'];
            }
            if (array_key_exists('role', $input)) {
                $fields['role'] = $this->validator->role($input['role']);
            }
            if (array_key_exists('disabled_scopes', $input)) {
                $fields['disabled_scopes'] = $this->validator->disabledScopes($input['disabled_scopes']);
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
                array_intersect_key($input, ['display_name' => true, 'avatar' => true]),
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
        return $user;
    }

    public function password(int $target, mixed $input): void
    {
        $this->requireOperator();
        $password = $this->validator->password($input);
        $this->users->transaction(function () use ($target, $password) {
            $this->users->lock($target);
            $this->users->update($target, ['password_hash' => password_hash($password, PASSWORD_DEFAULT)]);
            $this->users->endAccess($target);
            $this->audit->record($this->operator, 'user.password', (string) $target);
        });
    }

    /** @param ?string $confirmName Anmeldename als Bestätigung, null ohne Prüfung (der Browser fragt selbst nach) */
    public function delete(int $target, ?string $confirmName = null): void
    {
        $this->requireOperator();
        [$avatars, $conceptFiles] = $this->users->transaction(function () use ($target, $confirmName) {
            $account = $this->users->lock($target);
            if (Scopes::isOperator($target)) {
                throw new ApiException(409, 'Betreiber können nicht gelöscht werden');
            }
            if ($confirmName !== null && $confirmName !== $account['username']) {
                throw new ApiException(422, 'confirm_name muss dem Anmeldenamen des Kontos entsprechen');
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
    }
}
