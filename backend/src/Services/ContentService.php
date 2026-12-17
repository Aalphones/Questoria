<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\Scopes;
use App\Authoring\Access;
use App\Authoring\Releases;
use App\Database\Connection;
use App\Exceptions\ApiException;
use DomainException;

final readonly class ContentService
{
    public function __construct(private Access $access)
    {
    }

    private function preview(): bool
    {
        return ($_ENV['PLAYER_PREVIEW'] ?? '') === '1' && Scopes::local();
    }

    public function themes(): array
    {
        $items = [];
        if ($this->preview()) {
            $query = Connection::pdo()->prepare(
                "SELECT w.world_id, w.active_release_id AS release_id,
                 COALESCE(o.definition, JSON_OBJECT('id', w.world_id, 'title', JSON_EXTRACT(root.definition, '$.title'))) AS definition
                 FROM worlds w JOIN release_objects root ON root.world_id = w.world_id
                 AND root.release_id = w.active_release_id AND root.kind = 'world' AND root.object_id = w.world_id
                 LEFT JOIN release_objects o ON o.world_id = w.world_id
                 AND o.release_id = w.active_release_id AND o.kind = 'galaxy_entry' AND o.object_id = w.world_id
                 WHERE w.owner_id = ? OR EXISTS (SELECT 1 FROM world_grants g WHERE g.world_id = w.world_id
                 AND g.user_id = ? AND g.permission = 'play' AND g.status = 'active') ORDER BY w.world_id",
            );
            $query->execute([$this->access->accountId, $this->access->accountId]);
            foreach ($query as $row) {
                try {
                    $this->access->play($row['world_id'], $row['release_id']);
                } catch (DomainException) {
                    continue;
                }
                $items[] = ['world_id' => $row['world_id'], 'release_id' => $row['release_id']]
                    + json_decode($row['definition'], true, flags: JSON_THROW_ON_ERROR);
            }
        }

        return ['installed_themes' => $items];
    }

    public function manifest(string $world, string $release): array
    {
        if (!$this->preview() || !preg_match('/^[a-f0-9]{32}$/D', $release)) {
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

    public function asset(string $world, string $release, string $file): string
    {
        $manifest = $this->manifest($world, $release);
        $digest = $manifest['asset_hashes'][$file] ?? throw new ApiException(404, 'Nicht gefunden');

        $query = Connection::pdo()->prepare(
            "SELECT 1 FROM world_assets WHERE world_id = ? AND asset_id = ? AND status = 'ready' AND sha256 = UNHEX(?)",
        );
        $query->execute([$world, $file, $digest]);
        if (!$query->fetchColumn()) {
            throw new ApiException(404, 'Nicht gefunden');
        }

        return $this->read($release, $file, $digest);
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
