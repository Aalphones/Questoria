<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Authoring\Access;
use App\Exceptions\ApiException;
use App\Repositories\ArtworkRepository;
use App\Validators\ArtworkPng;
use DomainException;

final readonly class ArtworkController
{
    private ArtworkRepository $works;

    public function __construct(private Access $access)
    {
        $this->works = new ArtworkRepository();
    }

    public function index(string $profileId): array
    {
        return ['artworks' => $this->works->all($this->authorize($profileId)), 'limit' => ArtworkRepository::MAX_WORKS];
    }

    public function create(string $profileId): array
    {
        $profile = $this->authorize($profileId);
        $limit = (int) ceil(ArtworkPng::MAX_BYTES / 3) * 4 + 4096;
        $raw = file_get_contents('php://input', false, null, 0, $limit + 1);
        if ($raw === false || strlen($raw) > $limit) {
            throw new ApiException(413, 'Das Kunstwerk ist zu groß.');
        }
        $body = json_decode($raw, true);
        if (!is_array($body) || !is_string($body['png'] ?? null) ||
            !$this->id($body['world_id'] ?? null) || !$this->id($body['release_id'] ?? null) ||
            !is_string($body['work_id'] ?? null) || !preg_match('/^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/D', $body['work_id']) ||
            !is_string($body['title'] ?? null) || mb_strlen($body['title']) < 1 || mb_strlen($body['title']) > 120 ||
            !is_int($body['frame_index'] ?? null) || !is_int($body['frame_count'] ?? null) ||
            $body['frame_count'] < 1 || $body['frame_count'] > 6 || $body['frame_index'] < 0 || $body['frame_index'] >= $body['frame_count']) {
            throw new ApiException(400, 'Ungültiges Kunstwerk.');
        }
        try {
            $this->access->play($body['world_id'], $body['release_id']);
        } catch (DomainException) {
            throw new ApiException(404, 'Kunstwerk nicht verfügbar.');
        }
        $png = ArtworkPng::decode($body['png']);
        $work = array_intersect_key($body, array_flip(['world_id', 'release_id', 'work_id', 'title', 'frame_index', 'frame_count']));

        return ['artwork' => $this->works->store($profile, $work + $png)];
    }

    public function image(string $profileId, string $id): never
    {
        $profile = $this->authorize($profileId);
        $png = $this->id($id) ? $this->works->image($profile, $id) : null;
        if ($png === null) {
            throw new ApiException(404, 'Kunstwerk nicht verfügbar.');
        }
        header('Content-Type: image/png');
        header('Content-Length: ' . strlen($png));
        header('Cache-Control: private, no-store');
        header('X-Content-Type-Options: nosniff');
        echo $png;

        exit;
    }

    public function delete(string $profileId, string $id): array
    {
        $profile = $this->authorize($profileId);
        if (!$this->id($id) || !$this->works->delete($profile, $id)) {
            throw new ApiException(404, 'Kunstwerk nicht verfügbar.');
        }

        return ['ok' => true];
    }

    private function authorize(string $profile): int
    {
        if (!preg_match('/^[1-9][0-9]{0,9}$/D', $profile)) {
            throw new ApiException(404, 'Kunstwerk nicht verfügbar.');
        }
        try {
            $this->access->profile((int) $profile);
        } catch (DomainException) {
            throw new ApiException(404, 'Kunstwerk nicht verfügbar.');
        }

        return (int) $profile;
    }

    private function id(mixed $id): bool
    {
        return is_string($id) && preg_match('/^[a-f0-9]{32}$/D', $id) === 1;
    }
}
