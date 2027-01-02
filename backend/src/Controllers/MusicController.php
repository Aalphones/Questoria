<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Authoring\Access;
use App\Exceptions\ApiException;
use App\Repositories\MusicRepository;
use App\Validators\MusicWebm;
use DomainException;

final readonly class MusicController
{
    private MusicRepository $works;

    public function __construct(private Access $access)
    {
        $this->works = new MusicRepository();
    }

    public function index(string $profileId): array
    {
        return ['music' => $this->works->all($this->authorize($profileId)), 'limit' => MusicRepository::MAX_WORKS];
    }

    public function create(string $profileId): array
    {
        $profile = $this->authorize($profileId);
        $limit = (int) ceil(MusicWebm::MAX_BYTES / 3) * 4 + 4096;
        $raw = file_get_contents('php://input', false, null, 0, $limit + 1);
        if ($raw === false || strlen($raw) > $limit) {
            throw new ApiException(413, 'Die Aufnahme ist zu groß.');
        }
        $body = json_decode($raw, true);
        if (!is_array($body) || !is_string($body['audio'] ?? null) ||
            !$this->id($body['world_id'] ?? null) || !$this->id($body['release_id'] ?? null) ||
            !is_string($body['title'] ?? null) || mb_strlen(trim($body['title'])) < 1 || mb_strlen(trim($body['title'])) > 120) {
            throw new ApiException(400, 'Ungültiges Musikstück.');
        }
        try {
            $this->access->play($body['world_id'], $body['release_id']);
        } catch (DomainException) {
            throw new ApiException(404, 'Musikstück nicht verfügbar.');
        }
        $audio = MusicWebm::decode($body['audio']);
        $work = ['world_id' => $body['world_id'], 'release_id' => $body['release_id'], 'title' => trim($body['title'])];

        return ['music' => $this->works->store($profile, $work + $audio)];
    }

    public function audio(string $profileId, string $id): never
    {
        $profile = $this->authorize($profileId);
        $audio = $this->id($id) ? $this->works->audio($profile, $id) : null;
        if ($audio === null) {
            throw new ApiException(404, 'Musikstück nicht verfügbar.');
        }
        header('Content-Type: audio/webm');
        header('Content-Length: '.strlen($audio));
        header('Cache-Control: private, no-store');
        header('X-Content-Type-Options: nosniff');
        echo $audio;

        exit;
    }

    public function delete(string $profileId, string $id): array
    {
        $profile = $this->authorize($profileId);
        if (!$this->id($id) || !$this->works->delete($profile, $id)) {
            throw new ApiException(404, 'Musikstück nicht verfügbar.');
        }

        return ['ok' => true];
    }

    private function authorize(string $profile): int
    {
        if (!preg_match('/^[1-9][0-9]{0,9}$/D', $profile)) {
            throw new ApiException(404, 'Musikstück nicht verfügbar.');
        }
        try {
            $this->access->profile((int) $profile);
        } catch (DomainException) {
            throw new ApiException(404, 'Musikstück nicht verfügbar.');
        }

        return (int) $profile;
    }

    private function id(mixed $id): bool
    {
        return is_string($id) && preg_match('/^[a-f0-9]{32}$/D', $id) === 1;
    }
}
