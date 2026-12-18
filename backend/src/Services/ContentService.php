<?php

declare(strict_types=1);

namespace App\Services;

use App\Authoring\Access;
use App\Authoring\DraftReader;
use App\Authoring\Releases;
use App\Database\Connection;
use App\Exceptions\ApiException;
use DomainException;

final readonly class ContentService
{
    private const SCOPES = ['all', 'own', 'shared', 'community'];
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
            "SELECT w.world_id, w.active_release_id AS release_id, w.galaxy_slot, w.visibility, u.username AS owner_name,
             w.owner_id = ? AS is_own, EXISTS (SELECT 1 FROM world_grants g WHERE g.world_id = w.world_id
             AND g.user_id = ? AND g.permission = 'play' AND g.status = 'active') AS is_shared,
             COALESCE(o.definition, JSON_OBJECT('id', w.world_id, 'title', JSON_EXTRACT(root.definition, '$.title'))) AS definition
             FROM worlds w JOIN users u ON u.id = w.owner_id JOIN release_objects root ON root.world_id = w.world_id
             AND root.release_id = w.active_release_id AND root.kind = 'world' AND root.object_id = w.world_id
             LEFT JOIN release_objects o ON o.world_id = w.world_id
             AND o.release_id = w.active_release_id AND o.kind = 'galaxy_entry' AND o.object_id = w.world_id
             WHERE w.owner_id = ? OR w.visibility = 'community' OR EXISTS (SELECT 1 FROM world_grants g
             WHERE g.world_id = w.world_id AND g.user_id = ? AND g.permission = 'play' AND g.status = 'active')
             ORDER BY w.galaxy_slot IS NULL, w.galaxy_slot, w.world_id",
        );
        $query->execute([$user, $user, $user, $user]);
        $items = [];
        foreach ($query as $row) {
            $relation = match (true) {
                (bool) $row['is_own'] => 'own',
                (bool) $row['is_shared'] => 'shared',
                default => 'community',
            };
            $matches = match ($scope) {
                'all' => true,
                'own', 'shared' => $relation === $scope,
                'community' => $row['visibility'] === 'community',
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
            ] + $definition;
        }
        try {
            $page = (new DraftReader($this->access))->page($items, ['themes', $scope, $search], $cursor);
        } catch (DomainException) {
            throw new ApiException(400, 'Ungültiger Cursor');
        }

        return ['installed_themes' => $page['items'], 'next_cursor' => $page['next_cursor']];
    }

    public function manifest(string $world, string $release): array
    {
        if (!preg_match('/^[a-f0-9]{32}$/D', $release)) {
            throw new ApiException(404, 'Nicht gefunden');
        }
        try {
            $this->access->play($world, $release);
        } catch (DomainException) {
            throw new ApiException(404, 'Nicht gefunden');
        }
        $query = Connection::pdo()->prepare('SELECT manifest FROM world_releases WHERE world_id = ? AND release_id = ?');
        $query->execute([$world, $release]);
        $manifest = json_decode($query->fetchColumn() ?: '{}', true, flags: JSON_THROW_ON_ERROR);
        if (($manifest['world_id'] ?? null) !== $world || ($manifest['release_id'] ?? null) !== $release) {
            throw new ApiException(404, 'Nicht gefunden');
        }
        unset($manifest['draft_id'], $manifest['revision'], $manifest['validation_hash']);

        return $manifest;
    }

    private function objects(string $world, string $release): array
    {
        $manifest = $this->manifest($world, $release);
        $bytes = $this->read($release, 'content.json', $manifest['content_hash']);

        return json_decode($bytes, true, flags: JSON_THROW_ON_ERROR);
    }

    private function read(string $release, string $file, string $digest): string
    {
        $path = Releases::directory('releases', $release) . '/' . $file;
        $data = is_link($path) ? false : @file_get_contents($path);
        if ($data === false || hash('sha256', $data) !== $digest) {
            throw new ApiException(404, 'Nicht gefunden');
        }

        return $data;
    }

    public function asset(string $world, string $release, string $file): array
    {
        $manifest = $this->manifest($world, $release);
        $digest = $manifest['asset_hashes'][$file] ?? throw new ApiException(404, 'Nicht gefunden');

        $query = Connection::pdo()->prepare(
            "SELECT mime FROM world_assets WHERE world_id = ? AND asset_id = ? AND status = 'ready' AND sha256 = UNHEX(?)",
        );
        $query->execute([$world, $file, $digest]);
        $mime = $query->fetchColumn();
        if (!$mime) {
            throw new ApiException(404, 'Nicht gefunden');
        }

        return [$this->read($release, $file, $digest), $mime === 'audio/x-wav' ? 'audio/wav' : $mime];
    }

    public function world(string $world, string $release): array
    {
        $objects = $this->objects($world, $release);
        $result = $objects["world/$world"]['definition'] ?? throw new ApiException(404, 'Nicht gefunden');
        $result['cards'] = $objects["cards/$world"]['definition'] ?? [];

        return $result;
    }

    public function episode(string $world, string $release, string $id): array
    {
        return $this->objects($world, $release)["mission/$id"]['definition'] ?? throw new ApiException(404, 'Nicht gefunden');
    }

    public function event(string $world, string $release, string $id): array
    {
        foreach ($this->objects($world, $release) as $object) {
            if ($object['id'] === $id && ($object['definition']['event_id'] ?? null) === $id) {
                return $object['definition'];
            }
        }

        throw new ApiException(404, 'Nicht gefunden');
    }
}
