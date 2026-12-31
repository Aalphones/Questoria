<?php

declare(strict_types=1);

namespace App\Repositories;

use App\Authoring\DraftError;
use PDO;
use PDOStatement;
use Throwable;

final readonly class LearningReader
{
    private const RESULTS = ' FROM learning_results r JOIN learning_runs l USING (profile_id, run_id)';
    /** Historical direct-question adapters are recognizable; old game results are not. */
    private const LEGACY_DIRECT = ['multiple_choice', 'text_input', 'number_line', 'quantity_board', 'cell_grid', 'measuring_tool'];
    private const NEWEST = ' ORDER BY r.occurred_at DESC, r.run_id DESC, r.step DESC, r.round DESC, r.item DESC';

    public function __construct(private PDO $db)
    {
    }

    /** Regeln gelten profilweit, die Mission liest nur Ergebnisse ihrer Welt. Neueste zuerst. */
    public function state(int $profile, ?string $world = null): array
    {
        $titles = $this->db->query('SELECT objective_id, title FROM learning_objectives')->fetchAll(PDO::FETCH_KEY_PAIR);
        $objectives = [];
        foreach ($this->query('SELECT objective_id, rule FROM learning_rules WHERE profile_id = ?', [$profile]) as $row) {
            $id = $row['objective_id'];
            $rule = $row['rule'] === 'auto' ? 'auto' : (int) $row['rule'];
            $objectives[$id] = ['objective_id' => $id, 'title' => $titles[$id] ?? null, 'recent' => [], 'evidence_recent' => [], 'rule' => $rule];
        }
        $rows = $this->query(
            'SELECT r.objectives, r.correct, r.retries, r.mode, r.stage, r.game_stage, r.evidence, r.help, r.audio_failed, r.event_type, r.occurred_at' . self::RESULTS
            . ' WHERE r.profile_id = ? AND r.objectives <> \'[]\''
            . ($world === null ? '' : ' AND l.world_id = ?') . self::NEWEST,
            $world === null ? [$profile] : [$profile, $world],
        );
        foreach ($rows as $row) {
            $ids = json_decode($row['objectives'], true, flags: JSON_THROW_ON_ERROR);
            unset($row['objectives']);
            $row['correct'] = (bool) $row['correct'];
            $row['audio_failed'] = (bool) $row['audio_failed'];
            // A response cannot be credited to several ambiguous targets, nor
            // can an old generic game outcome become a newly verified answer.
            if (count($ids) !== 1 || ($row['evidence'] === 'legacy' && !in_array($row['event_type'], self::LEGACY_DIRECT, true))) {
                $row['evidence'] = 'activity';
            }
            $eligible = $row['evidence'] !== 'activity' && $row['mode'] !== 'assisted'
                && in_array($row['help'], ['none', 'orientation'], true) && !$row['audio_failed'];
            unset($row['event_type']);
            foreach ($ids as $id) {
                $objectives[$id] ??= ['objective_id' => $id, 'title' => $titles[$id] ?? null, 'recent' => [], 'evidence_recent' => [], 'rule' => 'auto'];
                if (count($objectives[$id]['recent']) < 8) {
                    $objectives[$id]['recent'][] = $row;
                }
                if ($eligible && count($objectives[$id]['evidence_recent']) < 8) {
                    $objectives[$id]['evidence_recent'][] = $row;
                }
            }
        }

        return ['objectives' => array_values($objectives), 'game_rule' => $this->gameRule($profile)];
    }

    public function gameRule(int $profile): string|int
    {
        $value = $this->query('SELECT rule FROM learning_game_rules WHERE profile_id = ?', [$profile])->fetchColumn();
        return $value === false || $value === 'auto' ? 'auto' : (int) $value;
    }

    public function setGameRule(int $profile, string|int $rule, int $account): array
    {
        $this->query(
            'INSERT INTO learning_game_rules (profile_id, rule, updated_by, updated_at) VALUES (?, ?, ?, UTC_TIMESTAMP())'
            . ' ON DUPLICATE KEY UPDATE rule = VALUES(rule), updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)',
            [$profile, (string) $rule, $account],
        );
        return ['profile_id' => $profile, 'game_rule' => $rule];
    }

    public function exists(int $profile): bool
    {
        return (bool) $this->query('SELECT 1 FROM player_profiles WHERE id = ?', [$profile])->fetchColumn();
    }

    public function setRule(int $profile, string $objective, string|int $rule, int $account): array
    {
        if (!$this->query('SELECT 1 FROM learning_objectives WHERE objective_id = ?', [$objective])->fetchColumn()) {
            throw new DraftError('invalid_input', '/objective_id');
        }
        $this->query(
            'INSERT INTO learning_rules (profile_id, objective_id, rule, updated_by, updated_at) VALUES (?, ?, ?, ?, UTC_TIMESTAMP())'
            . ' ON DUPLICATE KEY UPDATE rule = VALUES(rule), updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)',
            [$profile, $objective, (string) $rule, $account],
        );

        return ['profile_id' => $profile, 'objective_id' => $objective, 'rule' => $rule];
    }

    public function learners(int $account, bool $operator): array
    {
        $rows = $this->query(
            'SELECT p.id, p.user_id, l.world_id, MAX(l.updated_at) AS activity'
            . ' FROM player_profiles p LEFT JOIN learning_runs l ON l.profile_id = p.id'
            . ($operator ? '' : ' WHERE p.user_id = ?')
            . ' GROUP BY p.id, p.user_id, l.world_id ORDER BY p.id, l.world_id',
            $operator ? [] : [$account],
        );
        $profiles = [];
        foreach ($rows as $row) {
            $id = $row['id'];
            $profiles[$id] ??= [
                'profile_id' => $id,
                'account_id' => $row['user_id'],
                'own' => $row['user_id'] === $account,
                'world_ids' => [],
                'last_activity_at' => null,
            ];
            if ($row['world_id'] !== null) {
                $profiles[$id]['world_ids'][] = $row['world_id'];
                $profiles[$id]['last_activity_at'] = max($profiles[$id]['last_activity_at'], $row['activity']);
            }
        }

        return array_values($profiles);
    }

    public function resultCount(int $profile, ?string $world, ?string $objective, string $since): int
    {
        [$where, $parameters] = self::resultFilter($profile, $world, $objective, $since);

        return (int) $this->query('SELECT COUNT(*)' . self::RESULTS . $where, $parameters)->fetchColumn();
    }

    public function items(int $profile, ?string $world, ?string $objective, string $since, int $offset, int $limit): array
    {
        [$where, $parameters] = self::resultFilter($profile, $world, $objective, $since);
        $rows = $this->query(
            'SELECT l.world_id, l.release_id, l.episode_id, r.run_id, r.step, r.round, r.item, r.event_type, r.set_id,'
            . ' r.entries, r.objectives, r.question, r.given, r.expected, r.correct, r.retries, r.duration_ms,'
            . ' r.mode, r.stage, r.game_stage, r.evidence, r.help, r.audio_failed, r.occurred_at' . self::RESULTS . $where . self::NEWEST . ' LIMIT ? OFFSET ?',
            [...$parameters, $limit, $offset],
        );
        $items = [];
        foreach ($rows as $row) {
            $row['entries'] = json_decode($row['entries'], true, flags: JSON_THROW_ON_ERROR);
            $row['objectives'] = json_decode($row['objectives'], true, flags: JSON_THROW_ON_ERROR);
            $row['correct'] = (bool) $row['correct'];
            $row['audio_failed'] = (bool) $row['audio_failed'];
            if ($row['event_type'] === 'platformer') {
                $row['level_duration_ms'] = $row['duration_ms'];
                $row['duration_ms'] = null;
            }
            $items[] = $row;
        }

        return $items;
    }

    public function summary(int $profile, ?string $world, ?string $objective, string $since): array
    {
        [$where, $parameters] = self::resultFilter($profile, $world, $objective, $since);
        $titles = $this->db->query('SELECT objective_id, title FROM learning_objectives')->fetchAll(PDO::FETCH_KEY_PAIR);
        $rows = $this->query(
            'SELECT l.world_id, l.episode_id, r.run_id, r.step, r.round, r.event_type, r.objectives,'
            . ' r.correct, r.retries, r.duration_ms, r.occurred_at' . self::RESULTS . $where
            . " AND (r.evidence = 'answer' OR (r.evidence = 'legacy' AND r.event_type IN ('multiple_choice','text_input','number_line','quantity_board','cell_grid','measuring_tool')))"
            . ' AND JSON_LENGTH(r.objectives) <= 1' . self::NEWEST,
            $parameters,
        );
        $groups = [];
        foreach ($rows as $row) {
            $objectives = json_decode($row['objectives'], true, flags: JSON_THROW_ON_ERROR);
            if ($objective !== null) {
                $objectives = [$objective];
            }
            foreach ($objectives ?: [null] as $id) {
                $key = $id === null ? json_encode([$row['world_id'], $row['episode_id']], JSON_THROW_ON_ERROR) : $id;
                $groups[$key] ??= [
                    'objective_id' => $id,
                    'title' => $id === null ? null : ($titles[$id] ?? null),
                    ...($id === null ? ['world_id' => $row['world_id'], 'episode_id' => $row['episode_id']] : []),
                    'answers' => 0,
                    'last_answer_at' => $row['occurred_at'],
                    'recent_correct' => [],
                    'first_try' => 0,
                    'retry_sum' => 0,
                    'durations' => [],
                    'level_durations' => [],
                ];
                self::addAnswer($groups[$key], $row);
            }
        }
        foreach ($groups as &$group) {
            $group['first_try_rate'] = $group['first_try'] / $group['answers'];
            $group['mean_retries'] = $group['retry_sum'] / $group['answers'];
            $group['median_duration_ms'] = self::median($group['durations']);
            $group['median_level_duration_ms'] = self::median($group['level_durations']);
            unset($group['first_try'], $group['retry_sum'], $group['durations'], $group['level_durations']);
        }
        unset($group);

        return array_values($groups);
    }

    private static function addAnswer(array &$group, array $row): void
    {
        $correct = (bool) $row['correct'];
        ++$group['answers'];
        $group['first_try'] += (int) ($correct && (int) $row['retries'] === 0);
        $group['retry_sum'] += $row['retries'];
        if (count($group['recent_correct']) < 5) {
            $group['recent_correct'][] = $correct;
        }
        if ($row['event_type'] === 'platformer') {
            $level = json_encode([$row['run_id'], $row['step'], $row['round']], JSON_THROW_ON_ERROR);
            $group['level_durations'][$level] ??= $row['duration_ms'];
        } else {
            $group['durations'][] = $row['duration_ms'];
        }
    }

    private static function median(array $values): float|int|null
    {
        if ($values === []) {
            return null;
        }
        sort($values, SORT_NUMERIC);
        $middle = intdiv(count($values), 2);

        return count($values) % 2 === 1 ? $values[$middle] : ($values[$middle - 1] + $values[$middle]) / 2;
    }

    public function runs(int $profile, ?string $world, string $since): array
    {
        $rows = $this->query(
            'SELECT l.world_id, l.episode_id, l.run_id, l.status,'
            . " CASE WHEN l.status = 'open' THEN (SELECT r.step FROM learning_results r"
            . ' WHERE r.profile_id = l.profile_id AND r.run_id = l.run_id'
            . ' ORDER BY r.occurred_at DESC, r.step DESC, r.round DESC, r.item DESC LIMIT 1) END AS last_step'
            . ' FROM learning_runs l WHERE l.profile_id = ? AND l.started_at >= ?'
            . ($world === null ? '' : ' AND l.world_id = ?')
            . ' ORDER BY l.world_id, l.episode_id, l.started_at DESC, l.run_id DESC',
            $world === null ? [$profile, $since] : [$profile, $since, $world],
        );
        $missions = [];
        foreach ($rows as $row) {
            $key = json_encode([$row['world_id'], $row['episode_id']], JSON_THROW_ON_ERROR);
            $missions[$key] ??= [
                'world_id' => $row['world_id'], 'episode_id' => $row['episode_id'],
                'started' => 0, 'completed' => 0, 'open_runs' => [],
            ];
            ++$missions[$key]['started'];
            if ($row['status'] === 'completed') {
                ++$missions[$key]['completed'];
            } else {
                $missions[$key]['open_runs'][] = ['run_id' => $row['run_id'], 'last_recorded_step' => $row['last_step']];
            }
        }

        return array_values($missions);
    }

    public function objectives(?string $subject, ?int $grade, ?string $search): array
    {
        $where = [];
        $parameters = [];
        if ($subject !== null) {
            $where[] = 'subject = ?';
            $parameters[] = $subject;
        }
        if ($grade !== null) {
            $where[] = 'grade = ?';
            $parameters[] = $grade;
        }
        if ($search !== null && $search !== '') {
            $where[] = '(LOCATE(?, title) > 0 OR LOCATE(LOWER(?), objective_id) > 0)';
            array_push($parameters, $search, $search);
        }
        $rows = $this->query(
            'SELECT objective_id, subject, grade, title, is_arithmetic, created_by, updated_at FROM learning_objectives'
            . ($where === [] ? '' : ' WHERE ' . implode(' AND ', $where)) . ' ORDER BY objective_id',
            $parameters,
        )->fetchAll();

        return array_map(static function (array $row): array {
            $row['is_arithmetic'] = (bool) $row['is_arithmetic'];
            return $row;
        }, $rows);
    }

    public function saveObjective(int $account, bool $operator, array $objective): void
    {
        $id = $objective['objective_id'];
        $fields = [$objective['subject'], $objective['grade'] ?? null, $objective['title'], (int) $objective['is_arithmetic']];
        $this->db->beginTransaction();
        try {
            // Bei gleichzeitigen Anfragen sperrt die Primärschlüsselprüfung die Kennung bis zum Ende der Transaktion.
            $this->query(
                'INSERT INTO learning_objectives (objective_id, subject, grade, title, is_arithmetic, created_by, updated_at)'
                . ' VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE objective_id = objective_id',
                [$id, ...$fields, $account],
            );
            $creator = $this->query('SELECT created_by FROM learning_objectives WHERE objective_id = ?', [$id])->fetchColumn();
            if (!$operator && $creator !== $account) {
                throw new DraftError('forbidden', '/objective_id');
            }
            $this->query(
                'UPDATE learning_objectives SET subject = ?, grade = ?, title = ?, is_arithmetic = ?, updated_at = UTC_TIMESTAMP()'
                . ' WHERE objective_id = ?',
                [...$fields, $id],
            );
            $this->db->commit();
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $error;
        }
    }

    private static function resultFilter(int $profile, ?string $world, ?string $objective, string $since): array
    {
        $where = ' WHERE r.profile_id = ? AND r.occurred_at >= ?';
        $parameters = [$profile, $since];
        if ($world !== null) {
            $where .= ' AND l.world_id = ?';
            $parameters[] = $world;
        }
        if ($objective !== null) {
            $where .= ' AND JSON_CONTAINS(r.objectives, JSON_QUOTE(?))';
            $parameters[] = $objective;
        }

        return [$where, $parameters];
    }

    private function query(string $sql, array $parameters): PDOStatement
    {
        $query = $this->db->prepare($sql);
        foreach ($parameters as $index => $value) {
            $type = match (true) {
                is_int($value) => PDO::PARAM_INT,
                $value === null => PDO::PARAM_NULL,
                default => PDO::PARAM_STR,
            };
            $query->bindValue($index + 1, $value, $type);
        }
        $query->execute();

        return $query;
    }
}
