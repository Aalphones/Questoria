<?php

declare(strict_types=1);

namespace App\Validators;

use App\Exceptions\ApiException;
use Respect\Validation\Validator;

final class LoginValidator
{
    public function validate(array $requestBody): array
    {
        $login = $requestBody['login'] ?? $requestBody['email'] ?? null;
        $password = $requestBody['password'] ?? null;
        if (!Validator::stringType()->length(1, 255)->validate($login) || trim($login) === ''
            || !is_string($password) || $password === '') {
            throw new ApiException(422, 'Name oder E-Mail und Passwort angeben');
        }
        return ['login' => trim($login), 'password' => $password];
    }
}
