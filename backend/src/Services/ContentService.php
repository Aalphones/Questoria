<?php

declare(strict_types=1);

namespace App\Services;

use App\Authoring\Access;
use App\Authoring\DraftReader;
use App\Database\Connection;
use App\Exceptions\ApiException;
use DomainException;

final readonly class ContentService
{
    private const SCOPES = ['all', 'own', 'shared', 'community', 'operator'];
    private const SEARCH_LIMIT = 60;

    public function __construct(private Access $access)
    {
    }

    /**
     * Katalog der Galaxie, sortiert nach festem Platz. `scope` filtert nach Besitz, Freigabe oder
     * Community-Sichtbarkeit; ob eine Welt überhaupt erscheint, entscheidet allein `Access::play`.
     */
    public function themes(string $scope = 'all', string $search = '', ?string $cursor = null): array
    {
        if (!in_array($scope, self::SCOPES, true) || !mb_check_encoding($search, 'UTF-8')
            || mb_strlen($search) > self::SEARCH_LIMIT) {
            throw new ApiException(400, 'Ungültiger Filter');
        }
        $user = $this->access->accountId;
        $query = Connection::pdo()->prepare(
            "SELECT w.world_id, w.active_release_id AS release_id, w.galaxy_slot, w.visibility, w.blocked, u.username AS owner_name,
             EXISTS (SELECT 1 FROM release_objects b WHERE b.world_id = w.world_id
             AND b.release_id = w.active_release_id AND b.kind = 'base') AS has_base,
             w.owner_id = ? AS is_own, EXISTS (SELECT 1 FROM world_grants g WHERE g.world_id = w.world_id
             AND g.user_id = ? AND g.permission = 'play' AND g.status = 'active') AS is_shared,
             COALESCE(JSON_UNQUOTE(JSON_EXTRACT(root.definition, '$.world_type')), 'adventure') AS world_type,
             COALESCE(o.definition, JSON_OBJECT('id', w.world_id, 'title', JSON_EXTRACT(root.definition, '$.title'))) AS definition
             FROM worlds w JOIN users u ON u.id = w.owner_id JOIN release_objects root ON root.world_id = w.world_id
             AND root.release_id = w.active_release_id AND root.kind = 'world' AND root.object_id = w.world_id
             LEFT JOIN release_objects o ON o.world_id = w.world_id
             AND o.release_id = w.active_release_id AND o.kind = 'galaxy_entry' AND o.object_id = w.world_id
             WHERE w.status = 'active' AND (? = 1 OR (w.blocked = 0 AND (w.owner_id = ? OR w.visibility = 'community' OR EXISTS (SELECT 1 FROM world_grants g
             WHERE g.world_id = w.world_id AND g.user_id = ? AND g.permission = 'play' AND g.status = 'active'))))
             ORDER BY w.galaxy_slot IS NULL, w.galaxy_slot, w.world_id",
        );
        $query->execute([$user, $user, (int) $this->access->canReadAllReleases(), $user, $user]);
        $items = [];
        foreach ($query as $row) {
            $relation = match (true) {
                (bool) $row['blocked'] => 'operator',
                (bool) $row['is_own'] => 'own',
                (bool) $row['is_shared'] => 'shared',
                $row['visibility'] === 'community' => 'community',
                default => 'operator',
            };
            $matches = match ($scope) {
                'all' => true,
                'own', 'shared', 'operator' => $relation === $scope,
                'community' => !$row['blocked'] && $row['visibility'] === 'community',
            };
            $definition = json_decode($row['definition'], true, flags: JSON_THROW_ON_ERROR);
            $title = is_string($definition['title'] ?? null) ? $definition['title'] : '';
            if (!$matches || ($search !== '' && mb_stripos($title, $search) === false)) {
                continue;
            }
            try {
                $this->access->play($row['world_id'], $row['release_id']);
            } catch (DomainException) {
                continue;
            }
            $items[] = [
                'world_id' => $row['world_id'], 'release_id' => $row['release_id'],
                'galaxy_slot' => $row['galaxy_slot'] === null ? null : (int) $row['galaxy_slot'],
                'visibility' => $row['visibility'], 'owner_name' => $row['owner_name'], 'relation' => $relation,
                'blocked' => (bool) $row['blocked'],
                'has_base' => (bool) $row['has_base'],
                'world_type' => $row['world_type'],
            ] + $definition;
        }
        try {
            $page = (new DraftReader($this->access))->page($items, ['themes', $scope, $search], $cursor);
        } catch (DomainException) {
            throw new ApiException(400, 'Ungültiger Cursor');
        }

        return ['installed_themes' => $page['items'], 'next_cursor' => $page['next_cursor']];
    }

    private function reader(string $world, string $release): ContentReader
    {
        return new ContentReader(new ReleaseSource($this->access, $world, $release));
    }

    public function manifest(string $world, string $release): array
    {
        return $this->reader($world, $release)->manifest();
    }

    public function asset(string $world, string $release, string $file): array
    {
        return $this->reader($world, $release)->asset($file);
    }

    public function world(string $world, string $release): array
    {
        return $this->reader($world, $release)->world();
    }

    public function episode(string $world, string $release, string $id): array
    {
        return $this->reader($world, $release)->episode($id);
    }

    public function event(string $world, string $release, string $id): array
    {
        return $this->reader($world, $release)->event($id);
    }

    public function dataPool(string $world, string $release, string $id): array
    {
        return $this->reader($world, $release)->dataPool($id);
    }
}
