<?php

declare(strict_types=1);

namespace App\Development;

use App\Auth\Scopes;
use App\Authoring\Cursor;
use App\Authoring\DraftError;
use App\Database\Connection;
use PDO;
use PDOStatement;
use Throwable;

/**
 * Entwicklungsaufträge in der gemeinsamen Tabelle `jobs` (ADR-055). Rechte des Tokens prüft der Aufrufer, hier
 * entscheiden Betreiberrecht und Besitz des Vorschlags. Eine Übernahme gehört dem Konto, nicht der Verbindung.
 */
final readonly class Board
{
    public const TYPES = ['plan', 'implement', 'content', 'asset'];
    public const STATUSES = ['pending', 'claimed', 'ready', 'blocked', 'failed', 'cancelled'];

    /** Entscheidungen des Betreibers: erlaubte Ausgangszustände und Ziel. */
    public const DECISIONS = [
        'release' => [['claimed'], 'pending'],
        'block' => [['pending', 'claimed'], 'blocked'],
        'unblock' => [['blocked'], 'pending'],
        'reopen' => [['failed'], 'pending'],
        'cancel' => [['pending', 'claimed', 'blocked', 'failed'], 'cancelled'],
    ];

    private const NOTE_REQUIRED = ['block'];
    private const NOTE_LENGTH = 4000;
    private const REASON_LENGTH = 500;
    /** Höchstlänge je Textfeld im Ergebnis, bei Listen je Eintrag. */
    private const RESULT_TEXTS = ['summary' => 4000, 'commit' => 200];
    private const RESULT_LISTS = ['evidence' => 1000, 'refs' => 1000];
    private const RESULT_LIST_ITEMS = 50;
    private const MAX_ATTEMPTS = 3;
    private const LEASE = '2 HOUR';
    private const PAGE_SIZE = 50;
    private const CLAIM_CANDIDATES = 20;
    private const IS_DEVELOPMENT = "j.type IN ('plan','implement','content','asset')";
    /** Ein gescheiterter Medienauftrag lässt sich nicht neu öffnen und zählt deshalb nicht mehr als offen. */
    public const IS_OPEN = "(j.status NOT IN ('ready','cancelled') AND (j.status <> 'failed' OR " . self::IS_DEVELOPMENT . '))';
    /** Vorgänger, die nie mehr fertig werden. */
    private const IS_GONE = "(j.status = 'cancelled' OR (j.status = 'failed' AND NOT " . self::IS_DEVELOPMENT . '))';

    private PDO $db;
    private bool $isOperator;

    public function __construct(private int $accountId)
    {
        $this->db = Connection::pdo();
        $this->isOperator = Scopes::isOperator($accountId);
    }

    private function query(string $sql, array $params = []): PDOStatement
    {
        $query = $this->db->prepare($sql);
        $query->execute($params);
        return $query;
    }

    /**
     * Rahmen für alle schreibenden Aufrufe: Die Kontosperre reiht Aufrufe desselben Kontos hintereinander, damit ein
     * Wiederholschutz im Rahmen greift. In einer offenen Transaktion läuft die Aktion darin mit.
     */
    public function locked(callable $action): mixed
    {
        if (!$this->isOperator) {
            throw new DraftError('forbidden', '');
        }
        if ($this->db->inTransaction()) {
            return $action();
        }
        $this->releaseExpired();
        return $this->transaction(function () use ($action): mixed {
            $this->query('SELECT id FROM users WHERE id = ? FOR UPDATE', [$this->accountId]);
            return $action();
        });
    }

    private function transaction(callable $action): mixed
    {
        $this->db->beginTransaction();
        try {
            $result = $action();
            $this->db->commit();
            return $result;
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $error;
        }
    }

    /** Ohne Sperre suchen und je Zeile einzeln umstellen, damit niemand auf fremde Aufträge wartet. */
    private function releaseExpired(): void
    {
        $expired = "j.status = 'claimed' AND j.lease_until <= UTC_TIMESTAMP(6)";
        $ids = $this->query('SELECT j.job_id FROM jobs j WHERE ' . self::IS_DEVELOPMENT . " AND $expired")->fetchAll(PDO::FETCH_COLUMN);
        foreach ($ids as $id) {
            $this->transaction(function () use ($id, $expired): void {
                $job = $this->query("SELECT j.*, $expired AS expired FROM jobs j WHERE j.job_id = ? FOR UPDATE", [$id])->fetch();
                if (!$job || !$job['expired']) {
                    return;
                }
                $isFinal = $job['attempts'] >= self::MAX_ATTEMPTS;
                $this->move($job, $isFinal ? 'failed' : 'pending', $isFinal ? ['error' => 'lease_expired'] : []);
                $this->record($id, 'expire', null, isServer: true);
            });
        }
    }

    /** Ältester Auftrag der höchsten Priorität oder genau die gewünschte ID. Bei leeren Queues ist job_id null. */
    public function claim(array $types, ?string $jobId = null): array
    {
        return $this->locked(function () use ($types, $jobId): array {
            $types = array_values(array_unique($types));
            if ($jobId !== null) {
                if (!preg_match('/^[a-f0-9]{32}$/D', $jobId)) {
                    throw new DraftError('not_found', '/job_id');
                }
                $job = $this->find($jobId, true);
                if (!in_array($job['type'], $types, true)) {
                    throw new DraftError('invalid_types', '/types', hint: "Der gewählte Auftrag hat den Typ {$job['type']}.");
                }
                if ($job['status'] !== 'pending') {
                    throw $this->invalidTransition($job);
                }
                $predecessor = $this->query(
                    "SELECT p.job_id FROM job_dependencies d JOIN jobs p ON p.job_id = d.depends_on
                     WHERE d.job_id = ? AND p.status <> 'ready' LIMIT 1 FOR UPDATE",
                    [$jobId],
                )->fetchColumn();
                if ($predecessor !== false) {
                    throw new DraftError('dependency_not_ready', '/job_id', hint: "Der Vorgänger $predecessor ist noch nicht fertig.");
                }
                if ($job['proposal_id'] !== null && $this->query(
                    "SELECT document_id FROM development_proposals WHERE document_id = ? AND status = 'rejected'",
                    [$job['proposal_id']],
                )->fetchColumn() !== false) {
                    throw new DraftError('proposal_rejected', '/job_id', hint: 'Der zugehörige Vorschlag wurde abgelehnt.');
                }
                return $this->claimFound($job);
            }
            $slots = implode(',', array_fill(0, count($types), '?'));
            // Erst lesen, dann einzeln sperren: Eine sperrende Suche hielte auch übersprungene Aufträge fest.
            $ids = $this->query(
                "SELECT j.job_id FROM jobs j WHERE j.type IN ($slots) AND j.status = 'pending'
                 AND NOT EXISTS (SELECT 1 FROM job_dependencies d JOIN jobs p ON p.job_id = d.depends_on
                     WHERE d.job_id = j.job_id AND p.status <> 'ready')
                 AND NOT EXISTS (SELECT 1 FROM development_proposals v
                     WHERE v.document_id = j.proposal_id AND v.status = 'rejected')
                 ORDER BY j.priority, j.created_at, j.job_id LIMIT " . self::CLAIM_CANDIDATES,
                $types,
            )->fetchAll(PDO::FETCH_COLUMN);
            foreach ($ids as $id) {
                $job = $this->find($id, true);
                if ($job['status'] !== 'pending') {
                    continue;
                }
                return $this->claimFound($job);
            }
            return ['job_id' => null];
        });
    }

    /** Der Auftrag ist gesperrt und übernehmbar. */
    private function claimFound(array $job): array
    {
        $id = $job['job_id'];
        $this->move($job, 'claimed', ['attempts' => $job['attempts'] + 1, 'claimed_by' => $this->accountId]);
        $this->extendLease($id);
        $this->record($id, 'claim', null);
        return $this->get($id);
    }

    public function heartbeat(string $id, ?string $note): array
    {
        $note = self::note($note);
        return $this->locked(function () use ($id, $note): array {
            $this->held($id);
            $this->extendLease($id);
            $this->record($id, 'heartbeat', $note);
            return $this->get($id);
        });
    }

    public function complete(string $id, array $result): array
    {
        $result = self::result($result);
        return $this->locked(function () use ($id, $result): array {
            $this->move($this->held($id), 'ready', [
                'result' => json_encode($result, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
                'error' => null,
            ]);
            $this->record($id, 'complete', $result['summary']);
            return $this->get($id);
        });
    }

    public function fail(string $id, string $reason, bool $isRetryable): array
    {
        $reason = trim($reason);
        if ($reason === '' || mb_strlen($reason) > self::REASON_LENGTH) {
            throw new DraftError('invalid_reason', '/reason', hint: 'Grund mit 1 bis ' . self::REASON_LENGTH . ' Zeichen angeben.');
        }
        return $this->locked(function () use ($id, $reason, $isRetryable): array {
            $job = $this->held($id);
            $isRetried = $isRetryable && $job['attempts'] < self::MAX_ATTEMPTS;
            $this->move($job, $isRetried ? 'pending' : 'failed', ['error' => $reason]);
            $this->record($id, 'fail', $reason);
            return $this->get($id);
        });
    }

    /**
     * Nur innerhalb von `locked`. `$position` hält die Reihenfolge von Aufträgen, die zusammen entstehen.
     *
     * @param array{title: string, description: string, acceptance: string} $input
     * @param list<string> $dependsOn geprüft mit `requirePredecessors`
     */
    public function create(
        string $type,
        array $input,
        string $status,
        int $priority,
        ?string $proposal,
        array $dependsOn = [],
        int $position = 0,
    ): string {
        $id = bin2hex(random_bytes(16));
        $this->query(
            'INSERT INTO jobs (job_id, user_id, type, input, status, priority, proposal_id, created_at, updated_at)
             VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP(6) + INTERVAL ? MICROSECOND,UTC_TIMESTAMP(6))',
            [
                $id, $this->accountId, $type, json_encode($input, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
                $status, $priority, $proposal, $position,
            ],
        );
        foreach ($dependsOn as $predecessor) {
            $this->query('INSERT INTO job_dependencies (job_id, depends_on) VALUES (?,?)', [$id, $predecessor]);
        }
        $this->record($id, 'create', null);
        return $id;
    }

    /**
     * Vorgänger müssen zum selben Vorschlag gehören und noch fertig werden können. Die Zeilen bleiben gesperrt, damit
     * niemand sie abbricht, bevor der abhängige Auftrag steht.
     *
     * @param list<string> $ids
     */
    public function requirePredecessors(array $ids, ?string $proposal, string $path): void
    {
        foreach ($ids as $id) {
            $row = $this->query(
                'SELECT j.job_id, ' . self::IS_GONE . ' AS gone FROM jobs j WHERE j.job_id = ? AND j.proposal_id <=> ?
                 AND (j.proposal_id IS NOT NULL OR ' . self::IS_DEVELOPMENT . ') FOR UPDATE',
                [$id, $proposal],
            )->fetch();
            // MySQL ignoriert bei ascii_bin nachgestellte Leerzeichen.
            if (!$row || $row['job_id'] !== $id || $row['gone']) {
                throw new DraftError('invalid_dependency', $path, hint: 'Vorgänger sind Aufträge desselben Vorschlags, die '
                    . 'weder abgebrochen sind noch durch den neuen Plan ersetzt werden. Aufträge ohne Vorschlag hängen nur voneinander ab.');
            }
        }
    }

    /** Bricht noch nie übernommene Aufträge eines früheren Plans ab und nennt ihre Zahl. Nur innerhalb von `locked`. */
    public function cancelPlanned(string $proposal, string $note): int
    {
        $untouched = "j.status = 'pending' AND j.attempts = 0 AND JSON_EXTRACT(j.input, '$.from_plan') IS NOT NULL";
        return $this->cancelAll($this->lockProposalJobs($proposal, $untouched, 'DESC'), $note);
    }

    /** Bricht alle offenen Aufträge eines Vorschlags ab, auch die für Medien. Nur innerhalb von `locked`. */
    public function cancelOpen(string $proposal, string $note): int
    {
        return $this->cancelAll($this->lockProposalJobs($proposal, self::IS_OPEN, 'DESC'), $note);
    }

    /** Jüngste zuerst: So ist ein abhängiger Auftrag schon abgebrochen, bevor sein Vorgänger wegfällt. */
    private function cancelAll(array $jobs, string $note): int
    {
        foreach ($jobs as $job) {
            if (in_array($job['type'], self::TYPES, true)) {
                $this->decide($job['job_id'], 'cancel', $note);
                continue;
            }
            $this->move($job, 'cancelled', ['claimed_family' => null]);
            $this->query("UPDATE scene_builds SET status = 'failed' WHERE job_id = ? AND status = 'pending'", [$job['job_id']]);
            $this->record($job['job_id'], 'cancel', $note);
        }
        return count($jobs);
    }

    private function lockProposalJobs(string $proposal, string $condition, string $order): array
    {
        return $this->query(
            "SELECT j.* FROM jobs j WHERE j.proposal_id = ? AND $condition ORDER BY j.created_at $order, j.job_id $order FOR UPDATE",
            [$proposal],
        )->fetchAll();
    }

    /**
     * Aufträge eines Vorschlags in Kurzform, auch die für Medien, ohne abgebrochene. Ob das Konto den Vorschlag sehen
     * darf, prüft der Aufrufer.
     */
    public function ofProposal(string $proposal): array
    {
        $this->refresh();
        $rows = $this->query(
            "SELECT j.* FROM jobs j WHERE j.proposal_id = ? AND j.status <> 'cancelled' ORDER BY j.created_at, j.job_id",
            [$proposal],
        )->fetchAll();
        $dependencies = $this->dependencies(array_column($rows, 'job_id'));
        return array_map(fn (array $row): array => [
            'job_id' => $row['job_id'],
            'type' => $row['type'],
            'status' => $row['status'],
            'title' => self::title($row),
            'priority' => $row['priority'],
            'depends_on' => array_column($dependencies[$row['job_id']] ?? [], 'job_id'),
            'actions' => in_array($row['type'], self::TYPES, true) ? $this->actions($row['status']) : [],
        ], $rows);
    }

    /** @param key-of<self::DECISIONS> $action */
    public function decide(string $id, string $action, ?string $note): array
    {
        $note = self::note($note);
        if ($note === null && in_array($action, self::NOTE_REQUIRED, true)) {
            throw new DraftError('invalid_note', '/note', hint: "$action braucht eine Notiz, was zu tun ist.");
        }
        return $this->locked(function () use ($id, $action, $note): array {
            $job = $this->find($id, true);
            [$from, $target] = self::DECISIONS[$action];
            if (!in_array($job['status'], $from, true)) {
                throw $this->invalidTransition($job);
            }
            // Eine Entscheidung des Betreibers eröffnet neue Versuche.
            $this->move($job, $target, $target === 'pending' ? ['attempts' => 0, 'error' => null] : []);
            if ($target === 'pending') {
                $this->dropGonePredecessors($id);
            }
            $this->record($id, $action, $note);
            if ($action === 'cancel') {
                $this->blockDependents($job);
            }
            return $this->get($id);
        });
    }

    /** Wer einen Auftrag zurücklegt oder fortsetzt, entscheidet damit, dass er ohne weggefallene Vorgänger laufen soll. */
    private function dropGonePredecessors(string $id): void
    {
        $this->query(
            'DELETE d FROM job_dependencies d JOIN jobs j ON j.job_id = d.depends_on WHERE d.job_id = ? AND ' . self::IS_GONE,
            [$id],
        );
    }

    /** Ohne diesen Halt bliebe ein offener Auftrag unbemerkt liegen, weil sein Vorgänger nie mehr fertig wird. */
    private function blockDependents(array $job): void
    {
        $ids = $this->query('SELECT job_id FROM job_dependencies WHERE depends_on = ? FOR UPDATE', [$job['job_id']])
            ->fetchAll(PDO::FETCH_COLUMN);
        foreach ($ids as $id) {
            $dependent = $this->find($id, true);
            if ($dependent['status'] === 'pending') {
                $this->move($dependent, 'blocked');
                $this->record($id, 'block', 'Vorgänger abgebrochen: ' . self::title($job), isServer: true);
            }
        }
    }

    public function get(string $id): array
    {
        $this->refresh();
        $row = $this->find($id);
        $events = $this->query('SELECT kind, user_id, note, created_at FROM job_events WHERE job_id = ? ORDER BY event_id', [$id])->fetchAll();
        return $this->describe($row, $this->dependencies([$id])[$id] ?? []) + [
            'input' => json_decode($row['input'], true, flags: JSON_THROW_ON_ERROR),
            'result' => json_decode($row['result'] ?? 'null', true, flags: JSON_THROW_ON_ERROR),
            'events' => array_map(static fn (array $event): array => [
                'kind' => $event['kind'],
                'account_id' => $event['user_id'] === null ? null : (string) $event['user_id'],
                'note' => $event['note'],
                'created_at' => $event['created_at'],
            ], $events),
        ];
    }

    /**
     * Entwicklungsaufträge, die auf diesen warten, in der Reihenfolge ihres Entstehens. Ob das Konto den Auftrag selbst
     * sehen darf, prüft der Aufrufer mit `get`.
     *
     * @return list<array{job_id: string, type: string, status: string, title: string}>
     */
    public function successors(string $id): array
    {
        [$sql, $params] = $this->visible();
        $rows = $this->query(
            "$sql AND j.job_id IN (SELECT job_id FROM job_dependencies WHERE depends_on = ?) ORDER BY j.created_at, j.job_id",
            [...$params, $id],
        )->fetchAll();
        return array_map(static fn (array $row): array => [
            'job_id' => $row['job_id'], 'type' => $row['type'], 'status' => $row['status'], 'title' => self::title($row),
        ], $rows);
    }

    /** Neueste zuerst. */
    public function list(?string $status = null, ?string $proposal = null, ?string $cursor = null): array
    {
        $this->refresh();
        [$sql, $params] = $this->visible();
        foreach (['status' => $status, 'proposal_id' => $proposal] as $column => $value) {
            if ($value !== null) {
                $sql .= " AND j.$column = ?";
                $params[] = $value;
            }
        }
        $binding = ['development', $this->accountId, $status, $proposal];
        if ($cursor !== null) {
            $last = $this->find(Cursor::decode($binding, $cursor));
            $sql .= ' AND (j.created_at, j.job_id) < (?, ?)';
            array_push($params, $last['created_at'], $last['job_id']);
        }
        $rows = $this->query("$sql ORDER BY j.created_at DESC, j.job_id DESC LIMIT " . (self::PAGE_SIZE + 1), $params)->fetchAll();
        $page = array_slice($rows, 0, self::PAGE_SIZE);
        $dependencies = $this->dependencies(array_column($page, 'job_id'));
        return [
            'items' => array_map(fn (array $row): array => $this->describe($row, $dependencies[$row['job_id']] ?? []), $page),
            'next_cursor' => count($rows) > self::PAGE_SIZE ? Cursor::encode($binding, end($page)['job_id']) : null,
        ];
    }

    /** @return array<string, int> Zahl der sichtbaren Entwicklungsaufträge je Zustand */
    public function statusCounts(): array
    {
        $this->refresh();
        [$sql, $params] = $this->visible();
        $counts = $this->query("SELECT status, COUNT(*) FROM ($sql) AS listed GROUP BY status", $params)
            ->fetchAll(PDO::FETCH_KEY_PAIR);
        return array_map(intval(...), $counts);
    }

    /** Abgelaufene Übernahmen zurücklegen, damit gelesene Zustände stimmen. */
    public function refresh(): void
    {
        if (!$this->db->inTransaction()) {
            $this->releaseExpired();
        }
    }

    /** Betreiber sehen alle Entwicklungsaufträge, Autoren die aus eigenen Vorschlägen. */
    private function visible(): array
    {
        $sql = 'SELECT j.* FROM jobs j WHERE ' . self::IS_DEVELOPMENT;
        return $this->isOperator
            ? [$sql, []]
            : ["$sql AND j.proposal_id IN (SELECT document_id FROM documents WHERE owner_id = ?)", [$this->accountId]];
    }

    private function find(string $id, bool $lock = false): array
    {
        [$sql, $params] = $this->visible();
        return $this->query("$sql AND j.job_id = ?" . ($lock ? ' FOR UPDATE' : ''), [...$params, $id])
            ->fetch() ?: throw new DraftError('not_found', '/job_id');
    }

    /** Gesperrter Auftrag, den das eigene Konto gerade in Arbeit hat. */
    private function held(string $id): array
    {
        $job = $this->find($id, true);
        if ($job['status'] !== 'claimed') {
            throw $this->invalidTransition($job);
        }
        if ($job['claimed_by'] !== $this->accountId) {
            throw new DraftError('claimed_by_other', '/job_id', hint: 'Ein anderes Konto hat den Auftrag übernommen.');
        }
        return $job;
    }

    private function invalidTransition(array $job): DraftError
    {
        return new DraftError(
            'invalid_transition',
            '/job_id',
            hint: "Der Auftrag steht auf {$job['status']}. actions nennt die Entscheidungen, die jetzt mit review_job möglich sind.",
            details: ['status' => $job['status'], 'actions' => $this->actions($job['status'])],
        );
    }

    /** Einzige Stelle, die den Zustand ändert. Jeder Wechsel beendet die Übernahme, nur `claim` setzt sie neu. */
    private function move(array $job, string $status, array $fields = []): void
    {
        $fields += ['claimed_by' => null, 'lease_until' => null];
        $fields['status'] = $status;
        $assignments = implode(', ', array_map(static fn (string $column): string => "$column = ?", array_keys($fields)));
        $this->query(
            "UPDATE jobs SET $assignments, updated_at = UTC_TIMESTAMP(6) WHERE job_id = ?",
            [...array_values($fields), $job['job_id']],
        );
    }

    private function extendLease(string $id): void
    {
        $this->query(
            'UPDATE jobs SET lease_until = UTC_TIMESTAMP(6) + INTERVAL ' . self::LEASE . ', updated_at = UTC_TIMESTAMP(6) WHERE job_id = ?',
            [$id],
        );
    }

    private function record(string $id, string $kind, ?string $note, bool $isServer = false): void
    {
        $this->query(
            'INSERT INTO job_events (job_id, user_id, kind, note, created_at) VALUES (?,?,?,?,UTC_TIMESTAMP(6))',
            [$id, $isServer ? null : $this->accountId, $kind, $note],
        );
    }

    /** @return array<string, list<array<string, string>>> */
    private function dependencies(array $ids): array
    {
        if ($ids === []) {
            return [];
        }
        $slots = implode(',', array_fill(0, count($ids), '?'));
        $rows = $this->query(
            "SELECT d.job_id, p.job_id AS depends_on, p.type, p.status, p.input FROM job_dependencies d
             JOIN jobs p ON p.job_id = d.depends_on WHERE d.job_id IN ($slots) ORDER BY p.created_at, p.job_id",
            $ids,
        )->fetchAll();
        $result = [];
        foreach ($rows as $row) {
            $result[$row['job_id']][] = [
                'job_id' => $row['depends_on'], 'type' => $row['type'], 'status' => $row['status'], 'title' => self::title($row),
            ];
        }
        return $result;
    }

    private function describe(array $row, array $dependencies): array
    {
        return [
            'job_id' => $row['job_id'],
            'type' => $row['type'],
            'status' => $row['status'],
            'title' => self::title($row),
            'priority' => $row['priority'],
            'proposal_id' => $row['proposal_id'],
            'attempts' => $row['attempts'],
            'lease_until' => $row['lease_until'],
            'claimed_by' => $row['claimed_by'] === null ? null : (string) $row['claimed_by'],
            'error' => $row['error'],
            'created_at' => $row['created_at'],
            'updated_at' => $row['updated_at'],
            'depends_on' => $dependencies,
            'actions' => $this->actions($row['status']),
        ];
    }

    /** @return list<string> */
    private function actions(string $status): array
    {
        return $this->isOperator
            ? array_keys(array_filter(self::DECISIONS, static fn (array $decision): bool => in_array($status, $decision[0], true)))
            : [];
    }

    /** Medienaufträge haben keinen Titel, bei ihnen steht der Anfang des Prompts oder die Rolle. */
    private static function title(array $row): string
    {
        $input = json_decode($row['input'], true, flags: JSON_THROW_ON_ERROR);
        return $input['title'] ?? mb_strimwidth($input['prompt'] ?? $input['role'], 0, 160, '…', 'UTF-8');
    }

    private static function note(?string $note): ?string
    {
        $note = trim($note ?? '');
        if (mb_strlen($note) > self::NOTE_LENGTH) {
            throw new DraftError('invalid_note', '/note', hint: 'Höchstens ' . self::NOTE_LENGTH . ' Zeichen.');
        }
        return $note === '' ? null : $note;
    }

    private static function result(array $result): array
    {
        if (!isset($result['summary'])) {
            throw new DraftError('invalid_result', '/result/summary', hint: 'summary beschreibt, was erledigt ist.');
        }
        foreach ($result as $field => $value) {
            $isValid = match (true) {
                isset(self::RESULT_TEXTS[$field]) => self::isText($value, self::RESULT_TEXTS[$field]),
                isset(self::RESULT_LISTS[$field]) => is_array($value) && array_is_list($value) && count($value) <= self::RESULT_LIST_ITEMS
                    && array_all($value, static fn (mixed $item): bool => self::isText($item, self::RESULT_LISTS[$field])),
                default => false,
            };
            if (!$isValid) {
                throw new DraftError('invalid_result', "/result/$field", hint: 'Erlaubt sind summary (Text bis 4000 Zeichen), '
                    . 'commit (Text bis 200) sowie evidence und refs (Listen mit bis zu 50 Texten je 1000 Zeichen).');
            }
        }
        return $result;
    }

    private static function isText(mixed $value, int $length): bool
    {
        return is_string($value) && trim($value) !== '' && mb_strlen($value) <= $length;
    }
}
