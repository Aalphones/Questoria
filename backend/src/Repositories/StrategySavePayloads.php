<?php

declare(strict_types=1);

namespace App\Repositories;

use App\Exceptions\ApiException;
use stdClass;

/** A storage split only; no gameplay or reward calculation is performed here.
 * Players always receive the same hydrated version-6 state shape as before. */
final class StrategySavePayloads
{
    public const MAXIMUM_BASE_BYTES = 262144;
    public const MAXIMUM_PAYLOAD_BYTES = 220000;
    public const MAXIMUM_WIRE_STATE_BYTES = 1048576;
    private const FLAGS = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR;

    /** @return array{json: string, payloads: array<string, array{payload: string, sha256: string}>} */
    public static function split(string $json, int $revision): array
    {
        $state = json_decode($json, false, flags: JSON_THROW_ON_ERROR);
        if (!$state instanceof stdClass) {
            throw new ApiException(422, 'Ungültiger Spielstand');
        }
        $slots = self::slots($state);
        $payloads = [];
        foreach ($slots as $kind => [$owner, $field]) {
            $raw = $owner->{$field};
            // Client-supplied references are never accepted as save input.
            if (!is_string($raw) || strlen($raw) > self::MAXIMUM_PAYLOAD_BYTES) {
                throw new ApiException(422, 'Ungültiger Strategie-Spielstand');
            }
            $sha = hash('sha256', $raw);
            $payloads[$kind] = ['payload' => $raw, 'sha256' => $sha];
            $owner->{$field} = (object) ['$strategy_ref' => (object) ['slot' => $kind, 'revision' => $revision, 'sha256' => $sha]];
        }
        $compact = json_encode($state, self::FLAGS);
        if (strlen($compact) > self::MAXIMUM_BASE_BYTES) {
            throw new ApiException(422, 'Der Spielstand ist zu groß (höchstens 256 KiB ohne Strategie-Partiestände).');
        }
        return ['json' => $compact, 'payloads' => $payloads];
    }

    /** Hydrate at the API boundary. Old embedded snapshots remain supported.
     * Missing or corrupted bytes fail closed, preserving the saved reference. */
    public static function hydrate(string $json, int $revision, array $data): string
    {
        $state = json_decode($json, false, flags: JSON_THROW_ON_ERROR);
        if (!$state instanceof stdClass) {
            throw new ApiException(422, 'Ungültiger Spielstand');
        }
        $changed = false;
        foreach (self::slots($state) as $kind => [$owner, $field]) {
            $ref = $owner->{$field};
            if (is_string($ref)) {
                continue; // pre-split legacy rows
            }
            $entry = $data[$kind] ?? null;
            $r = $ref instanceof stdClass && count(get_object_vars($ref)) === 1 ? ($ref->{'$strategy_ref'} ?? null) : null;
            if (!$r instanceof stdClass || count(get_object_vars($r)) !== 3 || ($r->slot ?? null) !== $kind || ($r->revision ?? null) !== $revision
                || !is_string($r->sha256 ?? null) || !is_array($entry) || !is_string($entry['payload'] ?? null) || !is_string($entry['sha256'] ?? null)
                || strlen($entry['payload']) > self::MAXIMUM_PAYLOAD_BYTES || !hash_equals($r->sha256, $entry['sha256'])
                || !hash_equals($entry['sha256'], hash('sha256', $entry['payload']))) {
                throw new ApiException(422, 'strategy_save_unavailable');
            }
            $owner->{$field} = $entry['payload'];
            $changed = true;
        }
        return $changed ? json_encode($state, self::FLAGS) : $json;
    }

    /** @return array<string,array{0:stdClass,1:string}> */
    private static function slots(stdClass $state): array
    {
        $out = [];
        $run = $state->run->cursor->interaction ?? null;
        if ($run instanceof stdClass && property_exists($run, 'strategyState')) {
            $out['run'] = [$run, 'strategyState'];
        }
        $match = $state->worldProgress->singleGame->match ?? null;
        if ($match instanceof stdClass && ($match->kind ?? null) === 'strategy_simulation' && property_exists($match, 'replay')) {
            $out['match'] = [$match, 'replay'];
        }
        return $out;
    }
}
