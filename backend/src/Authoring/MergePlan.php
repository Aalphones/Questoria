<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Database\Connection;

/**
 * Dreiseitiger Abgleich je Objekt (Art und ID) zwischen Basis, Beitrag und Ziel, für Übernahme und Rebase eines
 * Beitrags. Verglichen werden Definitionen unabhängig von der Schlüsselreihenfolge und samt Ablösungsmarker,
 * geschrieben wird das gespeicherte JSON des Beitrags unverändert: neu kodiert würden leere Objekte zu Listen.
 */
final class MergePlan
{
    private const SOURCES = ['draft' => 'draft_objects', 'release' => 'release_objects'];

    /** @return array<string, string> Schlüssel `kind/id` → gespeichertes JSON der Definition */
    public static function load(string $source, string $world, string $id): array
    {
        $table = self::SOURCES[$source];
        $statement = Connection::pdo()->prepare(
            "SELECT kind, object_id, definition FROM $table WHERE world_id = ? AND {$source}_id = ? ORDER BY kind, object_id",
        );
        $statement->execute([$world, $id]);
        $objects = [];
        foreach ($statement as $row) {
            $objects[$row['kind'] . '/' . $row['object_id']] = $row['definition'];
        }
        return $objects;
    }

    /**
     * Jedes Objekt, das der Beitrag gegenüber der Basis ändert, anlegt oder entfernt: Hat das Ziel es seit der
     * Basis nicht angefasst, wird die Fassung des Beitrags geschrieben (null entfernt). Stimmt das Ziel schon mit
     * dem Beitrag überein, ist nichts zu tun. Sonst ist es ein Konflikt; dazu zählt eine neue ID des Beitrags,
     * die im Ziel mit anderem Inhalt existiert.
     *
     * @param array<string, string> $base
     * @param array<string, string> $change
     * @param array<string, string> $target
     * @return array{writes: array<string, string|null>, conflicts: list<array{kind: string, id: string, reason: string}>}
     */
    public static function compute(array $base, array $change, array $target): array
    {
        $writes = [];
        $conflicts = [];
        foreach (array_keys($base + $change) as $key) {
            $before = $base[$key] ?? null;
            $after = $change[$key] ?? null;
            if (self::same($before, $after)) {
                continue;
            }
            $current = $target[$key] ?? null;
            if (self::same($current, $after)) {
                continue;
            }
            if (self::same($current, $before)) {
                $writes[$key] = $after;
                continue;
            }
            [$kind, $id] = explode('/', (string) $key, 2);
            $reason = match (true) {
                $current === null => 'removed_in_target',
                $before === null => 'id_taken_in_target',
                default => 'changed_in_target',
            };
            $conflicts[] = ['kind' => $kind, 'id' => $id, 'reason' => $reason];
        }
        ksort($writes);
        return ['writes' => $writes, 'conflicts' => $conflicts];
    }

    private static function same(?string $left, ?string $right): bool
    {
        if ($left === null || $right === null) {
            return $left === $right;
        }
        return self::canonical(json_decode($left, true, flags: JSON_THROW_ON_ERROR))
            === self::canonical(json_decode($right, true, flags: JSON_THROW_ON_ERROR));
    }

    private static function canonical(mixed $value): mixed
    {
        if (!is_array($value)) {
            return $value;
        }
        if (!array_is_list($value)) {
            ksort($value);
        }
        return array_map(self::canonical(...), $value);
    }
}
