<?php

declare(strict_types=1);

namespace App\Validators;

use App\Exceptions\ApiException;
use Respect\Validation\Exceptions\ValidationException;
use Respect\Validation\Validator;

final class ProfileValidator
{
    private const MAXIMUM_DISPLAY_NAME_LENGTH = 50;

    private const AVATARS = [
        'ladybug.png',
        'bloom.png',
        'einhorn.png',
        'gabby.png',
        'avatar_drache.png',
        'avatar_fuchs.png',
        'avatar_eule.png',
        'avatar_katze.png',
        'avatar_roboter.png',
        'avatar_astronautin.png',
        'avatar_pirat.png',
        'avatar_meerjungfrau.png',
    ];

    /**
     * PATCH erlaubt eine Teilmenge — nur Felder pruefen, die tatsaechlich
     * mitgeschickt wurden. Ein leerer Body ist gueltig (kein-op).
     *
     * @return array<string, string|null>
     */
    public function validateUpdate(array $requestBody, ?string $currentAvatar = null): array
    {
        $rules = Validator::allOf();

        if (array_key_exists('display_name', $requestBody)) {
            $rules = $rules->key(
                'display_name',
                Validator::stringType()->length(1, self::MAXIMUM_DISPLAY_NAME_LENGTH),
            );
        }

        $avatar = $requestBody['avatar'] ?? null;
        if ($avatar !== null && $avatar !== $currentAvatar && !in_array($avatar, self::AVATARS, true)) {
            throw new ApiException(422, 'Bitte ein Bild aus der Auswahl verwenden oder ein eigenes hochladen');
        }

        if (array_key_exists('selected_theme', $requestBody)) {
            $rules = $rules->key('selected_theme', Validator::optional(Validator::stringType()->length(1, 100)));
        }

        if (array_key_exists('selected_level', $requestBody)) {
            $rules = $rules->key('selected_level', Validator::optional(Validator::stringType()->length(1, 50)));
        }

        try {
            $rules->assert($requestBody);
        } catch (ValidationException $failure) {
            throw new ApiException(422, 'Mindestens eines der Felder hat nicht das erwartete Format', $failure);
        }

        $fields = [];

        foreach (['display_name', 'avatar', 'selected_theme', 'selected_level'] as $column) {
            if (array_key_exists($column, $requestBody)) {
                $value = $requestBody[$column];
                $fields[$column] = $value === null ? null : (string) $value;
            }
        }

        return $fields;
    }
}
