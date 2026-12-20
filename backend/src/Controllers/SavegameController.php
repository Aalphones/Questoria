<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Authoring\Access;
use App\Exceptions\ApiException;
use App\Http\JsonResponse;
use App\Http\RequestBody;
use App\Repositories\SavegameRepository;
use App\Validators\SavegameValidator;
use DomainException;

final readonly class SavegameController
{
    private SavegameRepository $savegames;

    public function __construct(private Access $access)
    {
        $this->savegames = new SavegameRepository();
    }

    public function index(string $profileId): array
    {
        $id = $this->authorize($profileId);
        $rows = [];
        foreach ($this->savegames->worlds($id) as $world) {
            try {
                $this->access->playableWorld($world);
            } catch (DomainException) {
                continue;
            }
            $row = $this->savegames->findForProfile($id, $world);
            if ($row !== null) {
                $rows[] = $this->mapSavegame($row);
            }
        }

        return ['savegames' => $rows];
    }

    public function show(string $profileId, string $themeId): array
    {
        $id = $this->authorize($profileId, $themeId);
        $row = $this->savegames->findForProfile($id, $themeId) ?? throw new ApiException(404, 'Kein Spielstand');

        return ['savegame' => $this->mapSavegame($row)];
    }

    public function upsert(string $profileId, string $themeId): array
    {
        $id = $this->authorize($profileId, $themeId);
        $save = (new SavegameValidator())->validateUpsert(RequestBody::json(), RequestBody::raw());
        if ($save['release_id'] !== null) {
            try {
                $this->access->play($themeId, $save['release_id']);
            } catch (DomainException) {
                throw new ApiException(404, 'Spielstand nicht verfügbar');
            }
        }
        $row = $this->savegames->compareAndSave($id, $themeId, $save);
        if ($row === null) {
            $current = $this->savegames->findForProfile($id, $themeId);
            JsonResponse::send(409, ['current_revision' => (int) ($current['revision'] ?? 0)]);
        }

        return ['savegame' => $this->mapSavegame($row)];
    }

    private function authorize(string $profile, ?string $world = null): int
    {
        try {
            $this->access->profile((int) $profile);
            if ($world !== null) {
                $this->access->playableWorld($world);
            }
        } catch (DomainException) {
            throw new ApiException(404, 'Spielstand nicht verfügbar');
        }

        return (int) $profile;
    }

    private function mapSavegame(array $row): array
    {
        return [
            'theme_id' => (string) $row['world_id'],
            'revision' => (int) $row['revision'],
            'episode_id' => $row['episode_id'] === null ? null : (string) $row['episode_id'],
            'node_id' => $row['node_id'] === null ? null : (string) $row['node_id'],
            // Leere Konten bleiben JSON-Objekte.
            'state' => json_decode((string) $row['game_state_json'], false),
            'updated_at' => $row['updated_at'] === null ? null : (string) $row['updated_at'],
        ];
    }
}
