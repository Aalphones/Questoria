<?php

declare(strict_types=1);

namespace App\Validators;

use App\Exceptions\ApiException;
use Respect\Validation\Exceptions\ValidationException;
use Respect\Validation\Validator;
use stdClass;

final class SavegameValidator
{
    public const SUPPORTED_VERSIONS = [2, 3, 4];

    private const MAXIMUM_POSITION_LENGTH = 100;

    /**
     * 256 KB. Deckel gegen einen kaputten Client, der die Tabelle sonst mit
     * einem einzigen Aufruf sprengt — ein echter Spielstand liegt bei wenigen
     * Kilobyte.
     */
    private const MAXIMUM_STATE_BYTES = 262144;

    /**
     * @param array<string, mixed> $requestBody Assoziativ dekodierter Koerper — fuer die Formpruefung.
     * @param string $rawBody Derselbe Koerper im Original — daraus kommt der Zustand wortgetreu.
     * @return array{expected_revision: int, episode_id: ?string, node_id: ?string, state_json: string, version: int, release_id: ?string}
     */
    public function validateUpsert(array $requestBody, string $rawBody): array
    {
        $positionRule = Validator::optional(Validator::stringType()->length(1, self::MAXIMUM_POSITION_LENGTH));

        $rules = Validator::key('episode_id', $positionRule, false)
            ->key('node_id', $positionRule, false)
            ->key('expected_revision', Validator::intType()->min(0))
            ->key('state', Validator::arrayType());

        try {
            $rules->assert($requestBody);
        } catch (ValidationException $failure) {
            throw new ApiException(422, 'Der Spielstand hat nicht das erwartete Format', $failure);
        }

        $version = $requestBody['state']['version'] ?? null;

        if (!in_array($version, self::SUPPORTED_VERSIONS, true)) {
            throw new ApiException(422, 'update_required');
        }

        return [
            'version' => $version,
            'release_id' => $version === 2 ? null : $this->release($requestBody['state'], $version - 1),
            'expected_revision' => $requestBody['expected_revision'],
            'episode_id' => $this->optionalString($requestBody['episode_id'] ?? null),
            'node_id' => $this->optionalString($requestBody['node_id'] ?? null),
            'state_json' => $this->extractStateJson($rawBody),
        ];
    }

    private function release(array $state, int $progressVersion): ?string
    {
        $progress = $state['worldProgress'] ?? null;
        if (($progress['version'] ?? null) !== $progressVersion) {
            throw new ApiException(422, 'update_required');
        }
        $release = $progress['releaseId'] ?? null;
        if (!array_key_exists('releaseId', $progress) || !array_key_exists('run', $state)
            || ($release === null && $state['run'] !== null)
            || ($release !== null && (!is_string($release) || $release === ''))) {
            throw new ApiException(422, 'Ungültige Releasebindung des Spielstands');
        }

        return $release;
    }

    /**
     * Holt den Zustand aus dem Rohtext statt aus dem assoziativen Array: PHP
     * macht aus einem leeren Objekt `{}` beim Dekodieren eine leere Liste,
     * und die kaeme beim Kind als kaputter Fortschritt wieder an.
     */
    private function extractStateJson(string $rawBody): string
    {
        $body = json_decode($rawBody, false);

        if (!$body instanceof stdClass || !isset($body->state) || !$body->state instanceof stdClass) {
            throw new ApiException(422, 'Der Spielstand hat nicht das erwartete Format');
        }

        $stateJson = json_encode($body->state, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        if ($stateJson === false) {
            throw new ApiException(422, 'Der Spielstand laesst sich nicht speichern');
        }

        if (strlen($stateJson) > self::MAXIMUM_STATE_BYTES) {
            throw new ApiException(422, 'Der Spielstand ist zu groß (höchstens 256 KiB).');
        }

        return $stateJson;
    }

    private function optionalString(mixed $value): ?string
    {
        return $value === null ? null : (string) $value;
    }
}
