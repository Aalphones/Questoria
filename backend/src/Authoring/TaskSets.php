<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Database\Connection;
use DomainException;
use PDO;
use PDOStatement;
use Throwable;

final class TaskSets
{
    private readonly PDO $db;
    private array $pools = [];

    public function __construct()
    {
        $this->db = Connection::pdo();
    }

    private function query(string $sql, array $params): PDOStatement
    {
        $statement = $this->db->prepare($sql);
        $statement->execute($params);
        return $statement;
    }

    private function transaction(callable $action): array
    {
        $this->db->beginTransaction();
        try {
            $result = $action();
            $this->db->commit();
            return $result;
        } finally {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
        }
    }

    private function pools(string $world, string $release): TaskPools
    {
        return $this->pools[$world][$release] ??= new TaskPools($world, $release);
    }

    private function inspect(string $world, array $release, string $pool, array $entries, ?int $creator = null): array
    {
        $pools = $this->pools($world, $release['release_id']);
        $replacement = $pools->standard($pool);
        $path = "/data_pool/$pool";
        $media = new TaskMedia($world, $release, $creator);
        $replacement['entries'] = $media->prepare($entries);
        DefinitionSchema::check(DataPools::KIND, $replacement, $path, 2);
        TaskPools::adaptable($replacement);
        $waiting = $media->check($replacement, $path);
        $warnings = $pools->validate($replacement);
        return [
            'status' => $waiting ? 'waiting' : 'ready',
            'entries' => $waiting ? $entries : $replacement['entries'],
            'warnings' => $warnings,
        ];
    }

    /** Die Weltsperre ordnet Versionsvergabe, Medienabschluss und Releasewechsel vor dem ersten Snapshot. */
    private function lock(string $world): void
    {
        $this->query('SELECT world_id FROM worlds WHERE world_id = ? FOR UPDATE', [$world]);
    }

