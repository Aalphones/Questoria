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
        // The row and its two revision-specific payloads are read in one SQL snapshot;
        // rapid concurrent checkpoints cannot race a later payload cleanup.
        $query = Connection::pdo()->prepare(
            "SELECT s.*, r.payload AS run_payload, r.sha256 AS run_sha, m.payload AS match_payload, m.sha256 AS match_sha
             FROM savegames_v2 s
             LEFT JOIN strategy_save_payloads r ON r.profile_id=s.profile_id AND r.world_id=s.world_id AND r.revision=s.revision AND r.slot='run'
             LEFT JOIN strategy_save_payloads m ON m.profile_id=s.profile_id AND m.world_id=s.world_id AND m.revision=s.revision AND m.slot='match'
             WHERE s.profile_id=? AND s.world_id=?",
        );
        $query->execute([$profile, $world]);
        $row = $query->fetch();
        if (!$row) {
            return null;
        }
        $row['game_state_json'] = StrategySavePayloads::hydrate($row['game_state_json'], (int) $row['revision'], [
            'run' => ['payload' => $row['run_payload'], 'sha256' => $row['run_sha']],
            'match' => ['payload' => $row['match_payload'], 'sha256' => $row['match_sha']],
        ]);
        unset($row['run_payload'], $row['run_sha'], $row['match_payload'], $row['match_sha']);
        return $row;
    }

    public function compareAndSave(int $profile, string $world, array $save): ?array
    {
        $db = Connection::pdo();
        $db->beginTransaction();

        try {
            $revision = $save['expected_revision'] + 1;
            $split = StrategySavePayloads::split($save['state_json'], $revision);
            $values = [$save['episode_id'], $save['node_id'], $split['json'], $profile, $world];
            $reset = false;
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
                $prior = json_decode($stored);
                $version = $prior->version ?? null;
                $reset = ($prior->sync->generation ?? 'initial') !== (json_decode($save['state_json'])->sync->generation ?? 'initial');
                if (!in_array($version, SavegameValidator::SUPPORTED_VERSIONS, true) || $version > $save['version']) {
                    throw new ApiException(422, 'update_required');
                }
                $sql = 'UPDATE savegames_v2 SET episode_id=?, node_id=?, game_state_json=?, revision=revision+1
                        WHERE profile_id=? AND world_id=? AND revision=?';
                $values[] = $save['expected_revision'];
            }
            $query = $db->prepare($sql);
            $query->execute($values);
            if ($query->rowCount() !== 1) {
                $db->rollBack();

                return null;
            }
            // A payload and the referring main row become durable together. Any
            // error rolls back both, leaving the last synchronized revision intact.
            if ($split['payloads']) {
                $payload = $db->prepare('INSERT INTO strategy_save_payloads (profile_id,world_id,revision,slot,payload,sha256) VALUES (?,?,?,?,?,?)');
                foreach ($split['payloads'] as $slot => $record) {
                    $payload->execute([$profile, $world, $revision, $slot, $record['payload'], $record['sha256']]);
                }
            }
            $prune = $db->prepare('DELETE FROM strategy_save_payloads WHERE profile_id=? AND world_id=? AND revision<?');
            $prune->execute([$profile, $world, $reset ? $revision : max(1, $revision - 1)]);
            $row = $this->findForProfile($profile, $world);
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
