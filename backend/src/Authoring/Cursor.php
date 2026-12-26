<?php

declare(strict_types=1);

namespace App\Authoring;

/** Blättermarke aus der letzten 32-stelligen ID und einer Prüfsumme, die sie an Konto und Filter bindet. */
final class Cursor
{
    private const ID_LENGTH = 32;

    public static function encode(array $binding, string $id): string
    {
        return $id . hash('sha256', json_encode($binding, JSON_THROW_ON_ERROR) . $id);
    }

    public static function decode(array $binding, string $cursor): string
    {
        $id = substr($cursor, 0, self::ID_LENGTH);
        if (!hash_equals(self::encode($binding, $id), $cursor)) {
            throw new DraftError('invalid_cursor', '/cursor');
        }
        return $id;
    }
}
