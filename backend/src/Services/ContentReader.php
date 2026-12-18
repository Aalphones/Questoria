<?php

declare(strict_types=1);

namespace App\Services;

use App\Exceptions\ApiException;

final readonly class ContentReader
{
    public function __construct(private ContentSource $source)
    {
    }

    public function manifest(): array
    {
        $manifest = $this->source->manifest();
        unset($manifest['draft_id'], $manifest['revision'], $manifest['validation_hash']);

        return $manifest;
    }

    private function objects(): array
    {
        $manifest = $this->source->manifest();
        $bytes = $this->source->read('content.json', $manifest['content_hash']);

        return json_decode($bytes, true, flags: JSON_THROW_ON_ERROR);
    }

    /** @return array{0: string, 1: string} Inhalt und Medientyp */
    public function asset(string $file): array
    {
        $digest = $this->source->manifest()['asset_hashes'][$file] ?? throw new ApiException(404, 'Nicht gefunden');
        $mime = $this->source->mime($file, $digest);

        return [$this->source->read($file, $digest), $mime === 'audio/x-wav' ? 'audio/wav' : $mime];
    }

    public function world(): array
    {
        $world = $this->source->manifest()['world_id'];
        $objects = $this->objects();
        $result = $objects["world/$world"]['definition'] ?? throw new ApiException(404, 'Nicht gefunden');
        $result['cards'] = $objects["cards/$world"]['definition'] ?? [];

        return $result;
    }

    public function episode(string $id): array
    {
        return $this->objects()["mission/$id"]['definition'] ?? throw new ApiException(404, 'Nicht gefunden');
    }

    public function event(string $id): array
    {
        foreach ($this->objects() as $object) {
            if ($object['id'] === $id && ($object['definition']['event_id'] ?? null) === $id) {
                return $object['definition'];
            }
        }

        throw new ApiException(404, 'Nicht gefunden');
    }
}