    public function save(Access $access, string $family, array $args): array
    {
        $profiles = $args['profile_ids'];
        if (!$profiles || count($profiles) > 50 || count($profiles) !== count(array_unique($profiles))) {
            throw new DraftError('invalid_input', '/profile_ids', hint: 'Ein bis 50 verschiedene Profilnummern angeben.');
        }
        if (trim($args['idempotency_key']) === '' || strlen($args['idempotency_key']) > 255) {
            throw new DraftError('invalid_key', '/idempotency_key');
        }
        if (strlen($args['note']) > 65535) {
            throw new DraftError('invalid_input', '/note', hint: 'Notiz kürzen.');
        }
        $world = $args['world_id'];
        $pool = $args['pool_id'];
        $user = $access->accountId;
        return $this->transaction(function () use ($access, $family, $args, $profiles, $world, $pool, $user): array {
            $this->query('SELECT id FROM users WHERE id = ? FOR UPDATE', [$user]);
            $this->lock($world);
            foreach ($profiles as $id) {
                $profile = $access->learner($id, true);
                $release = Access::learningRelease($profile['user_id'], $world);
            }
            $save = function () use ($args, $profiles, $world, $release, $pool, $user): array {
                $result = $this->inspect($world, $release, $pool, $args['entries'], $user);
                $status = $result['status'];
                $response = ['release_id' => $release['release_id'], 'status' => $status, 'warnings' => $result['warnings'], 'sets' => []];
                if ($args['dry_run'] ?? false) {
                    return $response;
                }
                $json = json_encode($result['entries'], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                foreach ($profiles as $id) {
                    $set = bin2hex(random_bytes(16));
                    $version = $this->latest($id, $world, $pool) + 1;
                    $this->query(
                        'INSERT INTO task_sets (set_id, profile_id, world_id, pool_id, version, entries, note, status, created_by, created_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(6))',
                        [$set, $id, $world, $pool, $version, $json, $args['note'], $status, $user],
                    );
                    if ($status === 'ready') {
                        $this->remember($set, $release['release_id'], null);
                        $this->select($id, $world, $pool, $set, $user);
                    }
                    $response['sets'][] = ['profile_id' => $id, 'set_id' => $set, 'version' => $version, 'status' => $status];
                }
                return $response;
            };
            return ($args['dry_run'] ?? false) ? $save() : (new JobRequests($this->db, $user, $family))->once('save_task_set', $args, $save);
        });
    }

    private function latest(int $profile, string $world, string $pool): int
    {
        return (int) $this->query(
            'SELECT MAX(version) FROM task_sets WHERE profile_id = ? AND world_id = ? AND pool_id = ?',
            [$profile, $world, $pool],
        )->fetchColumn();
    }

    private function select(int $profile, string $world, string $pool, ?string $set, int $user): void
    {
        $this->query(
            'INSERT INTO task_set_active (profile_id, world_id, pool_id, set_id, updated_by, updated_at)
             VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(6))
             ON DUPLICATE KEY UPDATE set_id = VALUES(set_id), updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)',
            [$profile, $world, $pool, $set, $user],
        );
    }

    public function activate(Access $access, int $profile, string $world, string $pool, ?string $set): array
    {
        return $this->transaction(function () use ($access, $profile, $world, $pool, $set): array {
            $this->lock($world);
            $owner = $access->learner($profile, true);
            $release = Access::learningRelease($owner['user_id'], $world);
            if (!preg_match('/^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,99}$/D', $pool)) {
                throw new DraftError('invalid_input', '/pool_id');
            }
            if ($set !== null) {
                $row = $this->ready($profile, $set);
                if ($row['world_id'] !== $world || $row['pool_id'] !== $pool) {
                    throw new DraftError('not_found', '/set_id');
                }
                $this->inspect($world, $release, $pool, self::entries($row));
                $this->remember($set, $release['release_id'], null);
            } elseif (!$this->query(
                'SELECT 1 FROM task_set_active WHERE profile_id = ? AND world_id = ? AND pool_id = ?',
                [$profile, $world, $pool],
            )->fetchColumn()) {
                $this->pools($world, $release['release_id'])->standard($pool);
            }
            $this->select($profile, $world, $pool, $set, $access->accountId);
            return ['profile_id' => $profile, 'pool_id' => $pool, 'set_id' => $set];
        });
    }

    private function ready(int $profile, string $set): array
    {
        if (!preg_match('/^[a-f0-9]{32}$/D', $set)) {
            throw new DraftError('not_found', '/set_id');
        }
        return $this->query(
            "SELECT * FROM task_sets WHERE profile_id = ? AND set_id = ? AND status = 'ready'",
            [$profile, $set],
        )->fetch() ?: throw new DraftError('not_found', '/set_id');
    }

    private static function entries(array $row): array
    {
        return json_decode($row['entries'], true, flags: JSON_THROW_ON_ERROR);
    }

    /** Auch frühere Versionen bleiben für bereits begonnene Missionen lesbar. */
    public function read(int $profile, int $account, string $set, ?string $world = null, ?string $releaseId = null): array
    {
        $row = $this->ready($profile, $set);
        if ($world !== null && $row['world_id'] !== $world) {
            throw new DraftError('not_found', '/set_id');
        }
        $release = Access::learningRelease($account, $row['world_id'], $releaseId);
        if ($releaseId !== null) {
            // Validate against the exact release of the saved run, not the
            // latest active assignment. Shared-media revocation clears checks.
            $check = $this->query(
                'SELECT passed, problem FROM task_set_checks WHERE set_id = ? AND release_id = ?',
                [$set, $releaseId],
            )->fetch() ?: ['passed' => null, 'problem' => null];
            $row += $check;
            if ($this->compatibility($row, $release) !== null) {
                throw new DraftError('incompatible', '/set_id');
            }
        }
        return ['id' => $row['pool_id'], 'entries' => self::entries($row)];
    }

    private function remember(string $set, string $release, ?array $problem): void
    {
        $this->query(
            'INSERT INTO task_set_checks (set_id, release_id, passed, problem, checked_at)
             VALUES (?, ?, ?, ?, UTC_TIMESTAMP(6))
             ON DUPLICATE KEY UPDATE passed = VALUES(passed), problem = VALUES(problem), checked_at = VALUES(checked_at)',
            [$set, $release, (int) ($problem === null), $problem === null ? null : json_encode($problem, JSON_THROW_ON_ERROR)],
        );
    }

    private function compatibility(array $row, array $release): ?array
    {
        if ($row['passed'] !== null) {
            return $row['passed'] ? null : json_decode($row['problem'], true, flags: JSON_THROW_ON_ERROR);
        }
        $problem = null;
        try {
            $this->inspect($row['world_id'], $release, $row['pool_id'], self::entries($row));
        } catch (DraftError $error) {
            $problem = TaskChecks::problem($error);
        }
        $this->remember($row['set_id'], $release['release_id'], $problem);
        return $problem;
    }

    private function selected(int $profile, string $world, array $release): array
    {
        $rows = $this->query(
            "SELECT s.*, c.passed, c.problem FROM task_set_active a
             JOIN task_sets s ON s.set_id = a.set_id AND s.profile_id = a.profile_id AND s.world_id = a.world_id AND s.pool_id = a.pool_id
             LEFT JOIN task_set_checks c ON c.set_id = s.set_id AND c.release_id = ?
             WHERE a.profile_id = ? AND a.world_id = ? AND s.status = 'ready'",
            [$release['release_id'], $profile, $world],
        );
        $selected = [];
        foreach ($rows as $row) {
            $problem = $this->compatibility($row, $release);
            $selected[$row['pool_id']] = [
                'pool_id' => $row['pool_id'], 'set_id' => $row['set_id'], 'version' => $row['version'],
                'status' => $problem === null ? 'ready' : 'incompatible', 'problem' => $problem,
            ];
        }
        return $selected;
    }

    public function active(int $profile, int $account, string $world, string $release): array
    {
        return $this->transaction(function () use ($profile, $account, $world, $release): array {
            $selected = $this->selected($profile, $world, Access::learningRelease($account, $world, $release));
            $sets = [];
            foreach ($selected as $row) {
                if ($row['status'] === 'ready') {
                    $sets[] = ['pool_id' => $row['pool_id'], 'set_id' => $row['set_id']];
                }
            }
            return compact('sets');
        });
    }

    public function describe(Access $access, int $profile, string $world, ?string $pool): array
    {
        $owner = $access->learner($profile);
        Access::learningRelease($owner['user_id'], $world);
        $this->settle($world, $profile);
        return $this->transaction(function () use ($profile, $owner, $world, $pool): array {
            $release = Access::learningRelease($owner['user_id'], $world);
            $pools = $this->pools($world, $release['release_id']);
            $selected = $this->selected($profile, $world, $release);
            $response = ['profile_id' => $profile, 'world_id' => $world, 'release_id' => $release['release_id']];
            $versions = $this->query(
                'SELECT pool_id, set_id, version, status, problem, note, created_at FROM task_sets
                 WHERE profile_id = ? AND world_id = ?' . ($pool === null ? '' : ' AND pool_id = ?') . ' ORDER BY version DESC',
                $pool === null ? [$profile, $world] : [$profile, $world, $pool],
            );
            $history = [];
            foreach ($versions as $version) {
                $id = $version['pool_id'];
                $version['problem'] = json_decode($version['problem'] ?? 'null', true, flags: JSON_THROW_ON_ERROR);
                if (($selected[$id]['set_id'] ?? null) === $version['set_id']) {
                    $version = $selected[$id] + $version;
                }
                if ($pool !== null || !isset($history[$id])) {
                    $history[$id][] = $version;
                }
            }
            $available = $pools->available();
            if ($pool === null) {
                $response['pools'] = [];
                foreach (array_unique([...$available, ...array_keys($selected)]) as $id) {
                    $response['pools'][] = [
                        'pool_id' => $id, 'adaptable' => in_array($id, $available, true),
                        'active' => $selected[$id] ?? null, 'latest' => $history[$id][0] ?? null,
                    ];
                }
                return $response;
            }
            $standard = in_array($pool, $available, true) || !isset($selected[$pool]) ? $pools->standard($pool) : null;
            $active = $selected[$pool] ?? null;
            if ($active !== null) {
                $active['entries'] = self::entries($this->ready($profile, $active['set_id']));
            }
            return $response + [
                'pool_id' => $pool, 'standard' => $standard, 'usage' => $pools->usage($pool),
                'active' => $active, 'versions' => $history[$pool] ?? [],
            ];
        });
    }

    /** Erst nach dem Commit des Workers. Beim nächsten Lesen werden unterbrochene Abschlüsse nachgeholt. */
    public function settle(string $world, ?int $profile = null, ?string $job = null): void
    {
        $rows = $this->query(
            "SELECT set_id FROM task_sets WHERE status = 'waiting' AND world_id = ?"
            . ($job === null ? ' AND profile_id = ?' : ' AND LOCATE(?, entries) > 0'),
            [$world, $job === null ? $profile : "job:$job"],
        );
        foreach ($rows as $item) {
            try {
                $this->transaction(function () use ($item, $world): array {
                    $this->lock($world);
                    $row = $this->query(
                        "SELECT s.*, p.user_id FROM task_sets s JOIN player_profiles p ON p.id = s.profile_id
                         WHERE s.set_id = ? AND s.status = 'waiting' FOR UPDATE",
                        [$item['set_id']],
                    )->fetch();
                    if ($row) {
                        $this->finish($row);
                    }
                    return [];
                });
            } catch (Throwable $error) {
                error_log('Aufgabensatz bleibt wartend: ' . $error::class);
            }
        }
    }

    private function finish(array $row): void
    {
        $world = $row['world_id'];
        $pool = $row['pool_id'];
        $set = $row['set_id'];
        $profile = $row['profile_id'];
        try {
            $release = Access::learningRelease($row['user_id'], $world);
            $result = $this->inspect($world, $release, $pool, self::entries($row), $row['created_by']);
        } catch (DomainException $error) {
            $problem = $error instanceof DraftError ? TaskChecks::problem($error) : ['code' => 'not_found', 'path' => '/world_id', 'hint' => 'Spielrecht des Profils prüfen.'];
            $this->query(
                "UPDATE task_sets SET status = 'rejected', problem = ? WHERE set_id = ?",
                [json_encode($problem, JSON_THROW_ON_ERROR), $set],
            );
            return;
        }
        if ($result['status'] === 'waiting') {
            return;
        }
        $this->query(
            "UPDATE task_sets SET status = 'ready', entries = ? WHERE set_id = ?",
            [json_encode($result['entries'], JSON_THROW_ON_ERROR), $set],
        );
        $this->remember($set, $release['release_id'], null);
        if ($this->latest($profile, $world, $pool) === $row['version']) {
            $this->select($profile, $world, $pool, $set, $row['created_by']);
        }
    }
}
