<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Audit;
use App\Auth\Scopes;
use App\Database\Connection;
use DomainException;
use PDO;
use PDOException;
use PDOStatement;
use Throwable;

final readonly class Drafts
{
    private const DEPRECATED = StoryCanon::DEPRECATED;

    private PDO $db;

    public function __construct(private Access $access)
    {
        $this->db = Connection::pdo();
    }

    private function query(string $sql, array $args): PDOStatement
    {
        $statement = $this->db->prepare($sql);
        $statement->execute($args);
        return $statement;
    }

    private function write(callable $action, string $scope = 'draft:write'): array
    {
        $this->access->requireScope($scope);
        // Teil einer Übernahme: deren Transaktion schließt Entwurfsanlage, Revision und Prüfung gemeinsam ab.
        if ($this->db->inTransaction()) {
            return $action();
        }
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

    public function begin(string $purpose, ?string $world = null, ?string $release = null): array
    {
        return $this->write(function () use ($purpose, $world, $release) {
            self::checkPurpose($purpose);
            if ($world === null && $release === null) {
                $world = bin2hex(random_bytes(16));
                $this->query('INSERT INTO worlds (world_id, owner_id) VALUES (?, ?)', [$world, $this->access->accountId]);
            } elseif ($world !== null && $release !== null) {
                $this->access->sourceRelease($world, $release, true);
            } else {
                throw new DraftError('invalid_base', '/base_release');
            }
            $result = $this->open($world, $release, $purpose, null);
            if ($this->access->actorId !== $this->access->accountId) {
                (new Audit($this->db))->record($this->access->actorId, 'operator.edit', $world, $result['draft_id']);
            }
            return $result + ['world_guide' => $this->guideView($world, $result['draft_id'], 'draft:write')];
        });
    }

    /**
     * Eigener Beitragsentwurf zu einer fremden Welt mit dem Stand ihres aktiven Release. Die erlaubten Arten der
     * Richtlinie werden mit dem Beitrag gespeichert und gelten für ihn, auch wenn der Owner sie später ändert.
     */
    public function beginContribution(string $world, string $release, string $purpose): array
    {
        return $this->write(function () use ($world, $release, $purpose) {
            self::checkPurpose($purpose);
            $policy = $this->access->contributionBase($world, $release);
            $contribution = bin2hex(random_bytes(16));
            $result = $this->open($world, $release, $purpose, $contribution);
            $this->query(
                'INSERT INTO contributions (contribution_id, world_id, contributor_id, base_release_id, draft_id, allowed_kinds)
                 VALUES (?,?,?,?,?,?)',
                [$contribution, $world, $this->access->accountId, $release, $result['draft_id'],
                    json_encode($policy['allowed_kinds'], JSON_THROW_ON_ERROR)],
            );
            (new Audit($this->db))->record($this->access->actorId, 'contribution.begin', $contribution);
            return ['contribution_id' => $contribution, 'status' => 'draft', 'allowed_kinds' => $policy['allowed_kinds'],
                'world_guide' => $this->guideView($world, $result['draft_id'], 'contribution:create')] + $result;
        }, 'contribution:create');
    }

    private function guideView(string $world, string $draft, string $scope): array
    {
        try {
            $this->access->requireScope(Scopes::READ);
            $reader = $this->access;
        } catch (DomainException) {
            // The context accompanying a mutation does not grant general content:read privileges.
            $reader = $this->access->readerFor($scope);
        }
        return (new WorldGuides($reader))->read($world, ['draft_id' => $draft]);
    }

    private static function checkPurpose(string $purpose): void
    {
        if (trim($purpose) === '' || strlen($purpose) > 65535) {
            throw new DraftError('invalid_purpose', '/purpose');
        }
    }

    private function open(string $world, ?string $release, string $purpose, ?string $contribution): array
    {
        $draft = bin2hex(random_bytes(16));
        $this->query(
            'INSERT INTO drafts (world_id, draft_id, created_by, base_release_id, purpose, contribution_id) VALUES (?,?,?,?,?,?)',
            [$world, $draft, $this->access->accountId, $release, $purpose, $contribution],
        );
        if ($release !== null) {
            $copy = $this->query(
                'INSERT INTO draft_objects (world_id, draft_id, kind, object_id, definition)
                 SELECT world_id, ?, kind, object_id, definition FROM release_objects
                 WHERE world_id = ? AND release_id = ?',
                [$draft, $world, $release],
            );
            if (!$copy->rowCount()) {
                throw new DraftError('missing_snapshot', '/base_release');
            }
        }
        return ['draft_id' => $draft, 'world_id' => $world, 'revision' => 0];
    }

    public function change(string $draft, int $expected, string $key, array $operation, ?int $guideRevision = null): array
    {
        return $this->apply($draft, $expected, $key, [$operation], $guideRevision);
    }

    public function apply(string $draft, int $expected, string $key, array $operations, ?int $guideRevision = null): array
    {
        return $this->revise($draft, $expected, $key, $operations, function (string $world, string $draft) use ($operations) {
            $root = $this->query(
                "SELECT definition FROM draft_objects WHERE world_id = ? AND draft_id = ? AND kind = 'world' AND object_id = ?",
                [$world, $draft, $world],
            )->fetchColumn();
            $root = $root === false ? [] : json_decode($root, true, flags: JSON_THROW_ON_ERROR);
            $allowed = $this->contributionKinds($draft);
            foreach ($operations as $operation) {
                if (($operation['op'] ?? null) === 'upgrade_world' && is_array($operation['definition'] ?? null)
                    && array_key_exists('replace_embedded_area', $operation['definition'])) {
                    $path = '/operations/0/definition/replace_embedded_area';
                    if (count($operations) !== 1 || array_keys($operation['definition']) !== ['replace_embedded_area']
                        || array_key_exists('local_id', $operation) || array_key_exists('kind', $operation)) {
                        throw new DraftError('invalid_operation', $path, hint: 'Kartenersatz ist eine einzelne, eigenständige Änderung.');
                    }
                    if ($allowed !== null || !$this->query(
                        "SELECT w.world_id FROM worlds w JOIN drafts d ON d.world_id = w.world_id
                         WHERE d.draft_id = ? AND w.world_id = ? AND d.created_by = w.owner_id AND w.owner_id = ?
                         AND d.base_release_id IS NULL AND w.status = 'reserved' AND w.active_release_id IS NULL
                         AND NOT EXISTS (SELECT 1 FROM world_releases r WHERE r.world_id = w.world_id) FOR UPDATE",
                        [$draft, $world, $this->access->accountId],
                    )->fetchColumn()) {
                        throw new DraftError('embedded_area_published', $path, hint: 'Nur eine nie veröffentlichte eigene Welt ohne Basisrelease ist zulässig.');
                    }
                    $objects = $this->query(
                        'SELECT kind, object_id, definition FROM draft_objects WHERE world_id = ? AND draft_id = ?',
                        [$world, $draft],
                    )->fetchAll();
                    $definitions = [];
                    foreach ($objects as $object) {
                        $definitions[$object['kind']][$object['object_id']] = json_decode($object['definition'], true, flags: JSON_THROW_ON_ERROR);
                    }
                    $root = EmbeddedAreaReplacement::replace($root, $operation['definition']['replace_embedded_area'], $definitions, $path);
                    // DraftBatch prüft das vollständige neue Weltdokument wie jedes upgrade_world.
                    $operations[0]['definition'] = [];
                }
            }
            $batch = new DraftBatch($world, $operations, $root, $this->access->accountId);
            // Karten aus create_world liegen im Weltobjekt; ein Gebietsobjekt gleicher ID ersetzt sie.
            $embedded = array_column($root['maps'] ?? [], 'id');
            $ids = [];
            foreach ($batch->entries() as [$kind, $id, $definition, $path, $create, $slug, $upgrade]) {
                $create = $create || ($kind === 'area' && in_array($id, $embedded, true));
                self::requireKind($allowed, $kind, $path);
                $params = [$world, $draft, $kind, $id];
                $stored = $this->query(
                    'SELECT definition FROM draft_objects WHERE world_id = ? AND draft_id = ? AND kind = ? AND object_id = ?',
                    $params,
                )->fetchColumn();
                $exists = $stored !== false;
                if ($exists && $kind === 'world' && !$upgrade) {
                    throw new DraftError('world_exists', $path);
                }
                if (!$exists && !$create) {
                    $idField = DraftBatch::idField($kind) ?? 'object_id';
                    throw new DraftError('not_found', "$path/definition/$idField", hint: 'Neue Objekte ohne eigene ID anlegen oder mit local_id versehen; eine angegebene ID ersetzt nur Bestehendes.');
                }
                if ($kind === 'world' && !$upgrade) {
                    try {
                        $updated = $this->query(
                            "UPDATE worlds SET slug = ? WHERE world_id = ? AND status = 'reserved' AND slug IS NULL",
                            [$slug ?? $world, $world],
                        );
                    } catch (PDOException $error) {
                        if (($error->errorInfo[1] ?? null) !== 1062) {
                            throw $error;
                        }
                        throw new DraftError('slug_taken', "$path/definition/slug");
                    }
                    if (!$updated->rowCount()) {
                        throw new DraftError('world_exists', $path);
                    }
                }
                // Ersetzen hebt eine Ablösung nicht auf; nur deprecate_content setzt sie.
                $marker = $exists ? (json_decode($stored, true, flags: JSON_THROW_ON_ERROR)[self::DEPRECATED] ?? null) : null;
                if ($marker !== null) {
                    $definition[self::DEPRECATED] = $marker;
                }
                $json = json_encode($definition, JSON_THROW_ON_ERROR);
                if ($exists) {
                    $this->query(
                        'UPDATE draft_objects SET definition = ? WHERE world_id = ? AND draft_id = ? AND kind = ? AND object_id = ?',
                        [$json, ...$params],
                    );
                } else {
                    $this->reserve($world, $kind, $id, $allowed !== null, $path);
                    $this->query(
                        'INSERT INTO draft_objects (world_id, draft_id, kind, object_id, definition) VALUES (?,?,?,?,?)',
                        [...$params, $json],
                    );
                }
                $ids[] = ['kind' => $kind, 'id' => $id];
            }
            return ['objects' => $ids, 'local_ids' => $batch->aliases];
        }, $guideRevision, true);
    }

    /** Markiert ein Objekt des Entwurfs als ersetzt. Die ID bleibt in `world_objects` für immer reserviert. */
    public function deprecate(string $draft, int $expected, string $key, string $kind, string $id, ?string $replacement, ?int $guideRevision = null): array
    {
        $request = ['deprecate_content', $kind, $id, $replacement];
        return $this->revise($draft, $expected, $key, $request, function (string $world, string $draft) use ($kind, $id, $replacement) {
            if ($kind === 'world' || in_array($kind, DraftBatch::SINGLETONS, true)) {
                throw new DraftError('not_deprecatable', '/kind');
            }
            self::requireKind($this->contributionKinds($draft), $kind, '/kind');
            if ($replacement !== null) {
                $this->requireReplacement($world, $draft, $kind, $id, $replacement);
            }
            // JSON_SET statt Lesen und Schreiben: leere Objekte der Definition bleiben unangetastet.
            $this->query(
                "UPDATE draft_objects SET definition = JSON_SET(definition, '$.deprecated', JSON_OBJECT('replacement_id', ?))
                 WHERE world_id = ? AND draft_id = ? AND kind = ? AND object_id = ?",
                [$replacement, $world, $draft, $kind, $id],
            );
            $exists = $this->query(
                'SELECT 1 FROM draft_objects WHERE world_id = ? AND draft_id = ? AND kind = ? AND object_id = ?',
                [$world, $draft, $kind, $id],
            )->fetchColumn();
            if (!$exists) {
                throw new DraftError('not_found', '/id');
            }
            return ['objects' => [['kind' => $kind, 'id' => $id]], 'local_ids' => []];
        }, $guideRevision, true);
    }

    /**
     * Schreibt die Objekte eines übernommenen Beitrags als eine Revision in einen Owner-Entwurf; null entfernt ein
     * Objekt. Das JSON kommt unverändert aus dem Beitragsentwurf, samt Ablösungsmarker.
     *
     * @param array<string, string|null> $writes Schlüssel `kind/id` → Definition
     */
    public function merge(string $draft, int $expected, string $key, array $writes): array
    {
        return $this->revise($draft, $expected, $key, ['merge', $writes], function (string $world, string $draft) use ($writes) {
            if ($this->contributionKinds($draft) !== null) {
                throw new DomainException('not_found');
            }
            $objects = [];
            foreach ($writes as $object => $json) {
                [$kind, $id] = explode('/', (string) $object, 2);
                $params = [$world, $draft, $kind, $id];
                $this->query('DELETE FROM draft_objects WHERE world_id = ? AND draft_id = ? AND kind = ? AND object_id = ?', $params);
                if ($json !== null) {
                    $this->reserve($world, $kind, $id, false, '/contribution_id');
                    $this->query(
                        'INSERT INTO draft_objects (world_id, draft_id, kind, object_id, definition) VALUES (?,?,?,?,?)',
                        [...$params, $json],
                    );
                }
                $objects[] = ['kind' => $kind, 'id' => $id];
            }
            return ['objects' => $objects, 'local_ids' => []];
        });
    }

    /** Erlaubte Arten eines Beitragsentwurfs; null bei einem Owner-Entwurf. */
    private function contributionKinds(string $draft): ?array
    {
        $stored = $this->query(
            'SELECT c.allowed_kinds FROM drafts d JOIN contributions c ON c.contribution_id = d.contribution_id
             WHERE d.draft_id = ?',
            [$draft],
        )->fetchColumn();
        return $stored === false ? null : json_decode($stored, true, flags: JSON_THROW_ON_ERROR);
    }

    private static function requireKind(?array $allowed, string $kind, string $path): void
    {
        if ($allowed !== null && !in_array($kind, $allowed, true)) {
            throw new DraftError('kind_not_allowed', $path);
        }
    }

    /**
     * Reserviert eine neue ID der Welt für immer. Ein Beitrag darf keine bereits vergebene ID übernehmen, auch
     * keine aus einem Entwurf des Owners; der Owner bekommt eine eigene vergebene ID zurück.
     */
    private function reserve(string $world, string $kind, string $id, bool $contribution, string $path): void
    {
        if (!$contribution) {
            $this->query(
                'INSERT INTO world_objects (world_id, kind, object_id) VALUES (?,?,?) ON DUPLICATE KEY UPDATE object_id = object_id',
                [$world, $kind, $id],
            );
            return;
        }
        try {
            $this->query('INSERT INTO world_objects (world_id, kind, object_id) VALUES (?,?,?)', [$world, $kind, $id]);
        } catch (PDOException $error) {
            if (($error->errorInfo[1] ?? null) !== 1062) {
                throw $error;
            }
            throw new DraftError('id_taken', "$path/definition");
        }
    }

    // Ein Ersatz gleicher Art, der selbst nicht abgelöst ist, verhindert Ketten und Kreise.
    private function requireReplacement(string $world, string $draft, string $kind, string $id, string $replacement): void
    {
        $stored = $this->query(
            'SELECT definition FROM draft_objects WHERE world_id = ? AND draft_id = ? AND kind = ? AND object_id = ?',
            [$world, $draft, $kind, $replacement],
        )->fetchColumn();
        $definition = $stored ? json_decode($stored, true, flags: JSON_THROW_ON_ERROR) : null;
        if ($replacement === $id || $definition === null || array_key_exists(self::DEPRECATED, $definition)) {
            throw new DraftError('invalid_replacement', '/replacement_id');
        }
    }

    /**
     * Gemeinsamer Rahmen aller Entwurfsänderungen: Sperre, Idempotenz, Revisionsprüfung, Revisionssprung und
     * Ablage der Antwort. `$mutate` ändert die Objekte und liefert die Zusatzfelder der Antwort.
     */
    private function revise(string $draft, int $expected, string $key, array $request, callable $mutate, ?int $guideRevision = null, bool $guardGuide = false): array
    {
        return $this->write(function () use ($draft, $expected, $key, $request, $mutate, $guideRevision, $guardGuide) {
            // Der erste Lesezugriff muss bereits sperren, sonst sieht ein wartender
            // Aufruf unter REPEATABLE READ die soeben gespeicherte Antwort nicht.
            $row = $this->query(
                'SELECT world_id, revision FROM drafts WHERE draft_id = ? AND created_by = ? FOR UPDATE',
                [$draft, $this->access->accountId],
            )->fetch() ?: throw new DomainException('not_found');
            $world = $row['world_id'];
            $this->access->draft($world, $draft, true);
            if (trim($key) === '' || strlen($key) > 255) {
                throw new DraftError('invalid_key', '/idempotency_key');
            }
            $identity = [$this->access->accountId, $draft, $key];
            $hash = hash('sha256', json_encode($guideRevision === null ? [$expected, $request] : [$expected, $request, $guideRevision], JSON_THROW_ON_ERROR), true);
            $previous = $this->query(
                'SELECT request_hash, response FROM draft_requests WHERE user_id = ? AND draft_id = ? AND idempotency_key = ?',
                $identity,
            )->fetch();
            if ($previous) {
                if ($previous['request_hash'] !== $hash) {
                    throw new DraftError('key_reused', '/idempotency_key');
                }
                return json_decode($previous['response'], true, flags: JSON_THROW_ON_ERROR);
            }
            if ((int) $row['revision'] !== $expected) {
                throw new DraftError('revision_conflict', '/expected_revision', (int) $row['revision']);
            }
            $knownGuide = $guardGuide ? (new WorldGuides($this->access))->requireDraftRevision($world, $guideRevision) : null;
            $changes = $mutate($world, $draft);
            if ($knownGuide !== null) {
                $changes['world_guide_revision'] = $knownGuide;
            }
            $this->query('UPDATE drafts SET revision = revision + 1 WHERE draft_id = ?', [$draft]);
            $this->query("UPDATE release_reviews SET status = 'invalid' WHERE draft_id = ? AND status = 'pending'", [$draft]);
            // Eine Änderung nach dem Einreichen macht den eingereichten Stand ungültig; neu einreichen.
            $this->query(
                "UPDATE contributions SET status = IF(status = 'submitted', 'draft', status), submitted_revision = NULL,
                 diff_hash = NULL, validation_hash = NULL, updated_at = UTC_TIMESTAMP()
                 WHERE draft_id = ? AND status IN ('submitted','changes_requested')",
                [$draft],
            );
            $result = ['world_id' => $world, 'draft_id' => $draft, 'revision' => $expected + 1] + $changes;
            if ($this->access->actorId !== $this->access->accountId) {
                (new Audit($this->db))->record($this->access->actorId, 'draft.edit', $draft, 'revision ' . $result['revision']);
            }
            $this->query(
                'INSERT INTO draft_requests (user_id, draft_id, idempotency_key, request_hash, response) VALUES (?,?,?,?,?)',
                [...$identity, $hash, json_encode($result, JSON_THROW_ON_ERROR)],
            );
            return $result;
        });
    }
}
