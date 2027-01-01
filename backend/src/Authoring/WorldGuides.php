<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Audit;
use App\Auth\Scopes;
use App\Database\Connection;
use App\Documents\Documents;
use DomainException;
use PDO;
use PDOStatement;

/** Private, weltgebundene Authoring-Dokumente. Dieselben Access-Rechte wie Content; niemals Player-Daten. */
final readonly class WorldGuides
{
    public const PURPOSE_BYTES = 8192;
    public const RULES_BYTES = 32768;
    private const MAX_VERSIONS = 100;
    private PDO $db;

    public function __construct(private Access $access)
    {
        $this->db = Connection::pdo();
    }

    private function query(string $sql, array $params): PDOStatement
    {
        $statement = $this->db->prepare($sql);
        $statement->execute($params);
        return $statement;
    }

    /** Browser benutzt die bestehenden Kontorollen/abgeschalteten Rechte und denselben Operator-Kontext. */
    public static function browser(int $id, array $target = []): self
    {
        return new self(Access::operate(['user_id' => $id, 'scopes' => Scopes::allowed($id, [Scopes::READ, 'draft:write'])], $target));
    }

    private function owns(string $world): bool
    {
        try {
            $this->access->ownWorld($world);
            return true;
        } catch (DomainException $error) {
            if ($error->getMessage() !== 'not_found') {
                throw $error;
            }
            return false;
        }
    }

    /** Autorisierter Owner oder tatsächlicher bestehender Mitwirkenden-Zugriff. Kein bloßes Spielrecht. */
    private function authorize(string $world, array $context): bool
    {
        $this->access->requireScope(Scopes::READ);
        $owner = $this->owns($world);
        if ($context !== []) {
            (new DraftReader($this->access))->authorize($world, $context);
        } elseif (!$owner) {
            $release = $this->query('SELECT active_release_id FROM worlds WHERE world_id = ?', [$world])->fetchColumn();
            if (!is_string($release) || $release === '') {
                throw new DomainException('not_found');
            }
            $this->access->contributionSource($world, $release);
        }
        return $owner;
    }

    /** Actual Art Style context, not a second editable copy. Owner's highest-revision open draft or active release. */
    public function summary(string $world): array
    {
        $owner = $this->authorize($world, []);
        $row = $this->query('SELECT slug, status, active_release_id FROM worlds WHERE world_id = ?', [$world])->fetch();
        if (!$row) {
            throw new DomainException('not_found');
        }
        $definition = $owner ? $this->query(
            "SELECT o.definition FROM draft_objects o JOIN drafts d ON d.draft_id = o.draft_id AND d.world_id = o.world_id
             WHERE d.world_id = ? AND d.created_by = ? AND d.status = 'open' AND d.contribution_id IS NULL
             AND o.kind = 'world' AND o.object_id = d.world_id ORDER BY d.revision DESC, d.draft_id LIMIT 1",
            [$world, $this->access->accountId],
        )->fetchColumn() : false;
        $source = $definition === false ? 'none' : 'draft';
        if ($definition === false && is_string($row['active_release_id'])) {
            $definition = $this->query(
                "SELECT definition FROM release_objects WHERE world_id = ? AND release_id = ? AND kind = 'world' AND object_id = ?",
                [$world, $row['active_release_id'], $world],
            )->fetchColumn();
            $source = $definition === false ? 'none' : 'release';
        }
        $root = $definition === false ? [] : json_decode($definition, true, flags: JSON_THROW_ON_ERROR);
        return ['world_id' => $world, 'title' => $root['title'] ?? $row['slug'] ?? $world, 'status' => $row['status'],
            'art_style' => is_string($root['art_style'] ?? null) ? $root['art_style'] : null, 'style_source' => $source,
            'revision' => $this->currentRevision($world), 'can_edit' => $this->writable($owner)];
    }

    /** Creator management list: own worlds, operator administration, and existing eligible contributions. */
    public function listing(?string $cursor = null): array
    {
        $this->access->requireScope(Scopes::READ);
        if ($cursor !== null && !preg_match('/^[A-Za-z0-9_-]{1,100}$/D', $cursor)) {
            throw new DraftError('invalid_cursor', '/cursor');
        }
        $actor = $this->access->actorId;
        $operator = Scopes::isOperator($actor);
        $filter = $operator ? '' : " AND (w.owner_id = ? OR EXISTS (SELECT 1 FROM contributions c WHERE c.world_id = w.world_id
                AND c.contributor_id = ? AND c.status IN ('draft','submitted','changes_requested','approved')))";
        $rows = $this->query(
            "SELECT w.world_id FROM worlds w WHERE w.blocked = 0 AND w.status IN ('reserved','active') AND w.world_id > ?"
            . $filter . ' ORDER BY w.world_id LIMIT 51',
            $operator ? [$cursor ?? ''] : [$cursor ?? '', $actor, $actor],
        )->fetchAll(PDO::FETCH_COLUMN);
        $more = count($rows) > 50;
        $rows = array_slice($rows, 0, 50);
        $items = [];
        foreach ($rows as $world) {
            try {
                $items[] = self::browser($actor, ['world_id' => $world])->summary($world);
            } catch (DomainException $error) {
                if ($error->getMessage() !== 'not_found') {
                    throw $error;
                }
            }
        }
        return ['items' => $items, 'next_cursor' => $more ? end($rows) : null];
    }

    private function writable(bool $owner): bool
    {
        if (!$owner) {
            return false;
        }
        try {
            $this->access->requireScope('draft:write');
            return true;
        } catch (DomainException) {
            return false;
        }
    }

    /** Current metadata, optionally an owner-only previous version. Former private text is not exposed to contributors. */
    public function read(string $world, array $context = [], ?int $revision = null, bool $withNames = false): array
    {
        $owner = $this->authorize($world, $context);
        $current = $this->currentRevision($world);
        $requested = $revision ?? $current;
        if ($requested < 0 || $requested > $current || (!$owner && $requested !== $current)) {
            throw new DomainException('not_found');
        }
        $body = $requested === 0 ? [
            'purpose' => '', 'rules' => '', 'author_account_id' => null, 'author_name' => null, 'source' => null, 'created_at' => null,
        ] : ($this->query(
            "SELECT purpose, rules, CAST(author_id AS CHAR) AS author_account_id, author_name, source,
             DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_at
             FROM world_authoring_guide_versions WHERE world_id = ? AND revision = ?",
            [$world, $requested],
        )->fetch() ?: throw new DomainException('not_found'));
        if (!$withNames || !$owner) {
            unset($body['author_name']);
        }
        $versions = $owner ? $this->query(
            "SELECT revision, CAST(author_id AS CHAR) AS author_account_id, author_name, source,
             DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_at
             FROM world_authoring_guide_versions WHERE world_id = ? ORDER BY revision DESC",
            [$world],
        )->fetchAll() : [];
        foreach ($versions as &$version) {
            $version['revision'] = (int) $version['revision'];
            if (!$withNames) {
                unset($version['author_name']);
            }
        }
        unset($version);
        return ['world_id' => $world, 'revision' => $requested, 'current_revision' => $current,
            'can_edit' => $this->writable($owner), 'versions' => $versions] + $body;
    }

    public function revisionForRead(string $world, array $context): int
    {
        $this->authorize($world, $context);
        return $this->currentRevision($world);
    }

    /** Used only after a world has been authorized by the caller; lock shares the owner world-row transaction. */
    private function currentRevision(string $world, bool $lock = false): int
    {
        return (int) $this->query('SELECT revision FROM world_authoring_guides WHERE world_id = ?' . ($lock ? ' FOR UPDATE' : ''), [$world])->fetchColumn();
    }

    /** Inside the draft-write transaction (world row already locked). Legacy worlds need no new argument. */
    public function requireDraftRevision(string $world, ?int $expected): int
    {
        return $this->checkRevision($world, $this->currentRevision($world, true), $expected);
    }

    /** New world/draft media requests must acknowledge the rules. Existing claimed jobs never call this method.
     * A playable-only account must not learn private rule text or its revision from queue errors. */
    public function requireMediaRevision(string $world, ?string $draft, ?int $expected): int
    {
        $current = $this->currentRevision($world, true);
        if ($current > 0) {
            $reader = new self($this->access->readerFor('assets:write'));
            $reader->authorize($world, $draft === null ? [] : ['draft_id' => $draft]);
        }
        return $this->checkRevision($world, $current, $expected);
    }

    private function checkRevision(string $world, int $current, ?int $expected): int
    {
        if (($current > 0 && $expected === null) || ($expected !== null && $expected !== $current)) {
            throw new DraftError(
                'world_guide_conflict',
                '/expected_guide_revision',
                $current,
                'Vor der Bearbeitung das aktuelle Welt-Leitbild mit get_world_guide oder get_world lesen, Regeln berücksichtigen und expected_guide_revision angeben.',
                ['world_id' => $world, 'current_guide_revision' => $current]
            );
        }
        return $current;
    }

    private static function plain(string $text, int $limit, string $field): string
    {
        // Keep authored markup as literal text, never execute it. Normalize line endings; reject controls and invalid UTF-8.
        $text = str_replace(["\r\n", "\r"], "\n", $text);
        if (strlen($text) > $limit || !mb_check_encoding($text, 'UTF-8') || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', $text)) {
            throw new DraftError('invalid_text', "/$field", hint: "Nur Text, höchstens $limit UTF-8-Bytes und keine Steuerzeichen.");
        }
        return $text;
    }

    /** Existing Documents transaction/idempotency and actual actor audit, not a second permissions system. */
    public function save(string $world, int $expected, string $purpose, string $rules, string $key, string $source = 'mcp'): array
    {
        $this->access->requireScope('draft:write');
        $this->access->ownWorld($world);
        $purpose = self::plain($purpose, self::PURPOSE_BYTES, 'purpose');
        $rules = self::plain($rules, self::RULES_BYTES, 'rules');
        $documents = new Documents($this->access->actorId);
        return $documents->locked(function (string $author) use ($documents, $world, $expected, $purpose, $rules, $key, $source): array {
            $this->access->ownWorld($world, true);
            $current = $this->currentRevision($world, true);
            return $documents->once($key, ['world_guide', $world, $expected, $purpose, $rules], function () use ($world, $current, $expected, $purpose, $rules, $author, $source): array {
                if ($current !== $expected) {
                    throw new DraftError('revision_conflict', '/expected_revision', $current, 'Aktuelle Weltregeln neu lesen und Änderungen abgleichen.');
                }
                $before = $this->read($world);
                if ($before['purpose'] === $purpose && $before['rules'] === $rules) {
                    return $before;
                }
                if ($current >= self::MAX_VERSIONS) {
                    throw new DraftError('version_limit', '/expected_revision', $current, 'Die Versionshistorie ist vollständig und bleibt erhalten.');
                }
                $next = $current + 1;
                if ($current === 0) {
                    $this->query('INSERT INTO world_authoring_guides (world_id, revision) VALUES (?, ?)', [$world, $next]);
                } else {
                    $this->query('UPDATE world_authoring_guides SET revision = ? WHERE world_id = ?', [$next, $world]);
                }
                $this->query(
                    'INSERT INTO world_authoring_guide_versions (world_id, revision, purpose, rules, author_id, author_name, source, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(6))',
                    [$world, $next, $purpose, $rules, $this->access->actorId, $author, $source],
                );
                (new Audit($this->db))->record($this->access->actorId, 'world.guide.save', $world, 'revision ' . $next);
                return $this->read($world);
            });
        });
    }
}
