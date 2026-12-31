<?php

declare(strict_types=1);

namespace App\Repositories;

use App\Authoring\DataPools;
use App\Database\Connection;
use PDO;

final class LearningRepository
{
    /** @var array<string, array<string, mixed>|null> */
    private array $definitions = [];

    public function hasRelease(string $worldId, string $releaseId): bool
    {
        $statement = Connection::pdo()->prepare('SELECT 1 FROM world_releases WHERE world_id = ? AND release_id = ?');
        $statement->execute([$worldId, $releaseId]);

        return $statement->fetchColumn() !== false;
    }

    /**
     * Welt, Release und Mission bleiben die der ersten Meldung. `completed` fällt nie auf `open` zurück.
     *
     * @param array<string, mixed> $run
     */
    public function saveRun(int $profileId, array $run): void
    {
        $now = gmdate('Y-m-d H:i:s');
        $startedAt = min([$now, ...array_column($run['results'], 'occurred_at')]);
        $statement = Connection::pdo()->prepare(
            'INSERT INTO learning_runs'
            . ' (profile_id, run_id, world_id, release_id, episode_id, status, started_at, updated_at)'
            . ' VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
            . ' ON DUPLICATE KEY UPDATE'
            . " status = IF(status = 'completed', status, VALUES(status)),"
            . ' started_at = LEAST(started_at, VALUES(started_at)),'
            . ' updated_at = VALUES(updated_at)',
        );
        $statement->execute([
            $profileId,
            $run['run_id'],
            $run['world_id'],
            $run['release_id'],
            $run['episode_id'],
            $run['status'],
            $startedAt,
            $now,
        ]);
    }

    /**
     * Eine wiederholte Meldung desselben Schritts bleibt wirkungslos.
     *
     * @param array<string, mixed> $run
     */
    public function saveResults(int $profileId, array $run): void
    {
        $statement = Connection::pdo()->prepare(
            'INSERT IGNORE INTO learning_results'
            . ' (profile_id, run_id, `step`, `round`, item, event_type, set_id, entries, objectives,'
            . ' question, given, expected, correct, retries, duration_ms, mode, audio_failed, occurred_at, stage, game_stage, evidence, help)'
            . ' VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        );
        foreach ($run['results'] as $result) {
            $personal = $result['set_id'] === null ? null : $this->personalPool($profileId, $run['world_id'], $result['set_id']);
            $origins = [];
            foreach ($result['entries'] as $entry) {
                if (isset($entry['set_id'])) {
                    $pool = $this->personalPool($profileId, $run['world_id'], $entry['set_id']);
                    // A fabricated set must not reveal or record foreign IDs, or be mistaken for standard data.
                    if ($pool === null || $pool['pool_id'] !== $entry['pool_id']) {
                        continue;
                    }
                }
                $origins[] = $entry;
            }
            $result['entries'] = $origins;
            $statement->execute([
                $profileId,
                $run['run_id'],
                $result['step'],
                $result['round'],
                $result['item'],
                $result['event_type'],
                $personal === null ? null : $result['set_id'],
                json_encode($result['entries'], JSON_THROW_ON_ERROR),
                json_encode($this->objectives($profileId, $run, $result, $personal), JSON_THROW_ON_ERROR),
                $result['question'],
                $result['given'],
                $result['expected'],
                $result['correct'],
                $result['retries'],
                $result['duration_ms'],
                $result['mode'],
                $result['audio_failed'],
                $result['occurred_at'],
                $result['stage'],
                $result['game_stage'] ?? null,
                $result['evidence'] ?? 'legacy',
                $result['help'] ?? 'none',
            ]);
        }
    }

    private function personalPool(int $profile, string $world, string $set): ?array
    {
        $key = "personal/$profile/$world/$set";
        if (!array_key_exists($key, $this->definitions)) {
            $query = Connection::pdo()->prepare(
                "SELECT pool_id, entries FROM task_sets WHERE profile_id = ? AND world_id = ? AND set_id = ? AND status = 'ready'",
            );
            $query->execute([$profile, $world, $set]);
            $row = $query->fetch();
            $this->definitions[$key] = $row ? [
                'pool_id' => $row['pool_id'],
                'entries' => json_decode($row['entries'], true, flags: JSON_THROW_ON_ERROR),
            ] : null;
        }
        return $this->definitions[$key];
    }

    /**
     * Die gemeldete Version bleibt auch nach einer Umschaltung maßgeblich. Alle anderen Pools kommen aus dem Release.
     *
     * @param array<string, mixed> $run
     * @param array<string, mixed> $result
     * @return list<string>
     */
    private function objectives(int $profile, array $run, array $result, ?array $personal): array
    {
        $releaseId = $run['release_id'];
        $objectives = [];
        foreach ($result['entries'] as $origin) {
            $pool = isset($origin['set_id']) ? $this->personalPool($profile, $run['world_id'], $origin['set_id']) : $personal;
            $entries = $pool && $pool['pool_id'] === $origin['pool_id']
                ? $pool['entries']
                : ($this->definition($releaseId, $origin['pool_id'], DataPools::KIND)['entries'] ?? []);
            foreach ($entries as $entry) {
                if ($entry['id'] === $origin['entry_id'] && isset($entry['learning_objective'])) {
                    $objectives[] = $entry['learning_objective'];
                }
            }
        }

        $mission = $this->definition($releaseId, $run['episode_id'], 'mission');
        $eventRef = $mission['events'][$result['step']]['config']['ref'] ?? null;
        if (is_string($eventRef)) {
            $event = $this->definition($releaseId, $eventRef, $result['event_type']);
            array_push($objectives, ...$event['learning_objectives'] ?? []);
        }

        return array_values(array_unique($objectives));
    }

    /** @return array<string, mixed>|null */
    private function definition(string $releaseId, string $objectId, string $kind): ?array
    {
        $key = "$releaseId/$kind/$objectId";
        if (!array_key_exists($key, $this->definitions)) {
            $statement = Connection::pdo()->prepare(
                'SELECT definition FROM release_objects WHERE release_id = ? AND kind = ? AND object_id = ?',
            );
            $statement->execute([$releaseId, $kind, $objectId]);
            $definition = $statement->fetch(PDO::FETCH_COLUMN);
            $this->definitions[$key] = $definition === false
                ? null
                : json_decode($definition, true, flags: JSON_THROW_ON_ERROR);
        }

        return $this->definitions[$key];
    }
}
