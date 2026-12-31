<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth\Scopes;
use App\Authoring\DraftError;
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

/** Speichert, was der Browser je bewerteter Aufgabe meldet, und liefert Lernstände. Ausgewertet wird hier nichts (ADR-067). */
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

    /** Betreiber-Routen: lesen den weltübergreifenden Stand eines beliebigen Profils. */
    public function adminState(string $profileId): array
    {
        $profile = $this->requireOperatorProfile((int) $profileId);

        return (new LearningReader(Connection::pdo()))->state($profile);
    }

    /** Betreiber-Routen: legen die Stufe eines Lernziels fest oder schalten auf Automatik. */
    public function adminRule(string $profileId, string $objectiveId): array
    {
        $profile = $this->requireOperatorProfile((int) $profileId);
        if (!preg_match('/^[a-z0-9_]{3,80}$/D', $objectiveId)) {
            throw new ApiException(422, 'Ungültiges Lernziel');
        }
        $rule = RequestBody::json()['rule'] ?? null;
        if (!in_array($rule, ['auto', 1, 2, 3], true)) {
            throw new ApiException(422, 'Ungültige Stufe');
        }
        try {
            return (new LearningReader(Connection::pdo()))
                ->setRule($profile, $objectiveId, $rule, (int) $this->authenticatedUser['id']);
        } catch (DraftError) {
            throw new ApiException(422, 'Lernziel nicht gefunden');
        }
    }

    public function adminGameRule(string $profileId): array
    {
        $profile = $this->requireOperatorProfile((int) $profileId);
        $rule = RequestBody::json()['rule'] ?? null;
        if (!in_array($rule, ['auto', 1, 2, 3], true)) {
            throw new ApiException(422, 'Ungültige Spielstufe');
        }
        return (new LearningReader(Connection::pdo()))->setGameRule($profile, $rule, (int) $this->authenticatedUser['id']);
    }

    private function requireOperatorProfile(int $profileId): int
    {
        // Vor dem Lesen der Eingabe, damit Nichtbetreiber immer 404 erhalten.
        if (!Scopes::isOperator((int) $this->authenticatedUser['id'])) {
            throw new ApiException(404, 'Nicht gefunden');
        }
        if (!(new LearningReader(Connection::pdo()))->exists($profileId)) {
            throw new ApiException(404, 'Profil nicht gefunden');
        }

        return $profileId;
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
