<?php

declare(strict_types=1);

namespace App\Documents;

use App\Auth\Scopes;
use App\Authoring\DraftError;
use App\Database\Connection;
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
    private const NOTE_LENGTH = 500;
    private const CONCEPTS_PER_ACCOUNT = 100;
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
    private function once(string $key, array $input, callable $action): array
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
            'SELECT d.owner_id, u.username AS owner_name, d.version, d.world_id,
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
                    $version = $this->nextVersion($this->ownConcept($id)['version'], $input['expected_version']);
                }
                if (array_key_exists('world_id', $input)) {
                    $this->linkWorld($id, $input['world_id']);
                }
                $this->writeVersion($id, $version, $title, $input['body'], $note, $source, $username);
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

    private function nextVersion(int $current, int $expected): int
    {
        if ($current !== $expected) {
            throw new DraftError(
                'revision_conflict',
                '/expected_version',
                $current,
                'Das Dokument wurde inzwischen geändert. Aktuelle Fassung lesen und Änderungen abgleichen.',
            );
        }
        return $current + 1;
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

    private function writeVersion(
        string $id,
        int $version,
        string $title,
        string $body,
        string $note,
        string $source,
        string $author,
    ): void {
        $this->query(
            'INSERT INTO document_versions (document_id, version, title, body, note, author_id, author_name, source, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())',
            [$id, $version, $title, $body, $note, $this->accountId, $author, $source],
        );
        $this->query(
            'UPDATE documents SET title = ?, version = ?, updated_at = UTC_TIMESTAMP(6) WHERE document_id = ?',
            [$title, $version, $id],
        );
        $this->query(
            'DELETE FROM document_versions WHERE document_id = ? AND version <= ?',
            [$id, max(0, $version - self::VERSIONS_PER_DOCUMENT)],
        );
    }

    /** Dateien liegen auch auf der Platte und verschwinden dort erst nach dem Commit. */
    public function deleteConcept(string $id): void
    {
        $files = $this->locked(function () use ($id): array {
            $this->ownConcept($id);
            $files = $this->query('SELECT file_id FROM document_files WHERE document_id = ?', [$id])->fetchAll(PDO::FETCH_COLUMN);
            $this->query('DELETE FROM documents WHERE document_id = ?', [$id]);
            return $files;
        });
        ConceptFiles::remove($files);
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

    private static function checkNote(string $note): string
    {
        $note = trim($note);
        if (mb_strlen($note) > self::NOTE_LENGTH) {
            throw new DraftError('invalid_note', '/note', hint: 'Die Notiz darf höchstens ' . self::NOTE_LENGTH . ' Zeichen lang sein.');
        }
        return $note;
    }
}
