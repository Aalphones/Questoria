<?php

declare(strict_types=1);

namespace App\Services;

use App\Authoring\Access;
use App\Authoring\Assets;
use App\Authoring\AssetValidator;
use App\Authoring\Releases;
use App\Database\Connection;
use App\Exceptions\ApiException;
use DomainException;

/** Ein veröffentlichter Release. Ob der Account ihn spielen darf, entscheidet allein `Access::play`. */
final class ReleaseSource implements ContentSource
{
    private ?array $manifest = null;

    public function __construct(private readonly Access $access, private readonly string $world, private readonly string $release)
    {
    }

    public function manifest(): array
    {
        if ($this->manifest !== null) {
            return $this->manifest;
        }
        if (!preg_match('/^[a-f0-9]{32}$/D', $this->release)) {
            throw new ApiException(404, 'Nicht gefunden');
        }
        try {
            $this->access->play($this->world, $this->release);
        } catch (DomainException) {
            throw new ApiException(404, 'Nicht gefunden');
        }
        $query = Connection::pdo()->prepare('SELECT manifest FROM world_releases WHERE world_id = ? AND release_id = ?');
        $query->execute([$this->world, $this->release]);
        $manifest = json_decode($query->fetchColumn() ?: '{}', true, flags: JSON_THROW_ON_ERROR);
        if (($manifest['world_id'] ?? null) !== $this->world || ($manifest['release_id'] ?? null) !== $this->release) {
            throw new ApiException(404, 'Nicht gefunden');
        }

        return $this->manifest = $manifest;
    }

    public function read(string $file, string $digest): string
    {
        $path = Releases::directory('releases', $this->release) . '/' . $file;
        $data = is_link($path) ? false : @file_get_contents($path);
        if ($data === false || hash('sha256', $data) !== $digest) {
            throw new ApiException(404, 'Nicht gefunden');
        }

        return $data;
    }

    public function mime(string $file, string $digest): string
    {
        return MediaTypes::of($this->world, $file, $digest);
    }

    /** @return array{0: string, 1: string} */
    public function sharedAsset(string $file): array
    {
        $this->manifest();
        if (!preg_match(AssetValidator::ID, $file)) {
            throw new ApiException(404, 'Nicht gefunden');
        }
        $query = Connection::pdo()->prepare(
            "SELECT asset_id, metadata, LOWER(HEX(sha256)) AS sha256, mime FROM world_assets
             WHERE world_id = ? AND asset_id = ? AND shared = 1 AND status = 'ready'",
        );
        $query->execute([$this->world, $file]);
        $item = $query->fetch();
        if (!$item || $item['asset_id'] !== $file) {
            throw new ApiException(404, 'Nicht gefunden');
        }
        $item['metadata'] = json_decode($item['metadata'], true, flags: JSON_THROW_ON_ERROR);
        try {
            $data = Assets::bytes($item);
        } catch (DomainException) {
            throw new ApiException(404, 'Nicht gefunden');
        }
        return [$data, $item['mime'] === 'audio/x-wav' ? 'audio/wav' : $item['mime']];
    }
}
