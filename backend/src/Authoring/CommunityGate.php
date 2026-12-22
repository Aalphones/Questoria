<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Database\Connection;
use PDOStatement;

/**
 * Community-Welten nehmen nur Releases mit Basisvertrag auf (ADR-041). Geprüft wird immer das tatsächliche
 * Paket unter der Weltsperre des Aufrufers: beim Umschalten der Sichtbarkeit, beim Veröffentlichen und beim
 * Rückruf. Releases, die schon für die Community aktiv waren, bleiben ohne Vertrag auslieferbar und per
 * Rückruf wieder aktivierbar. Ohne diesen Beleg öffnet auch ein Rückruf keine neue Freigabe.
 */
final class CommunityGate
{
    private static function query(string $sql, array $params): PDOStatement
    {
        $statement = Connection::pdo()->prepare($sql);
        $statement->execute($params);
        return $statement;
    }

    /** Sichtbarkeit der gesperrten Welt, im Ziel der Umschaltung bereits die neue. */
    public static function isCommunity(string $world): bool
    {
        return self::query('SELECT visibility FROM worlds WHERE world_id = ?', [$world])->fetchColumn() === 'community';
    }

    /**
     * Wirft, wenn der Release der Community neu zugänglich würde und keinen Basisvertrag hat.
     *
     * @param array<string, array{kind: string, id: string, definition: array}>|null $snapshot Paketinhalt, sonst aus release_objects
     */
    public static function admit(string $world, string $release, ?array $snapshot = null): void
    {
        $approved = self::query(
            'SELECT community_approved_at FROM world_releases WHERE world_id = ? AND release_id = ?',
            [$world, $release],
        )->fetchColumn();
        if (is_string($approved)) {
            return;
        }
        ProgressionValidator::contract($snapshot ?? self::snapshot($world, $release), $world);
    }

    /** Belegt, dass der aktive Release einer Community-Welt jetzt der Community zugänglich ist. */
    public static function record(string $world): void
    {
        self::query(
            "UPDATE world_releases r JOIN worlds w ON w.world_id = r.world_id AND w.active_release_id = r.release_id
             SET r.community_approved_at = COALESCE(r.community_approved_at, UTC_TIMESTAMP())
             WHERE w.world_id = ? AND w.visibility = 'community'",
            [$world],
        );
    }

    /** @return array<string, array{kind: string, id: string, definition: array}> */
    private static function snapshot(string $world, string $release): array
    {
        $objects = [];
        $rows = self::query('SELECT kind, object_id, definition FROM release_objects WHERE world_id = ? AND release_id = ?', [$world, $release]);
        foreach ($rows as $row) {
            $objects["{$row['kind']}/{$row['object_id']}"] = [
                'kind' => $row['kind'], 'id' => $row['object_id'],
                'definition' => json_decode($row['definition'], true, flags: JSON_THROW_ON_ERROR),
            ];
        }
        return $objects;
    }
}
