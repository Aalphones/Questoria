<?php

declare(strict_types=1);

namespace App\Validators;

use App\Auth\Scopes;
use App\Exceptions\ApiException;
use Respect\Validation\Validator;

final class CreateUserValidator
{
    public function validate(array $body): array
    {
        $username = $this->username($body['username'] ?? null);
        $display = (new ProfileValidator())->validateUpdate([
            'display_name' => array_key_exists('display_name', $body) ? $body['display_name'] : $username,
        ]);
        return [
            'username' => $username,
            'display_name' => $display['display_name'],
            'email' => $this->email($body['email'] ?? null),
            'password' => $this->password($body['password'] ?? null),
            'role' => $this->role($body['role'] ?? Scopes::PLAYER),
            'disabled_scopes' => $this->disabledScopes($body['disabled_scopes'] ?? []),
        ];
    }

    public function username(mixed $value): string
    {
        if (!Validator::stringType()->length(2, 50)->validate($value) || preg_match('/^\s|\s$|[@\p{Cc}]/u', $value)) {
            throw new ApiException(422, 'Anmeldename mit 2 bis 50 Zeichen, ohne @ und ohne Leerzeichen am Rand angeben');
        }
        return $value;
    }

    public function email(mixed $value): ?string
    {
        if ($value !== null && !Validator::stringType()->length(1, 255)->email()->validate($value)) {
            throw new ApiException(422, 'Gültige E-Mail-Adresse angeben');
        }
        return $value;
    }

    public function password(mixed $value): string
    {
        if (!Validator::stringType()->length(8, null)->validate($value) || str_contains($value, "\0")) {
            throw new ApiException(422, 'Das Passwort braucht mindestens 8 Zeichen');
        }
        return $value;
    }

    public function role(mixed $value): string
    {
        if (!in_array($value, [Scopes::AUTHOR, Scopes::PLAYER], true)) {
            throw new ApiException(422, 'Als Rolle geht nur Autor oder Spieler');
        }
        return $value;
    }

    /** @return string Abgeschaltete Rechte in fester Reihenfolge, getrennt durch Leerzeichen wie in der Datenbank */
    public function disabledScopes(mixed $value): string
    {
        if (!is_array($value) || array_filter($value, fn (mixed $scope): bool => !in_array($scope, Scopes::author(), true))) {
            throw new ApiException(422, 'Abschalten lassen sich nur Rechte der Rolle Autor');
        }
        return implode(' ', array_intersect(Scopes::author(), $value));
    }
}
