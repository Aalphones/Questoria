<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Database\Connection;

/** Wiederholungsschutz für Owner-Aktionen an einer Welt (Veröffentlichen, Zurückrollen, Teilen). */
final class OwnerRequests
{
    // Die Welt ist bereits gesperrt. Wiederholungen dürfen auch nach einem weiteren Wechsel nichts umstellen.
    public static function once(int $user, string $world, string $key, array $input, callable $action): array
    {
        if (trim($key) === '' || strlen($key) > 255) {
            throw new DraftError('invalid_key', '/idempotency_key');
        }
        $db = Connection::pdo();
        $request = [$user, $world, $key];
        $hash = hash('sha256', json_encode($input, JSON_THROW_ON_ERROR), true);
        $previous = $db->prepare(
            'SELECT request_hash, response FROM release_requests WHERE user_id = ? AND world_id = ? AND idempotency_key = ?',
        );
        $previous->execute($request);
        $row = $previous->fetch();
        if ($row) {
            if ($row['request_hash'] !== $hash) {
                throw new DraftError('key_reused', '/idempotency_key');
            }
            return json_decode($row['response'], true, flags: JSON_THROW_ON_ERROR);
        }
        $result = $action();
        $db->prepare(
            'INSERT INTO release_requests (user_id, world_id, idempotency_key, request_hash, response) VALUES (?, ?, ?, ?, ?)',
        )->execute([...$request, $hash, json_encode($result, JSON_THROW_ON_ERROR)]);
        return $result;
    }
}
