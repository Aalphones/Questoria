<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Exceptions\ApiException;
use App\Http\RequestBody;
use App\Repositories\LearningRepository;
use App\Repositories\ProfileRepository;
use App\Validators\LearningResultsValidator;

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

    private function requireOwnProfile(int $profileId): int
    {
        if ($this->profiles->findForUser($profileId, (int) $this->authenticatedUser['id']) === null) {
            // 404 wie beim Spielstand: Ein fremdes Profil verrät sich nicht.
            throw new ApiException(404, 'Profil nicht gefunden');
        }

        return $profileId;
    }
}
