<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Auth\Scopes;
use App\Database\Connection;
use App\Mcp\ContentSchemaCatalog;
use DomainException;

final readonly class DraftReader
{
    public function __construct(private Access $access)
    {
    }

    private function rows(string $sql, array $params): array
    {
        $statement = Connection::pdo()->prepare($sql);
        $statement->execute($params);
        return $statement->fetchAll();
    }

    public function worlds(string $filter = 'own', string $query = '', ?string $cursor = null, array $tags = []): array
    {
        $this->access->requireScope(Scopes::READ);
        $user = $this->access->accountId;
        if ($filter === 'all') {
            if (!Scopes::isOperator($this->access->actorId)) {
                throw new DomainException('forbidden');
            }
            $items = $tags ? [] : $this->rows(
                "SELECT world_id, slug, status, active_release_id, visibility, owner_id AS owner_account_id, blocked,
                 COALESCE((SELECT JSON_UNQUOTE(JSON_EXTRACT(r.definition, '$.world_type')) FROM release_objects r
                 WHERE r.world_id = worlds.world_id AND r.release_id = worlds.active_release_id AND r.kind = 'world' AND r.object_id = worlds.world_id), 'adventure') AS world_type
                 FROM worlds WHERE LOCATE(?, COALESCE(slug, '')) > 0 ORDER BY world_id",
                [$query],
            );
            foreach ($items as &$item) {
                $item['owner_account_id'] = (string) $item['owner_account_id'];
                $item['blocked'] = (bool) $item['blocked'];
            }
            unset($item);
            return $this->page($items, [$filter, $query, $tags], $cursor);
        }
        $rows = $this->rows(
            "SELECT w.world_id, w.slug, w.status, w.active_release_id, w.visibility,
             COALESCE((SELECT JSON_UNQUOTE(JSON_EXTRACT(r.definition, '$.world_type')) FROM release_objects r
             WHERE r.world_id = w.world_id AND r.release_id = w.active_release_id AND r.kind = 'world' AND r.object_id = w.world_id), 'adventure') AS world_type,
             w.owner_id = ? AS is_own,
             EXISTS (SELECT 1 FROM world_grants g WHERE g.world_id = w.world_id AND g.user_id = ?
             AND g.permission = 'play' AND g.status = 'active') AS is_shared
             FROM worlds w WHERE ((? = 1 AND w.status = 'active' AND w.active_release_id IS NOT NULL)
             OR (w.blocked = 0 AND w.status IN ('reserved','active')
             AND (w.owner_id = ? OR (w.status = 'active' AND w.active_release_id IS NOT NULL
             AND (w.visibility = 'community' OR EXISTS (SELECT 1 FROM world_grants g WHERE g.world_id = w.world_id
             AND g.user_id = ? AND g.permission = 'play' AND g.status = 'active'))))))
             AND LOCATE(?, COALESCE(w.slug, '')) > 0 ORDER BY w.world_id",
            [$user, $user, (int) ($filter === 'playable' && $this->access->canReadAllReleases()), $user, $user, $query],
        );
        $visible = [];
        foreach ($rows as $row) {
            $isOwn = (bool) $row['is_own'];
            $isShared = (bool) $row['is_shared'];
            $isCommunity = $row['visibility'] === 'community';
            unset($row['is_own'], $row['is_shared']);
            try {
                match ($filter) {
                    'own' => $this->access->ownWorld($row['world_id']),
                    'playable' => $this->access->overview($row['world_id'], $row['active_release_id'] ?? ''),
                    'shared' => $isShared && !$isOwn
                        ? $this->access->overview($row['world_id'], $row['active_release_id'] ?? '')
                        : throw new DomainException('not_found'),
                    'community' => $isCommunity
                        ? $this->access->overview($row['world_id'], $row['active_release_id'] ?? '')
                        : throw new DomainException('not_found'),
                    default => throw new DraftError('invalid_filter', '/filter'),
                };
                // Das M1-Weltschema enthält noch keine Tags.
                if (!$tags) {
                    $visible[] = $row;
                }
            } catch (DomainException $error) {
                if ($error->getMessage() !== 'not_found') {
                    throw $error;
                }
            }
        }
        return $this->page($visible, [$filter, $query, $tags], $cursor);
    }

    /** Was jede spielbare Welt mit ihrem aktiven Release zur gemeinsamen Stadt beiträgt. */
    public function cityContributions(?string $cursor = null): array
    {
        $page = $this->worlds('playable', '', $cursor);
        $page['items'] = array_map(function (array $row): array {
            $objects = $this->releaseObjects($row['world_id'], $row['active_release_id']);
            $definitions = [];
            foreach ($objects as $object) {
                if (!isset($object['definition'][StoryCanon::DEPRECATED])) {
                    $definitions[$object['kind']][$object['id']] = $object['definition'];
                }
            }
            $named = static fn (string $kind): array => array_map(
                static fn (string|int $id, array $definition): array => ['id' => (string) $id, 'name' => $definition['name'] ?? (string) $id],
                array_keys($definitions[$kind] ?? []),
                array_values($definitions[$kind] ?? []),
            );
            $legendary = null;
            foreach ($definitions['building'] ?? [] as $id => $building) {
                if ($building['legendary'] ?? false) {
                    $legendary = ['id' => (string) $id, 'name' => $building['name'], 'levels' => count($building['levels'])];
                }
            }
            return [
                'world_id' => $row['world_id'],
                'title' => $definitions['world'][$row['world_id']]['title'] ?? $row['slug'],
                'release_id' => $row['active_release_id'],
                'districts' => array_map(
                    static fn (array $district): array => ['id' => $district['id'], 'name' => $district['name']],
                    $definitions['base'][$row['world_id']]['city']['districts'] ?? [],
                ),
                'resources' => $named('resource'),
                'buildings' => $named('building'),
                'legendary' => $legendary,
            ];
        }, $page['items']);
        return $page;
    }

    public function page(array $items, array $context, ?string $cursor): array
    {
        return $this->pageWith(
            count($items),
            $context,
            $cursor,
            static fn (int $offset, int $limit): array => array_slice($items, $offset, $limit),
        );
    }

    public function pageWith(int $count, array $context, ?string $cursor, callable $slice): array
    {
        $binding = json_encode([$this->access->accountId, $context], JSON_THROW_ON_ERROR);
        $token = static fn (int $offset) => hash('sha256', $binding . ':' . $offset);
        $offset = 0;
        if ($cursor !== null) {
            do {
                $offset += 50;
                if ($offset >= $count) {
                    throw new DraftError('invalid_cursor', '/cursor');
                }
            } while (!hash_equals($token($offset), $cursor));
        }
        return [
            'items' => $slice($offset, 50),
            'next_cursor' => $count > $offset + 50 ? $token($offset + 50) : null,
        ];
    }

    public function world(string $world, array $context): array
    {
        if (array_keys($context) === ['release_id'] && is_string($context['release_id'])) {
            $this->access->overview($world, $context['release_id']);
        } else {
            $this->authorize($world, $context);
        }
        $info = $this->rows(
            'SELECT world_id, slug, status, contribution_policy, policy_revision FROM worlds WHERE world_id = ?',
            [$world],
        )[0];
        $info['contribution_policy'] = ContributionPolicy::read($info['contribution_policy']);
        $info['areas'] = [];
        $objects = $this->objects($world, $context);
        $info['schema_version'] = $objects["world/$world"]['definition']['schema_version'] ?? 1;
        $info['world_type'] = WorldTypeRules::type($objects["world/$world"]['definition'] ?? []);
        foreach ($objects as $object) {
            if ($object['kind'] === 'area') {
                $info['areas'][] = ['id' => $object['id'], 'name' => $object['definition']['name']];
            }
        }
        $owner = $this->owns($world);
        if ($owner || $this->contributes($world, $context)) {
            $info['story'] = StoryCanon::section($objects);
            $info['world_guide'] = (new WorldGuides($this->access))->read($world, $context);
        }
        if (!$owner) {
            unset($info['policy_revision']);
        }
        return $info;
    }

    // Mitwirkende lesen den Kanon ihres Beitragsentwurfs bzw. des veröffentlichten Stands, solange sie beitragen dürfen.
    private function contributes(string $world, array $context): bool
    {
        try {
            if (isset($context['draft_id'])) {
                $this->access->contributionDraft($world, $context['draft_id']);
            } else {
                $this->access->contributionSource($world, $context['release_id']);
            }
            return true;
        } catch (DomainException $error) {
            if ($error->getMessage() !== 'not_found') {
                throw $error;
            }
            return false;
        }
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

    public function authorize(string $world, array $context): void
    {
        if (array_keys($context) === ['draft_id'] && is_string($context['draft_id'])) {
            $this->access->draft($world, $context['draft_id']);
        } elseif (array_keys($context) === ['release_id'] && is_string($context['release_id'])) {
            if ($this->owns($world)) {
                $this->access->sourceRelease($world, $context['release_id']);
            } else {
                $this->access->contributionSource($world, $context['release_id']);
            }
        } else {
            throw new DraftError('invalid_context', '/context');
        }
    }

    public function snapshot(string $world, array $context): array
    {
        $this->authorize($world, $context);
        return $this->objects($world, $context);
    }

    private function objects(string $world, array $context): array
    {
        $source = isset($context['draft_id']) ? 'draft' : 'release';
        $objects = [];
        foreach ($this->rows(
            "SELECT kind, object_id, definition FROM {$source}_objects
             WHERE world_id = ? AND {$source}_id = ? ORDER BY kind, object_id",
            [$world, $context[$source . '_id']],
        ) as $row) {
            $kind = $row['kind'];
            $id = $row['object_id'];
            $definition = json_decode($row['definition'], true, flags: JSON_THROW_ON_ERROR);
            $objects["$kind/$id"] = compact('kind', 'id', 'definition');
        }
        return $objects;
    }

    public function content(string $world, array $context, string $kind, string $filter = '', ?string $cursor = null, bool $detailed = false): array
    {
        $this->authorize($world, $context);
        $objects = $this->objects($world, $context);
        self::requireKind($kind, $objects, $world);
        $items = array_values(array_filter(
            $objects,
            static fn (array $item): bool => $item['kind'] === $kind && str_contains($item['id'], $filter),
        ));
        $page = $this->page($items, [$world, $context, $kind, $filter], $cursor);
        // Nur die angefragte Seite auflösen; die Übersicht braucht keine Medienprüfung pro Objekt.
        $page['items'] = array_map(fn (array $item): array => $detailed
            ? $item + ['references' => $this->links($world, $context, $item, $objects)]
            : ['id' => $item['id'], 'kind' => $item['kind'], 'title' => self::title($item, $objects, $world)], $page['items']);
        $page['world_guide_revision'] = (new WorldGuides($this->access))->revisionForRead($world, $context);
        return $page;
    }

    private static function title(array $item, array $objects, string $world): string
    {
        $definition = $item['definition'];
        foreach (['title', 'name', 'label'] as $field) {
            if (is_string($definition[$field] ?? null) && trim($definition[$field]) !== '') {
                return $definition[$field];
            }
        }
        // Missionen tragen ihre Namen auf dem Kartenknoten. Einzelne Aufgaben tragen eine Frage.
        if ($item['kind'] === 'mission') {
            $areaId = $definition['active_map_id'] ?? '';
            $area = $objects["area/$areaId"]['definition'] ?? null;
            if ($area === null) {
                foreach ($objects["world/$world"]['definition']['maps'] ?? [] as $map) {
                    if ($map['id'] === $areaId) {
                        $area = $map;
                        break;
                    }
                }
            }
            foreach ($area['nodes'] ?? [] as $node) {
                if ($node['id'] === ($definition['node_id'] ?? null) && is_string($node['name'] ?? null)) {
                    return $node['name'];
                }
            }
        }
        foreach ($definition['variants'] ?? [] as $variant) {
            if (is_string($variant['question'] ?? null) && trim($variant['question']) !== '') {
                return $variant['question'];
            }
        }
        return $item['id'];
    }

    public function get(string $world, array $context, string $kind, string $id): array
    {
        $this->authorize($world, $context);
        $objects = $this->objects($world, $context);
        self::requireKind($kind, $objects, $world);
        $item = $objects["$kind/$id"] ?? throw new DomainException('not_found');
        return $item + ['references' => $this->links($world, $context, $item, $objects),
            'world_guide_revision' => (new WorldGuides($this->access))->revisionForRead($world, $context)];
    }

    private static function requireKind(string $kind, array $objects, string $world): void
    {
        $version = DefinitionSchema::version($objects["world/$world"]['definition'] ?? [], "/world/$world");
        if (!isset(ContentSchemaCatalog::describe($kind, $version)['schema'])) {
            throw new DraftError('unknown_kind', '/kind', hint: 'Art aus get_capabilities für die Weltversion wählen.');
        }
    }

    private function links(string $world, array $context, array $item, array $objects): array
    {
        $refs = self::referencesOf($item['kind'], $item['definition'], $objects);
        if (!isset($objects["world/$world"]['definition']['schema_version'])) {
            return $refs;
        }
        foreach (DraftValidator::media($item['definition'], '', $item['kind']) as [$path, $id, $role]) {
            // Im unveränderlichen Release sind alle Medien bereits geprüft. Kein Zugriff aufs private Archiv.
            $open = false;
            if (isset($context['draft_id'])) {
                try {
                    (new Assets($this->access))->reference($world, $context, $id, $role, false);
                } catch (DomainException) {
                    $open = true;
                }
            }
            $refs[] = compact('path', 'id', 'role', 'open') + ['kind' => 'asset'];
        }
        return $refs;
    }

    public static function referencesOf(string $kind, array $definition, array $objects): array
    {
        if ($kind !== DataPools::KIND) {
            return self::references($definition, $objects);
        }
        $refs = [];
        foreach (DataPools::contents($definition) as $reference) {
            $refs[] = $reference + ['open' => !self::exists($reference['kind'], $reference['id'], $objects)];
        }
        return $refs;
    }

    /** @param string $list Name der umgebenden Liste, damit Listeneinträge wie `area_ids/0` ihre Art kennen */
    private static function references(array $data, array $objects, string $path = '', ?string $type = null, string $list = ''): array
    {
        $refs = [];
        foreach ($data as $key => $value) {
            $pointer = $path . '/' . strtr((string) $key, ['~' => '~0', '/' => '~1']);
            // Feldnamen in outputs vergibt der Autor, in sounds sind sie Ereignisse wie build und repair. Beides sind keine Verweise.
            if ($key === 'names' || $key === 'outputs' || $key === 'sounds') {
                continue;
            }
            if (is_array($value)) {
                array_push($refs, ...self::references($value, $objects, $pointer, $data['type'] ?? $type, (string) $key));
                continue;
            }
            $kind = match (true) {
                $list === 'area_ids' => 'area',
                $list === 'mission_ids' => 'mission',
                WorldTypeRules::rewardList($path) => 'reward',
                default => match ($key) {
                    'map_id', 'active_map_id', 'stage_id' => 'area',
                    'episode_ref', 'revealed_by_mission' => 'mission',
                    'episode_id' => $path === '' ? null : 'mission',
                    'ref' => $type,
                    'pool' => DataPools::KIND,
                    default => EconomyCatalog::reference($key, $list),
                },
            };
            if ($kind !== null) {
                $refs[] = ['path' => $pointer, 'kind' => $kind, 'id' => $value, 'open' => !self::exists($kind, $value, $objects)];
            }
        }
        return $refs;
    }

    private static function exists(string $kind, string|int $id, array $objects): bool
    {
        if ($kind === 'reward') {
            return isset($objects["reward/$id"]['definition']['package']);
        }
        if ($kind === 'motion' && isset(MotionRules::builtins()[$id])) {
            return true;
        }
        $embedded = ['area' => ['world', 'maps'], 'card' => ['cards', 'cards']][$kind] ?? null;
        if (isset($objects["$kind/$id"]) || $embedded === null) {
            return isset($objects["$kind/$id"]);
        }
        [$holder, $list] = $embedded;
        foreach ($objects as $object) {
            if ($object['kind'] === $holder && in_array($id, array_column($object['definition'][$list] ?? [], 'id'), true)) {
                return true;
            }
        }
        return false;
    }

    public function diff(string $draft, int $revision): array
    {
        $this->access->requireScope(Scopes::READ);
        $row = $this->rows(
            'SELECT world_id, base_release_id, revision FROM drafts WHERE draft_id = ? AND created_by = ?',
            [$draft, $this->access->accountId],
        )[0] ?? throw new DomainException('not_found');
        $world = $row['world_id'];
        $context = ['draft_id' => $draft];
        $this->authorize($world, $context);
        $after = $this->objects($world, $context);
        $current = (int) $this->rows('SELECT revision FROM drafts WHERE draft_id = ?', [$draft])[0]['revision'];
        if ($current !== $revision || (int) $row['revision'] !== $revision) {
            throw new DraftError('revision_conflict', '/revision', $current);
        }
        return $this->compare($world, $row['base_release_id'], $after, $context) +
            ['world_guide' => (new WorldGuides($this->access))->read($world, $context)];
    }

    /**
     * Stand eines Beitragsentwurfs mit Diff gegen seinen Basisrelease. Ohne eigene Zugriffsprüfung: nur nach
     * `Access::contributionDraft` oder `Access::reviewContribution` aufrufen.
     *
     * @return array{objects: array, diff: array}
     */
    public function contributionState(string $world, string $draft, string $base): array
    {
        $after = $this->objects($world, ['draft_id' => $draft]);
        return ['objects' => $after, 'diff' => $this->compare($world, $base, $after)];
    }

    /** Objekte eines Release ohne Zugriffsprüfung, etwa für Konflikte eines bereits geprüften Beitrags. */
    public function releaseObjects(string $world, string $release): array
    {
        return $this->objects($world, ['release_id' => $release]);
    }

    private function compare(string $world, ?string $base, array $after, array $context = []): array
    {
        $before = $base === null ? [] : $this->objects($world, ['release_id' => $base]);
        $added = array_keys(array_diff_key($after, $before));
        $removed = array_keys(array_diff_key($before, $after));
        $changed = $open = [];
        foreach ($after as $key => $item) {
            if (isset($before[$key]) && $item !== $before[$key]) {
                $changed[] = $key;
            }
            foreach ($this->links($world, $context, $item, $after) as $ref) {
                if ($ref['open']) {
                    $open[] = ['source' => $key] + $ref;
                }
            }
        }
        return compact('added', 'removed', 'changed', 'open') + [
            'save_risks' => [...$removed, ...$changed],
            'story_impact' => StoryCanon::impact($before, $after),
        ];
    }
}
