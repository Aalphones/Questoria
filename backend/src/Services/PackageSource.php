<?php

declare(strict_types=1);

namespace App\Services;

use App\Authoring\Releases;
use App\Exceptions\ApiException;

/** Das geprüfte Paket einer Entwurfsvorschau unter `storage/packages/<package_id>`; kein Release. */
final class PackageSource implements ContentSource
{
    private ?array $manifest = null;

    public function __construct(private readonly string $world, private readonly string $package, private readonly string $manifestHash)
    {
    }

    public function manifest(): array
    {
        if ($this->manifest !== null) {
            return $this->manifest;
        }
        $manifest = json_decode($this->read('manifest.json', $this->manifestHash), true, flags: JSON_THROW_ON_ERROR);
        if (($manifest['world_id'] ?? null) !== $this->world) {
            throw new ApiException(404, 'Nicht gefunden');
        }

        return $this->manifest = $manifest;
    }

    public function read(string $file, string $digest): string
    {
        $path = Releases::directory('packages', $this->package) . '/' . $file;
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
}
