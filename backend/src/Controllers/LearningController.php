<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Authoring\TaskSets;
use App\Database\Connection;
use App\Exceptions\ApiException;
use App\Http\RequestBody;
use App\Repositories\LearningReader;
use App\Repositories\LearningRepository;
use App\Repositories\ProfileRepository;
use App\Validators\LearningResultsValidator;
use DomainException;
use Respect\Validation\Validator;

/** Speichert, was der Browser je bewerteter Aufgabe meldet. Ausgewertet wird hier nichts (ADR-067). */
final class LearningController
{
    private readonly ProfileRepository $profiles;

    private readonly LearningRepository $learning;

    public function __construct(private readonly array $authenticatedUser)
    {
        $this->profiles = new ProfileRepository();
        $this->learning = new LearningRepository();
    }

    public function store(string $profileId): array
    {
        $id = $this->requireOwnProfile((int) $profileId);
        $run = (new LearningResultsValidator())->validate(RequestBody::json());
        if (!$this->learning->hasRelease($run['world_id'], $run['release_id'])) {
            throw new ApiException(422, 'Dieses Release gehört nicht zu dieser Welt');
        }

        $this->learning->saveRun($id, $run);
        $this->learning->saveResults($id, $run);

        return ['ok' => true];
    }

    public function state(string $profileId): array
    {
        $profile = $this->requireOwnProfile((int) $profileId);
        $world = $_GET['world_id'] ?? null;
        if (!Validator::stringType()->length(1, 100)->validate($world)) {
            throw new ApiException(422, 'Welt angeben');
        }

        return (new LearningReader(Connection::pdo()))->state($profile, $world);
    }

    public function activeSets(string $profileId): array
    {
        $profile = $this->requireOwnProfile((int) $profileId);
        $world = $_GET['world_id'] ?? null;
        $release = $_GET['release_id'] ?? null;
        if (!Validator::stringType()->length(1, 100)->validate($world)
            || !Validator::stringType()->regex('/^[a-f0-9]{32}$/D')->validate($release)) {
            throw new ApiException(422, 'Welt und Release angeben');
        }
        try {
            return (new TaskSets())->active($profile, (int) $this->authenticatedUser['id'], $world, $release);
        } catch (DomainException) {
            throw new ApiException(404, 'Release nicht gefunden');
        }
    }

    public function taskSet(string $profileId, string $setId): array
    {
        $profile = $this->requireOwnProfile((int) $profileId);
        $world = $_GET['world_id'] ?? null;
        $release = $_GET['release_id'] ?? null;
        if (($world !== null || $release !== null) && (!Validator::stringType()->length(1, 100)->validate($world)
            || !Validator::stringType()->regex('/^[a-f0-9]{32}$/D')->validate($release))) {
            throw new ApiException(422, 'Welt und Release angeben');
        }
        try {
            return (new TaskSets())->read($profile, (int) $this->authenticatedUser['id'], $setId, $world, $release);
        } catch (DomainException) {
            throw new ApiException(404, 'Aufgabensatz nicht gefunden');
        }
    }

    private function requireOwnProfile(int $profileId): int
    {
        if ($this->profiles->findForUser($profileId, (int) $this->authenticatedUser['id']) === null) {
            // 404 wie beim Spielstand: Ein fremdes Profil verrät sich nicht.
            throw new ApiException(404, 'Profil nicht gefunden');
        }

        return $profileId;
    }
}
