<?php

declare(strict_types=1);

namespace App\Repositories;

use App\Database\Connection;
use App\Exceptions\ApiException;
use App\Validators\SavegameValidator;
use PDO;
use PDOException;
use Throwable;

final class SavegameRepository
{
    public function worlds(int $profile): array
    {
        $query = Connection::pdo()->prepare(
            'SELECT world_id FROM savegames_v2 WHERE profile_id = ? ORDER BY updated_at DESC, world_id',
        );
        $query->execute([$profile]);

        return $query->fetchAll(PDO::FETCH_COLUMN);
    }

    public function findForProfile(int $profile, string $world): ?array
    {
        $query = Connection::pdo()->prepare('SELECT * FROM savegames_v2 WHERE profile_id = ? AND world_id = ?');
        $query->execute([$profile, $world]);

        return $query->fetch() ?: null;
    }

    public function compareAndSave(int $profile, string $world, array $save): ?array
    {
        $db = Connection::pdo();
        $db->beginTransaction();

        try {
            $values = [$save['episode_id'], $save['node_id'], $save['state_json'], $profile, $world];
            if ($save['expected_revision'] === 0) {
                $sql = 'INSERT INTO savegames_v2 (episode_id,node_id,game_state_json,profile_id,world_id,revision)
                        VALUES (?,?,?,?,?,1)';
            } else {
                // Nur die erwartete Revision sperren. Veraltete Geräte erhalten zuerst den Konflikt.
                $lock = $db->prepare(
                    'SELECT game_state_json FROM savegames_v2
                     WHERE profile_id=? AND world_id=? AND revision=? FOR UPDATE',
                );
                $lock->execute([$profile, $world, $save['expected_revision']]);
                $stored = $lock->fetchColumn();
                if ($stored === false) {
                    $db->rollBack();

                    return null;
                }
                $version = json_decode($stored)->version ?? null;
                if (!in_array($version, SavegameValidator::SUPPORTED_VERSIONS, true) || $version > $save['version']) {
                    throw new ApiException(422, 'update_required');
                }
                $sql = 'UPDATE savegames_v2 SET episode_id=?, node_id=?, game_state_json=?, revision=revision+1
                        WHERE profile_id=? AND world_id=? AND revision=?';
                $values[] = $save['expected_revision'];
            }
            $query = $db->prepare($sql);
            $query->execute($values);
            $row = $query->rowCount() === 1 ? $this->findForProfile($profile, $world) : null;
            $db->commit();

            return $row;
        } catch (Throwable $failure) {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
            if ($failure instanceof PDOException && ($failure->errorInfo[1] ?? null) === 1062) {
                return null;
            }

            throw $failure;
        }
    }
}
