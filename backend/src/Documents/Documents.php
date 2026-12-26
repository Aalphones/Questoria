<?php

declare(strict_types=1);

namespace App\Documents;

use App\Auth\Audit;
use App\Auth\Scopes;
use App\Authoring\DraftError;
use App\Database\Connection;
use App\Development\Proposals;
use DomainException;
use PDO;
use PDOStatement;
use Throwable;

/**
 * Konzepte und Leitfäden als Dokumente mit Versionen (ADR-048). Rechte des Tokens prüft die MCP-Registry, hier
 * entscheiden Besitz und Betreiberrecht.
 */
final readonly class Documents
{
    public const BODY_BYTES = 131072;
    private const TITLE_LENGTH = 120;
    private const SUMMARY_LENGTH = 300;
    private const SLUG_LENGTH = 60;
    private const NOTE_LENGTH = 500;
    private const CONCEPTS_PER_ACCOUNT = 100;
    private const OPEN_PROPOSALS_PER_ACCOUNT = 10;
    private const VERSIONS_PER_DOCUMENT = 100;
    private const ISO = "'%Y-%m-%dT%H:%i:%sZ'";

    private PDO $db;

    public function __construct(public int $accountId)
    {
        $this->db = Connection::pdo();
    }

    public function query(string $sql, array $params): PDOStatement
    {
        $query = $this->db->prepare($sql);
        $query->execute($params);
        return $query;
    }

    /**
     * Sperrt zuerst die Kontozeile. Konzepte ändert nur ihr Eigentümer, deshalb laufen Versionsvergleich, Obergrenzen,
     * Speicherkontingent und das Löschen des Kontos so nacheinander.
     *
     * @param callable(string): mixed $action erhält den Anmeldenamen
     */
    public function locked(callable $action): mixed
    {
        $this->db->beginTransaction();
        try {
            $username = $this->query(
                'SELECT username FROM users WHERE id = ? AND blocked_at IS NULL FOR UPDATE',
                [$this->accountId],
            )->fetchColumn();
            if ($username === false) {
                throw new DomainException('not_found');
            }
            $result = $action($username);
            $this->db->commit();
            return $result;
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $error;
        }
    }

    /** Dieselbe Anfrage mit demselben Schlüssel liefert die gespeicherte Antwort. Nur innerhalb von `locked`. */
    public function once(string $key, array $input, callable $action): array
    {
        if (trim($key) === '' || strlen($key) > 255) {
            throw new DraftError('invalid_key', '/idempotency_key');
        }
        $hash = hash('sha256', json_encode($input, JSON_THROW_ON_ERROR), true);
        $row = $this->query(
            'SELECT request_hash, response FROM document_requests WHERE user_id = ? AND idempotency_key = ?',
            [$this->accountId, $key],
        )->fetch();
        if ($row) {
            if ($row['request_hash'] !== $hash) {
                throw new DraftError('key_reused', '/idempotency_key', hint: 'Für eine andere Änderung einen neuen Schlüssel verwenden.');
            }
            return json_decode($row['response'], true, flags: JSON_THROW_ON_ERROR);
        }
        $result = $action();
        $this->query(
            'INSERT INTO document_requests (user_id, idempotency_key, request_hash, response) VALUES (?, ?, ?, ?)',
            [$this->accountId, $key, $hash, json_encode($result, JSON_THROW_ON_ERROR)],
        );
        return $result;
    }

    /** `owner_name` ist nur für den Browser bestimmt, Agenten bekommen Kontonummern. */
    public function concepts(bool $isAll): array
    {
        if ($isAll && !Scopes::isOperator($this->accountId)) {
            throw new DomainException('forbidden');
        }
        return $this->query(
            'SELECT d.document_id AS concept_id, d.title, d.version, d.world_id, CAST(d.owner_id AS CHAR) AS account_id,
             u.username AS owner_name, DATE_FORMAT(d.updated_at, ' . self::ISO . ") AS updated_at
             FROM documents d JOIN users u ON u.id = d.owner_id
             WHERE d.kind = 'concept'" . ($isAll ? '' : ' AND d.owner_id = ?') . ' ORDER BY d.updated_at DESC, d.document_id',
            $isAll ? [] : [$this->accountId],
        )->fetchAll();
    }

    public function concept(string $id, ?int $version = null): array
    {
        $document = $this->readableConcept($id);
        $text = $this->version($id, $version ?? $document['version']);
        return [
            'concept_id' => $id, 'title' => $text['title'], 'body' => $text['body'], 'version' => $text['version'],
            'current_version' => $document['version'], 'world_id' => $document['world_id'],
            'account_id' => (string) $document['owner_id'], 'owner_name' => $document['owner_name'],
            'updated_at' => $document['updated_at'],
            'versions' => $this->query(
                'SELECT version, title, note, source, DATE_FORMAT(created_at, ' . self::ISO . ') AS created_at
                 FROM document_versions WHERE document_id = ? ORDER BY version DESC',
                [$id],
            )->fetchAll(),
        ];
    }

    public function conceptVersion(string $id, int $version): array
    {
        $this->readableConcept($id);
        return $this->version($id, $version);
    }

    private function version(string $id, int $version): array
    {
        return $this->query(
            'SELECT version, title, body, note, source, DATE_FORMAT(created_at, ' . self::ISO . ') AS created_at
             FROM document_versions WHERE document_id = ? AND version = ?',
            [$id, $version],
        )->fetch() ?: throw new DomainException('not_found');
    }

    /** Eigentümer und Betreiber lesen. Für alle anderen gibt es das Konzept nicht. */
    public function readableConcept(string $id): array
    {
        $row = $this->findConcept($id);
        if (!$row || ($row['owner_id'] !== $this->accountId && !Scopes::isOperator($this->accountId))) {
            throw new DomainException('not_found');
        }
        return $row;
    }

    /** Ändern darf nur der Eigentümer. Der Betreiber kennt das Konzept, deshalb erfährt er den Grund. */
    public function ownConcept(string $id): array
    {
        $row = $this->findConcept($id);
        if ($row && $row['owner_id'] === $this->accountId) {
            return $row;
        }
        throw new DomainException($row && Scopes::isOperator($this->accountId) ? 'forbidden' : 'not_found');
    }

    private function findConcept(string $id): ?array
    {
        if (!preg_match('/^[a-f0-9]{32}$/D', $id)) {
            return null;
        }
        return $this->query(
            'SELECT d.owner_id, u.username AS owner_name, d.title, d.version, d.world_id,
             DATE_FORMAT(d.updated_at, ' . self::ISO . ") AS updated_at
             FROM documents d JOIN users u ON u.id = d.owner_id
             WHERE d.document_id = ? AND d.kind = 'concept'",
            [$id],
        )->fetch() ?: null;
    }

    /**
     * Ohne `concept_id` entsteht ein neues Konzept, sonst die nächste Version. Fehlt `world_id`, bleibt die Zuordnung,
     * leer oder null löst sie.
     *
     * @param array{concept_id?: string, expected_version: int, title: string, body: string, note?: string, world_id?: ?string} $input
     * @return array{concept_id: string, version: int}
     */
    public function saveConcept(array $input, string $source, ?string $key = null): array
    {
        $title = self::checkTitle($input['title']);
        self::checkBody($input['body']);
        $note = self::checkNote($input['note'] ?? '');
        return $this->locked(function (string $username) use ($input, $title, $note, $source, $key): array {
            $save = function () use ($input, $title, $note, $source, $username): array {
                $id = $input['concept_id'] ?? null;
                if ($id === null) {
                    $id = $this->createConcept($input['expected_version'], $title);
                    $version = 1;
                } else {
                    $current = $this->ownConcept($id)['version'];
                    self::checkVersion($current, $input['expected_version'], '/expected_version');
                    $version = $current + 1;
                }
                if (array_key_exists('world_id', $input)) {
                    $this->linkWorld($id, $input['world_id']);
                }
                $text = ['title' => $title, 'body' => $input['body'], 'note' => $note];
                $this->writeVersion($id, $version, $text, $source, ['id' => $this->accountId, 'name' => $username]);
                return ['concept_id' => $id, 'version' => $version];
            };
            return $key === null ? $save() : $this->once($key, ['save_concept', $input], $save);
        });
    }

    private function createConcept(int $expected, string $title): string
    {
        if ($expected !== 0) {
            throw new DraftError('invalid_version', '/expected_version', hint: 'Für ein neues Konzept expected_version 0 senden.');
        }
        $count = $this->query("SELECT COUNT(*) FROM documents WHERE owner_id = ? AND kind = 'concept'", [$this->accountId]);
        if ($count->fetchColumn() >= self::CONCEPTS_PER_ACCOUNT) {
            throw new DraftError(
                'limit_reached',
                '/concept_id',
                hint: 'Höchstens ' . self::CONCEPTS_PER_ACCOUNT . ' Konzepte je Konto. Nicht mehr benötigte im Browser löschen.',
            );
        }
        $id = bin2hex(random_bytes(16));
        $this->query(
            "INSERT INTO documents (document_id, kind, owner_id, title, version, created_at, updated_at)
             VALUES (?, 'concept', ?, ?, 1, UTC_TIMESTAMP(), UTC_TIMESTAMP(6))",
            [$id, $this->accountId, $title],
        );
        return $id;
    }

    private static function checkVersion(int $current, int $expected, string $path): void
    {
        if ($current !== $expected) {
            throw new DraftError(
                'revision_conflict',
                $path,
                $current,
                'Das Dokument wurde inzwischen geändert. Aktuelle Fassung lesen und Änderungen abgleichen.',
            );
        }
    }

    private function linkWorld(string $id, ?string $world): void
    {
        $world = $world === '' ? null : $world;
        if ($world !== null) {
            $own = $this->query('SELECT world_id FROM worlds WHERE world_id = ? AND owner_id = ?', [$world, $this->accountId]);
            // MySQL ignoriert bei ascii_bin nachgestellte Leerzeichen.
            if ($own->fetchColumn() !== $world) {
                throw new DraftError('invalid_world', '/world_id', hint: 'Nur eine eigene Welt lässt sich verknüpfen.');
            }
        }
        $this->query('UPDATE documents SET world_id = ? WHERE document_id = ?', [$world, $id]);
    }

    /**
     * @param array{title: string, body: string, note: string} $text
     * @param array{id: ?int, name: string} $author
     */
    private function writeVersion(
        string $id,
        int $version,
        array $text,
        string $source,
        array $author,
        ?string $approvedBy = null,
    ): void {
        $this->query(
            'INSERT INTO document_versions
             (document_id, version, title, body, note, author_id, author_name, approved_by_name, source, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())',
            [$id, $version, $text['title'], $text['body'], $text['note'], $author['id'], $author['name'], $approvedBy, $source],
        );
        $this->query(
            'UPDATE documents SET title = ?, version = ?, updated_at = UTC_TIMESTAMP(6) WHERE document_id = ?',
            [$text['title'], $version, $id],
        );
        $this->query(
            'DELETE FROM document_versions WHERE document_id = ? AND version <= ?',
            [$id, max(0, $version - self::VERSIONS_PER_DOCUMENT)],
        );
    }

    /**
     * Dateien liegen auch auf der Platte und verschwinden dort erst nach dem Commit.
     *
     * @param ?string $confirmTitle aktueller Titel als Bestätigung, null ohne Prüfung (der Browser fragt selbst nach)
     */
    public function deleteConcept(string $id, ?string $confirmTitle = null): void
    {
        $files = $this->locked(function () use ($id, $confirmTitle): array {
            $concept = $this->ownConcept($id);
            if ($confirmTitle !== null && $confirmTitle !== $concept['title']) {
                throw new DraftError('invalid_confirmation', '/confirm_title', hint: 'confirm_title muss dem aktuellen Titel entsprechen.');
            }
            (new Proposals($this->accountId))->requireNoOpenJobs($id);
            $files = $this->query('SELECT file_id FROM document_files WHERE document_id = ?', [$id])->fetchAll(PDO::FETCH_COLUMN);
            $this->query('DELETE FROM documents WHERE document_id = ?', [$id]);
            $this->audit('concept.delete', $id, $concept['title']);
            return $files;
        });
        ConceptFiles::remove($files);
    }

    public function requireOperator(): void
    {
        if (!Scopes::isOperator($this->accountId)) {
            throw new DomainException('not_found');
        }
    }

    public function guides(): array
    {
        return $this->query(
            'SELECT slug, title, summary, version, DATE_FORMAT(updated_at, ' . self::ISO . ") AS updated_at
             FROM documents WHERE kind = 'guide' AND archived_at IS NULL ORDER BY title, slug",
            [],
        )->fetchAll();
    }

    /** Namen im Verlauf sieht nur der Betreiber im Browser. Alle anderen bekommen Kontonummern. */
    public function guide(string $slug, ?int $version = null, bool $withNames = false): array
    {
        $guide = $this->findGuide($slug);
        if (self::guideVersion($guide) === 0) {
            throw new DomainException('not_found');
        }
        $text = $this->version($guide['document_id'], $version ?? $guide['version']);
        return [
            'slug' => $slug, 'title' => $text['title'], 'summary' => $guide['summary'], 'body' => $text['body'],
            'version' => $text['version'], 'current_version' => $guide['version'], 'updated_at' => $guide['updated_at'],
            'versions' => $this->query(
                'SELECT version, title, note, source, CAST(author_id AS CHAR) AS account_id, '
                . ($withNames ? 'author_name, approved_by_name, ' : '')
                . 'DATE_FORMAT(created_at, ' . self::ISO . ') AS created_at
                 FROM document_versions WHERE document_id = ? ORDER BY version DESC',
                [$guide['document_id']],
            )->fetchAll(),
        ];
    }

    private function findGuide(string $slug, bool $isLocked = false): ?array
    {
        if (!self::isSlug($slug)) {
            return null;
        }
        return $this->query(
            'SELECT document_id, summary, version, archived_at, DATE_FORMAT(updated_at, ' . self::ISO . ") AS updated_at
             FROM documents WHERE slug = ? AND kind = 'guide'" . ($isLocked ? ' FOR UPDATE' : ''),
            [$slug],
        )->fetch() ?: null;
    }

    /** Ein archivierter Leitfaden zählt wie ein fehlender. Neu angelegt führt er seinen Verlauf fort. */
    private static function guideVersion(?array $guide): int
    {
        if ($guide === null || $guide['archived_at'] !== null) {
            return 0;
        }
        return $guide['version'];
    }

    /**
     * @param array{title: string, summary: string, body: string, note: string, expected_version: int} $input
     * @return array{slug: string, version: int}
     */
    public function saveGuide(string $slug, array $input, string $source = 'browser', ?string $key = null): array
    {
        $this->requireOperator();
        self::checkSlug($slug);
        $text = self::checkGuideText($input);
        return $this->locked(function (string $username) use ($slug, $input, $text, $source, $key): array {
            $save = function () use ($slug, $input, $text, $source, $username): array {
                $author = ['id' => $this->accountId, 'name' => $username];
                $saved = $this->writeGuide($slug, $input['expected_version'], '/expected_version', $text, $source, $author);
                $this->audit('guide.save', $slug, $text['note']);
                return ['slug' => $slug, 'version' => $saved['version']];
            };
            return $key === null ? $save() : $this->once($key, ['save_guide', $slug, $input], $save);
        });
    }

    /**
     * Mehrere Betreiber ändern denselben Leitfaden, deshalb ist hier zusätzlich zum Konto die Dokumentzeile gesperrt.
     *
     * @param array{title: string, summary: string, body: string, note: string} $text
     * @param array{id: ?int, name: string} $author
     * @return array{document_id: string, version: int}
     */
    private function writeGuide(
        string $slug,
        int $expected,
        string $path,
        array $text,
        string $source,
        array $author,
        ?string $approvedBy = null,
    ): array {
        $guide = $this->findGuide($slug, true);
        self::checkVersion(self::guideVersion($guide), $expected, $path);
        $id = $guide['document_id'] ?? bin2hex(random_bytes(16));
        $version = ($guide['version'] ?? 0) + 1;
        if ($guide === null) {
            $this->query(
                "INSERT INTO documents (document_id, kind, slug, title, version, created_at, updated_at)
                 VALUES (?, 'guide', ?, ?, 1, UTC_TIMESTAMP(), UTC_TIMESTAMP(6))",
                [$id, $slug, $text['title']],
            );
        }
        $this->writeVersion($id, $version, $text, $source, $author, $approvedBy);
        $this->query('UPDATE documents SET summary = ?, archived_at = NULL WHERE document_id = ?', [$text['summary'], $id]);
        return ['document_id' => $id, 'version' => $version];
    }

    public function archiveGuide(string $slug): void
    {
        $this->requireOperator();
        $this->locked(function () use ($slug): void {
            $guide = $this->findGuide($slug, true);
            if (self::guideVersion($guide) === 0) {
                throw new DomainException('not_found');
            }
            $this->query('UPDATE documents SET archived_at = UTC_TIMESTAMP() WHERE document_id = ?', [$guide['document_id']]);
            $this->audit('guide.archive', $slug);
        });
    }

    /**
     * Ein Vorschlag ändert den Leitfaden nicht. Das tut erst `decideProposal`.
     *
     * @param array{slug: string, title: string, summary: string, body: string, base_version: int, note: string} $input
     * @return array{proposal_id: string, status: string}
     */
    public function proposeGuide(array $input, string $key): array
    {
        self::checkSlug($input['slug']);
        $text = self::checkGuideText($input);
        if ($text['note'] === '') {
            throw new DraftError('invalid_note', '/note', hint: 'Sagen, was sich ändert und warum. Danach entscheidet der Betreiber.');
        }
        return $this->locked(fn (string $username): array => $this->once(
            $key,
            ['propose_guide_change', $input],
            fn (): array => $this->createProposal($input['slug'], $input['base_version'], $text, $username),
        ));
    }

    private function createProposal(string $slug, int $base, array $text, string $username): array
    {
        $guide = $this->findGuide($slug);
        $current = self::guideVersion($guide);
        if ($current === 0 && $base > 0) {
            throw new DraftError('not_found', '/slug', hint: 'Diesen Leitfaden gibt es nicht. Für einen neuen base_version 0 senden.');
        }
        self::checkVersion($current, $base, '/base_version');
        $open = $this->query("SELECT COUNT(*) FROM guide_proposals WHERE author_id = ? AND status = 'open'", [$this->accountId]);
        if ($open->fetchColumn() >= self::OPEN_PROPOSALS_PER_ACCOUNT) {
            throw new DraftError(
                'limit_reached',
                '/slug',
                hint: 'Höchstens ' . self::OPEN_PROPOSALS_PER_ACCOUNT . ' offene Vorschläge je Konto. Zuerst die Entscheidung des Betreibers abwarten.',
            );
        }
        $id = bin2hex(random_bytes(16));
        $this->query(
            'INSERT INTO guide_proposals
             (proposal_id, document_id, slug, title, summary, body, base_version, note, author_id, author_name, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())',
            [
                $id, $guide['document_id'] ?? null, $slug, $text['title'], $text['summary'], $text['body'],
                $base, $text['note'], $this->accountId, $username,
            ],
        );
        return ['proposal_id' => $id, 'status' => 'open'];
    }

    /** Eigene Vorschläge samt Entscheidung, ohne den Namen des Betreibers. */
    public function ownProposals(): array
    {
        return $this->query(
            'SELECT proposal_id, slug, title, base_version, note, status, reason,
             DATE_FORMAT(decided_at, ' . self::ISO . ') AS decided_at, DATE_FORMAT(created_at, ' . self::ISO . ') AS created_at
             FROM guide_proposals WHERE author_id = ? ORDER BY guide_proposals.created_at DESC, proposal_id',
            [$this->accountId],
        )->fetchAll();
    }

    public function openProposals(): array
    {
        $this->requireOperator();
        $proposals = $this->query(
            'SELECT p.proposal_id, p.slug, p.title, p.summary, p.body, p.base_version,
             IF(d.archived_at IS NULL, COALESCE(d.version, 0), 0) AS current_version, p.note,
             CAST(p.author_id AS CHAR) AS account_id, p.author_name, DATE_FORMAT(p.created_at, ' . self::ISO . ") AS created_at
             FROM guide_proposals p LEFT JOIN documents d ON d.slug = p.slug
             WHERE p.status = 'open' ORDER BY p.created_at, p.proposal_id",
            [],
        )->fetchAll();

        // MariaDB liefert den berechneten Wert als Zeichenkette, die Oberfläche vergleicht ihn mit base_version.
        return array_map(
            static fn (array $proposal): array => [...$proposal, 'current_version' => (int) $proposal['current_version']],
            $proposals,
        );
    }

    /**
     * Übernehmen schreibt die neue Version mit Vorschlagendem und Freigebendem. Ist die Grundlage veraltet, bleibt der
     * Vorschlag offen.
     *
     * @return array{proposal_id: string, slug: string, status: string, version: ?int}
     */
    public function decideProposal(string $id, bool $isApproved, string $reason): array
    {
        $this->requireOperator();
        $reason = self::checkNote($reason, '/reason');
        return $this->locked(function (string $username) use ($id, $isApproved, $reason): array {
            $proposal = $this->query(
                'SELECT proposal_id, document_id, slug, title, summary, body, base_version, note, author_id, author_name, status
                 FROM guide_proposals WHERE proposal_id = ? FOR UPDATE',
                [$id],
            )->fetch();
            // MySQL ignoriert bei ascii_bin nachgestellte Leerzeichen.
            if (!$proposal || $proposal['proposal_id'] !== $id) {
                throw new DomainException('not_found');
            }
            if ($proposal['status'] !== 'open') {
                throw new DraftError('already_decided', '/decision', hint: 'Über diesen Vorschlag wurde schon entschieden.');
            }
            $documentId = $proposal['document_id'];
            $version = null;
            $status = 'rejected';
            $action = 'guide.reject';
            if ($isApproved) {
                $author = ['id' => $proposal['author_id'], 'name' => $proposal['author_name']];
                ['document_id' => $documentId, 'version' => $version] = $this->writeGuide(
                    $proposal['slug'],
                    $proposal['base_version'],
                    '/base_version',
                    $proposal,
                    'mcp',
                    $author,
                    $username,
                );
                $status = 'approved';
                $action = 'guide.approve';
            }
            $this->query(
                'UPDATE guide_proposals SET status = ?, document_id = ?, decided_by_name = ?, decided_at = UTC_TIMESTAMP(), reason = ?
                 WHERE proposal_id = ?',
                [$status, $documentId, $username, self::emptyToNull($reason), $id],
            );
            $this->audit($action, $id, $reason);
            return ['proposal_id' => $id, 'slug' => $proposal['slug'], 'status' => $status, 'version' => $version];
        });
    }

    private function audit(string $action, string $target, string $reason = ''): void
    {
        (new Audit($this->db))->record($this->accountId, $action, $target, self::emptyToNull($reason));
    }

    private static function emptyToNull(string $text): ?string
    {
        if ($text === '') {
            return null;
        }
        return $text;
    }

    private static function isSlug(string $slug): bool
    {
        return strlen($slug) <= self::SLUG_LENGTH && preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D', $slug) === 1;
    }

    private static function checkSlug(string $slug): void
    {
        if (!self::isSlug($slug)) {
            throw new DraftError(
                'invalid_slug',
                '/slug',
                hint: 'Höchstens ' . self::SLUG_LENGTH . ' Kleinbuchstaben und Ziffern, Wörter mit Bindestrich trennen.',
            );
        }
    }

    /** @return array{title: string, summary: string, body: string, note: string} */
    private static function checkGuideText(array $input): array
    {
        $summary = trim($input['summary']);
        if ($summary === '' || mb_strlen($summary) > self::SUMMARY_LENGTH || preg_match('/\p{Cc}/u', $summary)) {
            throw new DraftError(
                'invalid_summary',
                '/summary',
                hint: 'In 1 bis ' . self::SUMMARY_LENGTH . ' Zeichen ohne Zeilenumbruch sagen, wofür der Leitfaden da ist.',
            );
        }
        if (trim($input['body']) === '') {
            throw new DraftError('invalid_body', '/body', hint: 'Der Text darf nicht leer sein.');
        }
        self::checkBody($input['body']);
        return [
            'title' => self::checkTitle($input['title']), 'summary' => $summary, 'body' => $input['body'],
            'note' => self::checkNote($input['note']),
        ];
    }

    private static function checkTitle(string $title): string
    {
        $title = trim($title);
        if ($title === '' || mb_strlen($title) > self::TITLE_LENGTH || preg_match('/\p{Cc}/u', $title)) {
            throw new DraftError('invalid_title', '/title', hint: 'Einen Titel mit 1 bis ' . self::TITLE_LENGTH . ' Zeichen in einer Zeile angeben.');
        }
        return $title;
    }

    private static function checkBody(string $body): void
    {
        if (strlen($body) > self::BODY_BYTES) {
            throw new DraftError('body_too_large', '/body', hint: 'Der Text darf höchstens 128 KiB groß sein.');
        }
    }

    private static function checkNote(string $note, string $path = '/note'): string
    {
        $note = trim($note);
        if (mb_strlen($note) > self::NOTE_LENGTH) {
            throw new DraftError('invalid_note', $path, hint: 'Notiz und Grund dürfen höchstens ' . self::NOTE_LENGTH . ' Zeichen lang sein.');
        }
        return $note;
    }
}
