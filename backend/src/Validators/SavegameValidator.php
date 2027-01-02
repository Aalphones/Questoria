<?php

declare(strict_types=1);

namespace App\Validators;

use App\Exceptions\ApiException;
use App\Repositories\StrategySavePayloads;
use Respect\Validation\Exceptions\ValidationException;
use Respect\Validation\Validator;
use stdClass;

final class SavegameValidator
{
    public const SUPPORTED_VERSIONS = [2, 3, 4, 5, 6, 7];

    private const MAXIMUM_POSITION_LENGTH = 100;

    /** Obergrenzen und Feldform wie in `city.rules.ts` und `savegame-codec.ts`. */
    private const MAXIMUM_ROADS = 4096;
    private const MAXIMUM_ORDERS = 512;
    private const MAXIMUM_PARCELS = 256;
    private const MAXIMUM_STORED = 512;
    private const MAXIMUM_AREAS = 4096;
    private const CELL_PATTERN = '/^(0|-?[1-9]\d{0,5}),(0|-?[1-9]\d{0,5})$/D';

    /**
     * @param array<string, mixed> $requestBody Assoziativ dekodierter Koerper — fuer die Formpruefung.
     * @param string $rawBody Derselbe Koerper im Original — daraus kommt der Zustand wortgetreu.
     * @return array{expected_revision: int, episode_id: ?string, node_id: ?string, state_json: string, version: int, release_id: ?string}
     */
    public function validateUpsert(array $requestBody, string $rawBody): array
    {
        if (strlen($rawBody) > StrategySavePayloads::MAXIMUM_WIRE_STATE_BYTES + 4096) {
            throw new ApiException(413, 'Der Spielstand ist zu groß.');
        }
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

        $run = $requestBody['state']['run'] ?? null;
        if (is_array($run) && (array_key_exists('stages', $run) || array_key_exists('due', $run))) {
            $stages = $run['stages'] ?? null;
            $due = $run['due'] ?? [];
            if ($version < 7 || !is_array($stages) || !is_array($due) || !array_is_list($due)) {
                throw new ApiException(422, 'Ungültige Lernstufen');
            }
            foreach ($stages as $objective => $stage) {
                if (!preg_match('/^[a-z0-9_]{3,80}$/D', (string) $objective) || !in_array($stage, [1, 2, 3], true)) {
                    throw new ApiException(422, 'Ungültige Lernstufe');
                }
            }
            foreach ($due as $objective) {
                if (!is_string($objective) || !isset($stages[$objective])) {
                    throw new ApiException(422, 'Ungültige Wiederholung');
                }
            }
        }
        if (is_array($run) && array_key_exists('gameProfile', $run)) {
            $profile = $run['gameProfile'];
            if ($version < 7 || !is_array($profile) || count($profile) !== 2
                || !in_array($profile['stage'] ?? null, [1, 2, 3], true)
                || !is_string($profile['difficultyLevelId'] ?? null)
                || !preg_match('/^[A-Za-z0-9_][A-Za-z0-9_-]{0,99}$/D', $profile['difficultyLevelId'])) {
                throw new ApiException(422, 'Ungültige Spielstufe');
            }
        }
        if (is_array($run) && array_key_exists('taskSets', $run)) {
            if ($version < 7) {
                throw new ApiException(422, 'update_required');
            }
            $this->taskSets($run['taskSets']);
        }
        return [
            'version' => $version,
            'release_id' => $version === 2 ? null : $this->release($requestBody['state'], min($version - 1, 5)),
            'expected_revision' => $requestBody['expected_revision'],
            'episode_id' => $this->optionalString($requestBody['episode_id'] ?? null),
            'node_id' => $this->optionalString($requestBody['node_id'] ?? null),
            'state_json' => $this->extractStateJson($rawBody),
        ];
    }

    private function taskSets(mixed $value): void
    {
        if (!is_array($value) || array_is_list($value) || count($value) > 10) {
            throw new ApiException(422, 'Ungültige Aufgabensatzbindung');
        }
        foreach ($value as $pool => $set) {
            if (!is_string($pool) || !preg_match('/^[A-Za-z0-9_][A-Za-z0-9_-]{0,99}$/D', $pool)
                || in_array($pool, ['__proto__', 'constructor', 'prototype'], true)
                || !is_string($set) || !preg_match('/^[a-f0-9]{32}$/D', $set)) {
                throw new ApiException(422, 'Ungültige Aufgabensatzbindung');
            }
        }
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
        if ($progressVersion >= 3) {
            $this->city($progress['roads'] ?? [], $progress['orders'] ?? []);
            $this->land($progress['parcels'] ?? [], $progress['sites'] ?? []);
        }
        if ($progressVersion >= 4) {
            $this->sharedCity($progress['stored'] ?? [], $progress['removedRoads'] ?? [], $progress['city'] ?? null);
        }
        if ($progressVersion >= 5) {
            if (isset($progress['singleGame'])) {
                $this->singleGame($progress['singleGame'], $release);
            }
            $this->heroRosters($progress['heroRosters'] ?? []);
            if (array_key_exists('rosterUnlocked', $progress) && $progress['rosterUnlocked'] !== true) {
                throw new ApiException(422, 'Ungültige Kaderfreischaltung');
            }
            $this->hillGarages($progress['hillGarages'] ?? []);
            $this->strategyCampaigns($progress['strategyCampaigns'] ?? []);
            $this->assemblyProjects($progress['assemblyProjects'] ?? []);
        }

        $interaction = $state['run']['cursor']['interaction'] ?? null;
        if (is_array($interaction) && array_key_exists('rallyState', $interaction)) {
            $raw = $interaction['rallyState'];
            if (!is_string($raw) || strlen($raw) > 100000) {
                throw new ApiException(422, 'Ungültiger RC-Spielstand');
            }
            if ($raw !== '') {
                $rally = json_decode($raw, true);
                if (strlen($raw) > (isset($rally['rigid']) ? 100000 : 5000) || !self::validRallySnapshot($rally)) {
                    throw new ApiException(422, 'Ungültiger RC-Spielstand');
                }
            }
        }
        if (is_array($interaction) && array_key_exists('strategyState', $interaction)) {
            $this->strategyCheckpoint($interaction['strategyState']);
        }

        if (is_array($interaction)) {
            if (array_key_exists('semanticChain', $interaction)) {
                $this->semanticCheckpoint($interaction['semanticChain']);
            }
            foreach (['phonemeAssisted', 'phonemeAudioFailed', 'phonemeResultHeard'] as $flag) {
                if (array_key_exists($flag, $interaction)
                    && (!array_key_exists('semanticChain', $interaction) || !is_bool($interaction[$flag]))) {
                    throw new ApiException(422, 'Ungültiger Lautwerkstatt-Spielstand');
                }
            }
        }

        if (is_array($interaction)) {
            if (array_key_exists('learningAttempts', $interaction)) {
                $this->learningAttempts($interaction['learningAttempts']);
            }
            if (array_key_exists('learningHearing', $interaction)) {
                $hearing = $interaction['learningHearing'];
                if (!is_array($hearing) || count($hearing) !== 2
                    || !in_array($hearing['mode'] ?? null, ['read', 'heard', 'assisted'], true)
                    || !is_bool($hearing['audioFailed'] ?? null)) {
                    throw new ApiException(422, 'Ungültiger Hörstatus im Spielstand');
                }
            }
            if (array_key_exists('learningHelp', $interaction)
                && !in_array($interaction['learningHelp'], ['none', 'orientation', 'shown', 'read_aloud'], true)) {
                throw new ApiException(422, 'Ungültige Lernhilfe im Spielstand');
            }
        }

        if (is_array($interaction) && array_key_exists('mathFlashSeen', $interaction) && !is_bool($interaction['mathFlashSeen'])) {
            throw new ApiException(422, 'Ungültiger Mengenblitz-Spielstand');
        }
        if (is_array($interaction) && array_key_exists('memoryGroups', $interaction)
            && !\App\Authoring\NumberMemoryRules::validReplay($interaction['memoryGroups'])) {
            throw new ApiException(422, 'Ungültiger Zahlen-Memory-Spielstand');
        }
        if (is_array($interaction) && array_key_exists('stageResume', $interaction)) {
            if (array_diff(array_keys($interaction), ['pageIndex', 'segmentIndex', 'stageResume']) !== []
                || !is_int($interaction['pageIndex'] ?? null) || $interaction['pageIndex'] < 0 || $interaction['pageIndex'] > 59
                || !is_int($interaction['segmentIndex'] ?? null) || $interaction['segmentIndex'] < 0 || $interaction['segmentIndex'] > 31
                || !is_int($interaction['stageResume']) || $interaction['stageResume'] < 0 || $interaction['stageResume'] > 120000) {
                throw new ApiException(422, 'Ungültiger Bilderbuch-Spielstand');
            }
        }

        if (is_array($interaction) && array_key_exists('searchSceneState', $interaction)
            && !\App\Authoring\SearchSceneRules::validReplay($interaction['searchSceneState'])) {
            throw new ApiException(422, 'Ungültiger Wimmelbild-Spielstand');
        }
        if (is_array($interaction) && array_key_exists('traceStory', $interaction)
            && !\App\Authoring\TraceStoryRules::validReplay($interaction['traceStory'])) {
            throw new ApiException(422, 'Ungültiger Schreibgeschichten-Spielstand');
        }

        if (is_array($interaction['climb'] ?? null) && array_key_exists('platformerPhysics', $interaction['climb'])
            && !\App\Authoring\PlatformerPhysicsRules::validReplay($interaction['climb']['platformerPhysics'])) {
            throw new ApiException(422, 'Ungültiger Kletter-Physik-Spielstand');
        }

        if (is_array($interaction) && array_key_exists('gridAssessmentRetries', $interaction)) {
            $retries = $interaction['gridAssessmentRetries'];
            if (!is_int($retries) || $retries < 0 || $retries > 1000 || !isset($interaction['gridReplay'])) {
                throw new ApiException(422, 'Ungültige Grid-Lernantworten');
            }
        }
        if (is_array($interaction) && array_key_exists('gridReplay', $interaction)) {
            if (!\App\Authoring\GridPuzzleRules::validReplay($interaction['gridReplay'])) {
                throw new ApiException(422, 'Ungültige Grid-Spielzüge');
            }
        }

        if (is_array($interaction) && array_key_exists('hillState', $interaction)) {
            $this->hillCheckpoint($interaction['hillState']);
        }

        if (is_array($interaction) && array_key_exists('physicsReplay', $interaction)
            && !\App\Authoring\PhysicsCoreRules::validReplay($interaction['physicsReplay'])) {
            throw new ApiException(422, 'Ungültiger Physik-Spielstand');
        }

        return $release;
    }

    /** Strict, bounded actual answer history; mirrors the browser codec. */
    private function learningAttempts(mixed $value): void
    {
        if (!is_array($value) || !array_is_list($value) || count($value) > 50) {
            throw new ApiException(422, 'Ungültige Lernantworten im Spielstand');
        }
        $previous = -1;
        foreach ($value as $row) {
            $keys = is_array($row) ? array_keys($row) : [];
            sort($keys);
            if ($keys !== ['audioFailed', 'correct', 'durationMs', 'expected', 'given', 'help', 'item', 'mode', 'occurredAt']
                || !is_int($row['item']) || $row['item'] <= $previous || $row['item'] > 1000
                || !is_string($row['given']) || mb_strlen($row['given']) > 1000
                || ($row['expected'] !== null && (!is_string($row['expected']) || mb_strlen($row['expected']) > 1000))
                || !is_bool($row['correct']) || !is_bool($row['audioFailed'])
                || !in_array($row['help'], ['none', 'orientation', 'shown', 'read_aloud'], true)
                || !in_array($row['mode'], ['read', 'assisted', 'heard'], true)
                || !is_int($row['durationMs']) || $row['durationMs'] < 0 || $row['durationMs'] > 600000
                || !is_string($row['occurredAt']) || preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/D', $row['occurredAt']) !== 1
                || strtotime($row['occurredAt']) === false) {
                throw new ApiException(422, 'Ungültige Lernantwort im Spielstand');
            }
            $previous = $row['item'];
        }
    }

    /** Shape and bounds mirror the browser codec; release-specific path validity is restored by the mechanic. */
    private function semanticCheckpoint(mixed $value): void
    {
        if ($value === null) {
            return;
        }
        $fail = static function (): never {
            throw new ApiException(422, 'Ungültiger Verbindungs-Spielstand');
        };
        $id = static fn (mixed $entry): bool => is_string($entry)
            && preg_match('/^[a-zA-Z0-9_-]{1,80}$/D', $entry)
            && !in_array($entry, ['__proto__', 'constructor', 'prototype'], true);
        $path = static function (mixed $entries, int $min) use ($id): bool {
            return is_array($entries) && array_is_list($entries) && count($entries) >= $min && count($entries) <= 12
                && !array_filter($entries, static fn (mixed $entry): bool => !$id($entry));
        };
        if (!is_array($value) || count($value) !== 4 || array_diff(array_keys($value), ['path', 'found', 'attempts', 'done'])
            || !$path($value['path'] ?? null, 0) || !is_array($value['found'] ?? null) || !array_is_list($value['found'])
            || count($value['found']) > 24 || !is_int($value['attempts'] ?? null) || $value['attempts'] < 0
            || $value['attempts'] > 1_000_000 || !is_bool($value['done'] ?? null)) {
            $fail();
        }
        $seen = [];
        foreach ($value['found'] as $entry) {
            if (!is_array($entry) || count($entry) !== 2 || !$id($entry['id'] ?? null)
                || !$path($entry['path'] ?? null, 2) || isset($seen[$entry['id']])) {
                $fail();
            }
            $seen[$entry['id']] = true;
        }
    }

    private function hillGarage(mixed $value): void
    {
        if (!is_array($value) || count($value) !== 4
            || array_diff(array_keys($value), ['coins', 'engine', 'tires', 'nitro']) !== []
            || !is_int($value['coins'] ?? null) || $value['coins'] < 0 || $value['coins'] > 1_000_000) {
            throw new ApiException(422, 'Ungültige Bergfahrt-Garage');
        }
        foreach (['engine', 'tires', 'nitro'] as $part) {
            if (!is_int($value[$part] ?? null) || $value[$part] < 0 || $value[$part] > 5) {
                throw new ApiException(422, 'Ungültiges Bergfahrt-Upgrade');
            }
        }
    }

    private function hillGarages(mixed $value): void
    {
        if (!is_array($value) || ($value && array_is_list($value)) || count($value) > 24) {
            throw new ApiException(422, 'Ungültige Bergfahrt-Garagen');
        }
        foreach ($value as $key => $garage) {
            if (!is_string($key) || !preg_match('/^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/D', $key)
                || in_array($key, ['__proto__', 'constructor', 'prototype'], true)) {
                throw new ApiException(422, 'Ungültiger Garage-Schlüssel');
            }
            $this->hillGarage($garage);
        }
    }

    private function hillCheckpoint(mixed $raw, bool $allowRigid = true): void
    {
        $fail = static function (): never {
            throw new ApiException(422, 'Ungültiger Bergfahrt-Spielstand');
        };
        if ($raw === '') {
            return;
        }
        if (!is_string($raw) || strlen($raw) > 100_000) {
            $fail();
        }
        $actions = json_decode($raw, true);
        if (is_array($actions) && !array_is_list($actions)) {
            $profile = $actions['profile'] ?? null;
            $sailing = $profile === 'hill-sailing-v1';
            $keys = array_keys($actions);
            $validKeys = $sailing ? ($keys === ['profile', 'actions'] || $keys === ['profile', 'route', 'actions'] || count($keys) === 3 && in_array('profile', $keys, true) && in_array('actions', $keys, true) && in_array('route', $keys, true)) : count($actions) === 2;
            if (!$allowRigid || !$validKeys || !in_array($profile, ['hill-rigid-v1', 'hill-mount-v1', 'hill-sailing-v1'], true)
                || $sailing && isset($actions['route']) && (!is_string($actions['route']) || preg_match('/^[a-zA-Z0-9_-]{1,48}$/D', $actions['route']) !== 1)) {
                $fail();
            }
            $actions = $actions['actions'] ?? null;
        }
        if (!is_array($actions) || !array_is_list($actions) || count($actions) > 4000) {
            $fail();
        }
        $ticks = 0;
        foreach ($actions as $action) {
            if (!is_array($action) || !is_string($action['type'] ?? null)) {
                $fail();
            }
            if (in_array($action['type'], ['start', 'retry'], true)) {
                if (count($action) !== 1) {
                    $fail();
                }
            } elseif ($action['type'] === 'upgrade') {
                if (count($action) !== 2 || !in_array($action['part'] ?? null, ['engine', 'tires', 'nitro'], true)) {
                    $fail();
                }
            } elseif ($action['type'] === 'drive') {
                if (count($action) !== 5 || !is_int($action['ticks'] ?? null) || $action['ticks'] < 1 || $action['ticks'] > 600
                    || !is_bool($action['gas'] ?? null) || !is_bool($action['brake'] ?? null) || !is_bool($action['nitro'] ?? null)
                    || ($ticks += $action['ticks']) > 54_000) {
                    $fail();
                }
            } else {
                $fail();
            }
        }
    }

    /** Format and size only. Gameplay and the replay remain the engine's responsibility. */
    private function strategyCheckpoint(mixed $raw): void
    {
        $fail = static function (): never {
            throw new ApiException(422, 'Ungültiger Strategie-Spielstand');
        };
        if (!is_string($raw) || strlen($raw) > 220000) {
            $fail();
        }
        $value = json_decode($raw, true);
        $large = is_array($value) && ($value['scale'] ?? null) === 'large';
        $moba = is_array($value) && array_key_exists('moba', $value);
        if (is_array($value) && (array_key_exists('scale', $value) && !$large ||  $large && strlen($raw) > 180000
            || $large && array_intersect(['management', 'operations'], array_keys($value)) !== [])) {
            $fail();
        }
        $coord = $large ? 127 : 19;
        $entityCap = $large ? 300 : 40;
        $idCap = $large ? 2000000 : 1000000;
        if (!$large && is_array($value) && !array_key_exists('logistics', $value) && !array_key_exists('scenario', $value) && !array_key_exists('development', $value) && !array_key_exists('opponent', $value)
            && !array_key_exists('management', $value) && !array_key_exists('operations', $value) && !array_key_exists('tactics', $value) && !array_key_exists('factions', $value) && !array_key_exists('terrainRuntime', $value) && strlen($raw) > 24000
            && !(is_array($value['troops'] ?? null) && array_any($value['troops'], static fn (mixed $u): bool => is_array($u) && array_key_exists('level', $u)))
            && !(is_array($value['history'] ?? null) && array_any($value['history'], static fn (mixed $m): bool => is_array($m) && in_array($m['kind'] ?? '', ['fortify', 'formation', 'embark', 'disembark', 'waypoints', 'terrain_action', 'build_batch', 'building_demolish_batch'], true)))) {
            $fail();
        }
        $int = static fn (mixed $v, int $min, int $max): bool => is_int($v) && $v >= $min && $v <= $max;
        $id = static fn (mixed $v): bool => is_string($v) && preg_match('/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/D', $v) === 1
            && !in_array($v, ['constructor', 'prototype'], true);
        if (!is_array($value)
            || array_diff(array_keys($value), ['version', 'definition', 'scale', 'tick', 'sequence', 'nextId', 'phase', 'view', 'resources', 'structures', 'troops', 'bolts', 'history', 'research', 'logistics', 'civic', 'scenario', 'economy', 'development', 'opponent', 'enemyResources', 'management', 'operations', 'terrainRuntime', 'opponentLocal', 'tactics', 'factions', 'moba']) !== []
            || ($value['version'] ?? null) !== 1 || !$id($value['definition'] ?? null)
            || !$int($value['tick'] ?? null, 0, $large ? 12000 : 6000) || !$int($value['sequence'] ?? null, 0, $moba ? 1600 : ($large ? 384 : 128))
            || !$int($value['nextId'] ?? null, 1, $idCap)
            || !in_array($value['phase'] ?? '', ['active', 'won', 'lost', 'draw'], true)) {
            $fail();
        }
        if (!array_key_exists('view', $value)) {
            $fail();
        }
        if ($value['view'] !== null) {
            $view = $value['view'];
            $ids = static fn (mixed $v): bool => is_array($v) && array_is_list($v) && count($v) <= 12
                && array_all($v, $id) && count(array_unique($v)) === count($v);
            if (!is_array($view) || array_diff(array_keys($view), ['zoom', 'x', 'y', 'selected', 'build', 'research_open', 'routes_open', 'selected_tech', 'selection', 'groups']) !== []
                || (!is_int($view['zoom'] ?? null) && !is_float($view['zoom'] ?? null)) || !is_finite((float) $view['zoom']) || $view['zoom'] < 1 || $view['zoom'] > ($large ? 32 : 3)
                || !$int($view['x'] ?? null, ($large ? -100000 : -10000), ($large ? 100000 : 10000)) || !$int($view['y'] ?? null, ($large ? -100000 : -10000), ($large ? 100000 : 10000))
                || !array_key_exists('selected', $view) || ($view['selected'] !== null && !$id($view['selected']))
                || !array_key_exists('build', $view) || ($view['build'] !== null && !$id($view['build']))
                || (array_key_exists('research_open', $view) && !is_bool($view['research_open']))
                || (array_key_exists('routes_open', $view) && !is_bool($view['routes_open']))
                || (array_key_exists('selected_tech', $view) && $view['selected_tech'] !== null && !$id($view['selected_tech']))
                || (array_key_exists('selection', $view) && !$ids($view['selection']))) {
                $fail();
            }
            if (array_key_exists('groups', $view)) {
                if (!is_array($view['groups']) || count($view['groups']) > 9) {
                    $fail();
                }
                foreach ($view['groups'] as $group => $members) {
                    if (preg_match('/^[1-9]$/D', (string) $group) !== 1 || !$ids($members)) {
                        $fail();
                    }
                }
            }
        }
        $routeOptions = static function (array $r, bool $cargo = false) use ($id, $int): bool {
            if (isset($r['reserve']) && !$int($r['reserve'], 0, 100000)) {
                return false;
            }
            if (!array_key_exists('fallbacks', $r)) {
                return true;
            }
            $f = $r['fallbacks'];
            return is_array($f) && array_is_list($f) && count($f) <= 3 && count(array_unique($f, SORT_REGULAR)) === count($f)
                && array_all($f, static fn (mixed $k): bool => $id($k) && $k !== ($r['source'] ?? null) && $k !== ($r['target'] ?? null));
        };
        $entities = static fn (mixed $v): bool => is_array($v) && array_is_list($v) && count($v) <= $entityCap;
        if (!$entities($value['structures'] ?? null) || !$entities($value['troops'] ?? null)
            || count($value['structures']) + count($value['troops']) > $entityCap
            || ($large && (count($value['structures']) > 100 || count($value['troops']) > 200))
            || !is_array($value['bolts'] ?? null) || !array_is_list($value['bolts']) || count($value['bolts']) > ($large ? 300 : 100)
            || !is_array($value['history'] ?? null) || !array_is_list($value['history']) || count($value['history']) !== $value['sequence']
            || !is_array($value['resources'] ?? null) || count($value['resources']) > 6) {
            $fail();
        }
        foreach ($value['resources'] as $name => $amount) {
            if (!$id((string) $name) || !$int($amount, 0, 100000)) {
                $fail();
            }
        }
        if (array_key_exists('scenario', $value)) {
            $scenario = $value['scenario'];
            if (!is_array($scenario) || array_diff(array_keys($scenario), ['goals', 'triggerCounts', 'triggerLast', 'blocked', 'notices', 'spawned', 'productionBaseline']) !== []
                || !is_array($scenario['goals'] ?? null) || count($scenario['goals']) > 32
                || !is_array($scenario['triggerCounts'] ?? null) || count($scenario['triggerCounts']) > 20
                || !is_array($scenario['triggerLast'] ?? null) || count($scenario['triggerLast']) > 20
                || !is_array($scenario['blocked'] ?? null) || !array_is_list($scenario['blocked']) || count($scenario['blocked']) > 128
                || !is_array($scenario['notices'] ?? null) || !array_is_list($scenario['notices']) || count($scenario['notices']) > 8) {
                $fail();
            }
            foreach ($scenario['goals'] as $key => $progress) {
                if (!$id((string) $key) || !is_array($progress) || array_diff(array_keys($progress), ['value', 'complete']) !== []
                    || !$int($progress['value'] ?? null, 0, 100000) || !is_bool($progress['complete'] ?? null)) {
                    $fail();
                }
            }
            foreach (['triggerCounts' => 20, 'triggerLast' => ($large ? 12000 : 6000)] as $property => $maximum) {
                foreach ($scenario[$property] as $key => $n) {
                    if (!$id((string) $key) || !$int($n, 0, $maximum)) {
                        $fail();
                    }
                }
            }
            if (array_key_exists('spawned', $scenario)) {
                if (!is_array($scenario['spawned']) || count($scenario['spawned']) > 20) {
                    $fail();
                }
                $seen = [];
                foreach ($scenario['spawned'] as $key => $members) {
                    if (!$id((string) $key) || !is_array($members) || !array_is_list($members) || count($members) > 20 || count($members) !== ($scenario['triggerCounts'][$key] ?? 0)) {
                        $fail();
                    }
                    foreach ($members as $member) {
                        if (!is_string($member) || preg_match('/^spawn-[1-9][0-9]{0,6}$/D', $member) !== 1 || isset($seen[$member])) {
                            $fail();
                        }
                        $seen[$member] = true;
                    }
                }
            }
            if (array_key_exists('productionBaseline', $scenario)) {
                if (!is_array($scenario['productionBaseline']) || count($scenario['productionBaseline']) > 32) {
                    $fail();
                }
                foreach ($scenario['productionBaseline'] as $key => $amount) {
                    if (!$id((string) $key) || !$int($amount, 0, 100000)) {
                        $fail();
                    }
                }
            }
            foreach ($scenario['blocked'] as $block) {
                if (!is_array($block) || array_diff(array_keys($block), ['x', 'y', 'until']) !== []
                    || !$int($block['x'] ?? null, 0, 127) || !$int($block['y'] ?? null, 0, 127)
                    || !$int($block['until'] ?? null, 1, $large ? 13200 : 7200)) {
                    $fail();
                }
            }
            foreach ($scenario['notices'] as $notice) {
                if (!is_array($notice) || array_diff(array_keys($notice), ['key', 'label', 'style', 'until']) !== []
                    || !is_string($notice['key'] ?? null) || strlen($notice['key']) > 64
                    || !is_string($notice['label'] ?? null) || mb_strlen($notice['label']) > 120 || trim($notice['label']) === ''
                    || !in_array($notice['style'] ?? null, ['warning', 'info', 'success'], true) || !$int($notice['until'] ?? null, 1, $large ? 13200 : 7200)) {
                    $fail();
                }
            }
        }
        if (array_key_exists('terrainRuntime', $value)) {
            self::strategyTerrainRuntime($value['terrainRuntime'], $value['tick'], $int, $fail, $large);
        }
        $research = $value['research'] ?? null;
        if (array_key_exists('research', $value)) {
            if (!is_array($research) || array_diff(array_keys($research), ['completed', 'queue']) !== []
                || !is_array($research['completed'] ?? null) || !array_is_list($research['completed'])
                || !is_array($research['queue'] ?? null) || !array_is_list($research['queue'])
                || count($research['queue']) > 4 || count($research['completed']) + count($research['queue']) > 12) {
                $fail();
            }
            $keys = [];
            foreach ($research['completed'] as $key) {
                if (!$id($key) || isset($keys[$key])) {
                    $fail();
                }
                $keys[$key] = true;
            }
            foreach ($research['queue'] as $job) {
                if (!is_array($job) || array_diff(array_keys($job), ['id', 'remaining', 'paused']) !== [] || (array_key_exists('paused', $job) && !is_bool($job['paused']))
                    || !$id($job['id'] ?? null) || isset($keys[$job['id']])
                    || !$int($job['remaining'] ?? null, 1, 1200)) {
                    $fail();
                }
                $keys[$job['id']] = true;
            }
        }
        $development = $value['development'] ?? null;
        if (array_key_exists('development', $value)) {
            self::strategyDevelopmentCheckpoint($development, $id, $int, $fail, $large);
        }
        if ($moba) {
            $m = $value['moba'];
            if ($development === null || !is_array($m) || array_diff(array_keys($m), ['direction', 'nextWave', 'respawns', 'routes', 'selection', 'campRespawns', 'buffs', 'passiveReady', 'lockedTarget', 'botGold']) !== []
                || !is_array($m['direction'] ?? null) || array_diff(array_keys($m['direction']), ['x', 'y']) !== []
                || !$int($m['direction']['x'] ?? null, -1, 1) || !$int($m['direction']['y'] ?? null, -1, 1)
                || !$int($m['nextWave'] ?? null, 1, 13200) || !is_array($m['respawns'] ?? null) || count($m['respawns']) > 10
                || !is_array($m['routes'] ?? null) || count($m['routes']) > 200) {
                $fail();
            }
            if (array_key_exists('selection', $m)) {
                $pick = $m['selection'];
                if ($pick === null ? $value['tick'] !== 0 || $value['sequence'] !== 0 : !is_array($pick) || array_diff(array_keys($pick), ['type', 'position']) !== [] || !$id($pick['type'] ?? null) || !$id($pick['position'] ?? null)) {
                    $fail();
                }
            }
            if (isset($m['botGold'])) {
                if (!is_array($m['botGold']) || count($m['botGold']) > 9) {
                    $fail();
                }
                foreach ($m['botGold'] as $key => $cash) {
                    if (!$id((string) $key) || !$int($cash, 0, 100000)) {
                        $fail();
                    }
                }
            }
            if (isset($m['lockedTarget']) && !$id($m['lockedTarget'])) {
                $fail();
            }
            if (isset($m['passiveReady'])) {
                if (!is_array($m['passiveReady']) || count($m['passiveReady']) > 10) {
                    $fail();
                }
                foreach ($m['passiveReady'] as $key => $due) {
                    if (!$id((string) $key) || !$int($due, 1, 13200)) {
                        $fail();
                    }
                }
            }
            if (isset($m['campRespawns'])) {
                if (!is_array($m['campRespawns']) || count($m['campRespawns']) > 16) {
                    $fail();
                }
                foreach ($m['campRespawns'] as $key => $due) {
                    if (!$id((string) $key) || !$int($due, 1, 15600)) {
                        $fail();
                    }
                }
            }
            if (isset($m['buffs'])) {
                if (!is_array($m['buffs']) || array_diff(array_keys($m['buffs']), ['player', 'enemy']) !== []) {
                    $fail();
                }
                foreach ($m['buffs'] as $buff) {
                    if (!is_array($buff) || array_diff(array_keys($buff), ['damage_bonus', 'until']) !== [] || !$int($buff['damage_bonus'] ?? null, 1, 100) || !$int($buff['until'] ?? null, 1, 15600)) {
                        $fail();
                    }
                }
            }
            foreach ($m['respawns'] as $key => $due) {
                if (!$id((string) $key) || !$int($due, 1, 12600)) {
                    $fail();
                }
            }
            foreach ($m['routes'] as $key => $route) {
                if (!$id((string) $key) || !is_array($route) || array_diff(array_keys($route), ['lane', 'step']) !== []
                    || !$id($route['lane'] ?? null) || !$int($route['step'] ?? null, 0, 31)) {
                    $fail();
                }
            }
        }
        $logistics = $value['logistics'] ?? null;
        if (array_key_exists('logistics', $value)) {
            $balances = static fn (mixed $v): bool => is_array($v) && count($v) <= 6
                && array_all(array_keys($v), static fn (mixed $key): bool => $id((string) $key))
                && array_all($v, static fn (mixed $n): bool => $int($n, 0, 100000));
            if (!is_array($logistics) || array_diff(array_keys($logistics), ['sites', 'routes', 'carriers', 'delivered', 'nextCarrier', 'produced', 'routeCursor', 'operationsReserved', 'automation']) !== []
                || !is_array($logistics['sites'] ?? null) || count($logistics['sites']) > ($large ? 100 : 40)
                || !is_array($logistics['delivered'] ?? null) || count($logistics['delivered']) > ($large ? 100 : 40)
                || !is_array($logistics['routes'] ?? null) || !array_is_list($logistics['routes']) || count($logistics['routes']) > 12
                || !is_array($logistics['carriers'] ?? null) || !array_is_list($logistics['carriers']) || count($logistics['carriers']) > 12
                || !$int($logistics['nextCarrier'] ?? null, 1, 1000000)) {
                $fail();
            }
            foreach ($logistics['sites'] as $key => $site) {
                if (!$id((string) $key) || !is_array($site) || !$balances($site['stock'] ?? null) || !$int($site['remaining'] ?? null, 0, 1200)) {
                    $fail();
                }
            }
            foreach ($logistics['delivered'] as $key => $stock) {
                if (!$id((string) $key) || !$balances($stock)) {
                    $fail();
                }
            }
            if (array_key_exists('automation', $logistics) && $logistics['automation'] !== 'automatic') {
                $fail();
            }
            if (array_key_exists('routeCursor', $logistics) && !$int($logistics['routeCursor'], 0, 12)) {
                $fail();
            }
            if (array_key_exists('operationsReserved', $logistics)) {
                if (!array_key_exists('operations', $value) || !is_array($logistics['operationsReserved']) || count($logistics['operationsReserved']) > 40) {
                    $fail();
                }
                foreach ($logistics['operationsReserved'] as $key => $stock) {
                    if (!$id((string)$key) || !$balances($stock)) {
                        $fail();
                    }
                }
            }
            if (array_key_exists('produced', $logistics)) {
                if (!is_array($logistics['produced']) || count($logistics['produced']) > 148) {
                    $fail();
                }
                foreach ($logistics['produced'] as $key => $stock) {
                    if (!$id((string) $key) || !$balances($stock)) {
                        $fail();
                    }
                }
            }
            $routes = $carriers = $cargoRoutes = [];
            foreach ($logistics['routes'] as $route) {
                if (!is_array($route) || !$id($route['id'] ?? null) || isset($routes[$route['id']])
                    || !$id($route['source'] ?? null) || !$id($route['target'] ?? null) || $route['source'] === $route['target']
                    || !$id($route['resource_id'] ?? null) || !$int($route['amount'] ?? null, 1, 100000) || !$routeOptions($route)) {
                    $fail();
                }
                if (array_key_exists('plan', $route)) {
                    $plan = $route['plan'];
                    if (!is_array($plan) || !$id($plan['id'] ?? null) || !$int($plan['leg'] ?? null, 0, 7) || !$int($plan['readyAt'] ?? null, 0, $large ? 13200 : 7200) || !(array_key_exists('x', $plan) && array_key_exists('y', $plan) && ($plan['x'] === null && $plan['y'] === null || $int($plan['x'], 0, $coord) && $int($plan['y'], 0, $coord)))) {
                        $fail();
                    }
                }
                $routes[$route['id']] = true;
            }
            foreach ($logistics['carriers'] as $cargo) {
                if (!is_array($cargo) || !$int($cargo['id'] ?? null, 1, $logistics['nextCarrier'] - 1) || isset($carriers[$cargo['id']])
                    || !$id($cargo['route'] ?? null) || isset($cargoRoutes[$cargo['route']])
                    || !$id($cargo['source'] ?? null) || !$id($cargo['target'] ?? null) || !$id($cargo['resource_id'] ?? null)
                    || !$int($cargo['amount'] ?? null, 1, 100000) || !$int($cargo['x'] ?? null, 0, $coord) || !$int($cargo['y'] ?? null, 0, $coord)
                    || !$int($cargo['nextMove'] ?? null, 0, $large ? 12200 : 6200) || !is_bool($cargo['returning'] ?? null) || !is_bool($cargo['stalled'] ?? null) || !$routeOptions($cargo, true)) {
                    $fail();
                }
                $carriers[$cargo['id']] = $cargoRoutes[$cargo['route']] = true;
            }
        }
        $civic = $value['civic'] ?? null;
        if (array_key_exists('civic', $value)) {
            if ($logistics === null || !is_array($civic) || array_diff(array_keys($civic), ['homes', 'trades']) !== []
                || !is_array($civic['homes'] ?? null) || count($civic['homes']) > ($large ? 100 : 40) || !is_array($civic['trades'] ?? null) || count($civic['trades']) > 12) {
                $fail();
            }
            foreach ($civic['homes'] as $key => $home) {
                if (!$id((string) $key) || !is_array($home) || array_diff(array_keys($home), ['residents', 'happiness', 'nextCycle']) !== []
                    || !$int($home['residents'] ?? null, 0, 100) || !$int($home['happiness'] ?? null, 0, 100) || !$int($home['nextCycle'] ?? null, 0, $large ? 13200 : 7200)) {
                    $fail();
                }
            }
            foreach ($civic['trades'] as $key => $n) {
                if (!$id((string) $key) || !$int($n, 0, 100)) {
                    $fail();
                }
            }
        }
        $economy = $value['economy'] ?? null;
        if (array_key_exists('economy', $value)) {
            if ($civic === null || !is_array($economy) || array_diff(array_keys($economy), ['jobs', 'tiers', 'maintenance', 'suppliers']) !== []) {
                $fail();
            }
            foreach (['jobs', 'tiers', 'maintenance', 'suppliers'] as $part) {
                if (!is_array($economy[$part] ?? null) || count($economy[$part]) > ($part === 'suppliers' ? 12 : ($large ? 100 : 40))) {
                    $fail();
                }
                foreach ($economy[$part] as $key => $v) {
                    if (!$id((string) $key) || !is_array($v)) {
                        $fail();
                    }
                    if ($part === 'jobs' && !$int($v['workers'] ?? null, 0, 100)) {
                        $fail();
                    }
                    if ($part === 'tiers' && (!$int($v['level'] ?? null, 0, 4) || !$int($v['good'] ?? null, 0, 20) || !$int($v['bad'] ?? null, 0, 20))) {
                        $fail();
                    }
                    if ($part === 'maintenance' && (!$int($v['next'] ?? null, 0, $large ? 13200 : 7200) || !is_bool($v['paid'] ?? null))) {
                        $fail();
                    }
                    if ($part === 'suppliers' && (!$int($v['cash'] ?? null, 0, 100000) || !$balances($v['stock'] ?? null))) {
                        $fail();
                    }
                }
            }
        }
        if (array_key_exists('opponent', $value)) {
            $ai = $value['opponent'];
            $funds = $value['enemyResources'] ?? null;
            if (!is_array($ai) || array_diff(array_keys($ai), ['nextThink', 'decisions', 'traded', 'lastAction']) !== [] || !$int($ai['nextThink'] ?? null, 0, $large ? 12200 : 6200) || !$int($ai['decisions'] ?? null, 0, $large ? 12000 : 6000)
                || !array_key_exists('lastAction', $ai) || ($ai['lastAction'] !== null && !$id($ai['lastAction'])) || !is_array($ai['traded'] ?? null) || count($ai['traded']) > 12 || !is_array($funds) || count($funds) > 6) {
                $fail();
            }
            foreach ($ai['traded'] as $k => $n) {
                if (!$id((string) $k) || !$int($n, 0, 100)) {
                    $fail();
                }
            }
            foreach ($funds as $k => $n) {
                if (!$id((string) $k) || !$int($n, 0, 100000)) {
                    $fail();
                }
            }
        } elseif (array_key_exists('enemyResources', $value)) {
            $fail();
        }
        $operations = $value['operations'] ?? null;
        if (array_key_exists('operations', $value) && !StrategyOperationsSave::valid($operations)) {
            $fail();
        }
        $management = $value['management'] ?? null;
        if (array_key_exists('management', $value) && !StrategyManagementSave::valid($management)) {
            $fail();
        }
        if (array_key_exists('opponentLocal', $value)) {
            $local = $value['opponentLocal'];
            if (!isset($value['opponent'], $value['enemyResources']) || !is_array($local) || array_diff(array_keys($local), ['logistics', 'civic', 'economy']) !== [] || !is_array($local['logistics'] ?? null)
                || (array_key_exists('economy', $local) && (!is_array($local['economy']) || ($local['economy']['suppliers'] ?? null) !== []))) {
                $fail();
            }
            // Reuse the exact existing bounded structural validator for the second actor.
            // Do not validate a synthetic player command history or duplicate supplier money.
            $projected = $value;
            unset($projected['opponentLocal'], $projected['opponent'], $projected['enemyResources'], $projected['logistics'], $projected['civic'], $projected['economy']);
            $projected['resources'] = $value['enemyResources'];
            $projected['sequence'] = 0;
            $projected['history'] = [];
            foreach ($local as $key => $part) {
                $projected[$key] = $part;
            }
            $this->strategyCheckpoint(json_encode($projected, JSON_THROW_ON_ERROR));
        }
        $tactics = $value['tactics'] ?? null;
        if (array_key_exists('tactics', $value)) {
            if (!is_array($tactics) || array_diff(array_keys($tactics), ['orders']) !== [] || !is_array($tactics['orders'] ?? null) || count($tactics['orders']) > ($large ? 200 : 40)) {
                $fail();
            }
            foreach ($tactics['orders'] as $unit => $order) {
                if (!$id((string) $unit) || !is_array($order) || array_diff(array_keys($order), ['kind', 'anchor', 'target', 'nextPlan', 'status']) !== []
                    || !in_array($order['kind'] ?? '', ['hold', 'defend', 'retreat', 'escort'], true) || !$int($order['nextPlan'] ?? null, 0, $large ? 12120 : 6120)
                    || !in_array($order['status'] ?? '', ['holding', 'moving', 'blocked'], true) || !is_array($order['anchor'] ?? null)
                    || !$int($order['anchor']['x'] ?? null, 0, $coord) || !$int($order['anchor']['y'] ?? null, 0, $coord) || !$int($order['anchor']['level'] ?? null, 0, 1)
                    || (($order['kind'] === 'escort') ? !$id($order['target'] ?? null) : array_key_exists('target', $order))
                    || !array_any($value['troops'], static fn (mixed $troop): bool => is_array($troop) && ($troop['id'] ?? null) === (string) $unit && !isset($troop['embarkedOn']))) {
                    $fail();
                }
            }
        }
        foreach ($value['history'] as $index => $entry) {
            if (!is_array($entry) || (isset($entry['side']) && $entry['side'] !== 'player') || ($entry['seq'] ?? null) !== $index + 1
                || !$int($entry['tick'] ?? null, 0, $value['tick'])
                || ($index > 0 && $entry['tick'] < $value['history'][$index - 1]['tick'])) {
                $fail();
            }
            $kind = $entry['kind'] ?? null;
            if (in_array($kind, ['moba_direction', 'moba_buy', 'moba_pick', 'moba_attack'], true)) {
                $fields = $kind === 'moba_direction' ? ['dx', 'dy'] : ($kind === 'moba_pick' ? ['type', 'position'] : ($kind === 'moba_attack' ? ['target'] : ['type']));
                if (!$moba || !$id($entry['troop'] ?? null) || array_diff(array_keys($entry), ['kind', 'seq', 'tick', 'troop', ...$fields]) !== []
                    || ($kind === 'moba_direction' ? !$int($entry['dx'] ?? null, -1, 1) || !$int($entry['dy'] ?? null, -1, 1) : ($kind === 'moba_attack' ? !array_key_exists('target', $entry) || $entry['target'] !== null && !$id($entry['target']) : !$id($entry['type'] ?? null) || $kind === 'moba_pick' && !$id($entry['position'] ?? null)))) {
                    $fail();
                }
            } elseif ($kind === 'operations') {
                if ($operations === null || !StrategyOperationsSave::command($entry['action'] ?? null) || array_diff(array_keys($entry), ['kind', 'seq', 'action', 'tick']) !== []) {
                    $fail();
                }
            } elseif (in_array($kind, ['management_offer','management_cancel','management_contract','management_campaign'], true)) {
                if ($management === null || !StrategyManagementSave::command($entry)) {
                    $fail();
                }
            } elseif ($kind === 'research') {
                if ($research === null || !$id($entry['type'] ?? null)
                    || array_diff(array_keys($entry), ['kind', 'seq', 'type', 'tick', 'side']) !== [] || (isset($entry['side']) && $entry['side'] !== 'player')) {
                    $fail();
                }
            } elseif (in_array($kind, ['research_cancel', 'research_pause', 'modernize', 'diplomacy', 'ability', 'ability_area', 'hero_talent', 'hero_loot', 'hero_equip', 'hero_drop', 'hero_pickup', 'encounter'], true)) {
                if ($development === null || (isset($entry['side']) && $entry['side'] !== 'player')) {
                    $fail();
                }
                $fields = match ($kind) {
                    'research_cancel', 'research_pause' => ['type'],
                    'modernize' => ['entity', 'type'],
                    'ability' => ['troop', 'type', 'target'],
                    'ability_area' => ['troop', 'type'],
                    'hero_talent', 'hero_loot', 'hero_equip', 'hero_drop', 'hero_pickup' => ['troop', 'type'],
                    'encounter' => ['troop', 'type', 'choice'],
                    default => [],
                };
                if (!array_all($fields, static fn (string $field): bool => $id($entry[$field] ?? null))
                    || ($kind === 'diplomacy' && !in_array($entry['relation'] ?? '', ['hostile', 'neutral', 'allied'], true))
                    || ($kind === 'ability_area' && (!$int($entry['x'] ?? null, 0, $coord) || !$int($entry['y'] ?? null, 0, $coord)))
                    || array_diff(array_keys($entry), ['kind', 'seq', 'tick', 'side', ...$fields, ...($kind === 'diplomacy' ? ['relation'] : []), ...($kind === 'ability_area' ? ['x','y'] : [])]) !== []) {
                    $fail();
                }
            } elseif (in_array($kind, ['stance', 'escort', 'disband'], true)) {
                $ids = $entry['troops'] ?? null;
                $fields = $kind === 'stance' ? ['stance'] : ($kind === 'escort' ? ['target'] : []);
                if ($tactics === null || !is_array($ids) || !array_is_list($ids) || count($ids) < 1 || count($ids) > 12 || !array_all($ids, $id) || count(array_unique($ids)) !== count($ids)
                    || array_diff(array_keys($entry), ['kind', 'seq', 'tick', 'troops', ...$fields]) !== []
                    || $kind === 'stance' && !in_array($entry['stance'] ?? '', ['normal', 'hold', 'defend', 'retreat'], true)
                    || $kind === 'escort' && !$id($entry['target'] ?? null)) {
                    $fail();
                }
            } elseif ($kind === 'workforce') {
                if ($economy === null || !$id($entry['site'] ?? null) || !$int($entry['workers'] ?? null, 0, 100)) {
                    $fail();
                }
            } elseif ($kind === 'itinerary') {
                if ($logistics === null || !$id($entry['plan'] ?? null)) {
                    $fail();
                }
            } elseif ($kind === 'trade') {
                if ($civic === null || !$id($entry['offer'] ?? null) || !$id($entry['site'] ?? null) || array_diff(array_keys($entry), ['kind', 'seq', 'offer', 'site', 'tick']) !== []) {
                    $fail();
                }
            } elseif ($kind === 'route' || $kind === 'cancel_route') {
                if ($logistics === null || ($kind === 'route'
                    ? !$id($entry['source'] ?? null) || !$id($entry['target'] ?? null) || !$id($entry['resource_id'] ?? null) || !$int($entry['amount'] ?? null, 1, 100000) || !$routeOptions($entry)
                    : !$id($entry['route'] ?? null))) {
                    $fail();
                }
            } elseif (in_array($kind, ['gate', 'repair', 'fortify', 'formation', 'embark', 'disembark', 'waypoints', 'terrain_action'], true)) {
                if ($kind === 'terrain_action' && !array_key_exists('terrainRuntime', $value)) {
                    $fail();
                }
                self::strategyTerrainCommand($entry, $id, $int, $fail, ($value['scale'] ?? null) === 'large');
            } elseif ($kind === 'build_batch') {
                $points = $entry['points'] ?? null;
                if (!$id($entry['type'] ?? null) || !is_array($points) || !array_is_list($points) || count($points) < 1 || count($points) > 32
                    || (array_key_exists('rotation', $entry) && !in_array($entry['rotation'], [0,90,180,270], true))
                    || array_diff(array_keys($entry), ['kind','seq','tick','type','points','rotation']) !== []) {
                    $fail();
                }
                $seen = [];
                foreach ($points as $p) {
                    if (!is_array($p) || count($p) !== 2 || !$int($p['x'] ?? null, 0, $coord) || !$int($p['y'] ?? null, 0, $coord)) {
                        $fail();
                    }
                    $key = $p['x'] . ',' . $p['y'];
                    if (isset($seen[$key])) {
                        $fail();
                    }
                    $seen[$key] = true;
                }
            } elseif ($kind === 'building_demolish_batch') {
                $ids = $entry['structures'] ?? null;
                if (!is_array($ids) || !array_is_list($ids) || count($ids) < 1 || count($ids) > 32 || !array_all($ids, $id)
                    || count(array_unique($ids)) !== count($ids) || array_diff(array_keys($entry), ['kind','seq','tick','structures']) !== []) {
                    $fail();
                }
            } elseif (in_array($kind, ['building_rotate', 'building_demolish', 'building_upgrade', 'building_rally'], true)) {
                $fields = match ($kind) {
                    'building_rotate' => ['rotation'],
                    'building_upgrade' => ['to'],
                    'building_rally' => ['point'],
                    default => [],
                };
                if (!$id($entry['structure'] ?? null) || array_diff(array_keys($entry), ['kind', 'seq', 'tick', 'structure', ...$fields]) !== []
                    || ($kind === 'building_rotate' && !in_array($entry['rotation'] ?? null, [0,90,180,270], true))
                    || ($kind === 'building_upgrade' && !$id($entry['to'] ?? null))
                    || ($kind === 'building_rally' && (!array_key_exists('point', $entry) || ($entry['point'] !== null && !self::strategyPoints([$entry['point']], 1, $int, $coord))))) {
                    $fail();
                }
            } elseif ($kind === 'build' || $kind === 'move') {
                if (!$id($entry[$kind === 'build' ? 'type' : 'troop'] ?? null)
                    || !$int($entry['x'] ?? null, 0, $coord) || !$int($entry['y'] ?? null, 0, $coord)
                    || ($kind === 'build' && array_key_exists('rotation', $entry) && !in_array($entry['rotation'], [0,90,180,270], true))
                    || ($kind === 'move' && ((array_key_exists('level', $entry) && !$int($entry['level'], 0, 1))
                        || array_diff(array_keys($entry), ['kind', 'seq', 'tick', 'troop', 'x', 'y', 'level', 'side']) !== []))) {
                    $fail();
                }
            } elseif ($kind === 'faction_pact') {
                if (!isset($value['factions']['bots'][$entry['target'] ?? '']) || !in_array($entry['relation'] ?? null, ['hostile','neutral','allied'], true) || array_diff(array_keys($entry), ['kind','seq','tick','target','relation']) !== []) {
                    $fail();
                }
            } elseif ($kind !== 'train' || !$id($entry['structure'] ?? null) || !$id($entry['type'] ?? null)) {
                $fail();
            }
        }
        $sides = $moba ? ['player','enemy','ai2'] : ['player','enemy'];
        if (array_key_exists('factions', $value)) {
            $f = $value['factions'];
            if (!is_array($f) || array_diff(array_keys($f), ['bots','relations','explored']) !== [] || !is_array($f['bots'] ?? null) || count($f['bots']) < 1 || count($f['bots']) > 7 || !is_array($f['relations'] ?? null)) {
                $fail();
            }
            $sides = ['player',...array_keys($f['bots'])];
            if (array_key_exists('explored', $f)) {
                if (!is_array($f['explored']) || count($f['explored']) !== count($sides)) {
                    $fail();
                }
                $bytes = null;
                foreach ($sides as $party) {
                    $b = $f['explored'][$party] ?? null;
                    if (!is_string($b) || strlen($b) < 2 || strlen($b) > 4096 || strlen($b) % 2 !== 0 || preg_match('/^[0-9a-f]+$/D', $b) !== 1 || ($bytes !== null && strlen($b) !== $bytes)) {
                        $fail();
                    }$bytes = strlen($b);
                }
            }

            foreach ($f['bots'] as $side => $bot) {
                if (!in_array($side, ['enemy','ai2','ai3','ai4','ai5','ai6','ai7'], true) || !is_array($bot) || array_diff(array_keys($bot), ['resources','brain','research','era','local']) !== [] || !is_array($bot['resources'] ?? null) || count($bot['resources']) < 1 || count($bot['resources']) > 6 || !is_array($bot['brain'] ?? null)) {
                    $fail();
                }
                foreach ($bot['resources'] as $k => $n) {
                    if (!$id($k) || !$int($n, 0, 100000)) {
                        $fail();
                    }
                }
                $brain = $bot['brain'];
                if (array_diff(array_keys($brain), ['nextThink','decisions','traded','lastAction']) !== [] || !$int($brain['nextThink'] ?? null, 0, $large ? 12200 : 6200) || !$int($brain['decisions'] ?? null, 0, $large ? 12000 : 6000) || !array_key_exists('lastAction', $brain) || ($brain['lastAction'] !== null && !$id($brain['lastAction'])) || !is_array($brain['traded'] ?? null) || count($brain['traded']) > 12) {
                    $fail();
                }
                foreach ($brain['traded'] as $k => $n) {
                    if (!$id($k) || !$int($n, 0, 100)) {
                        $fail();
                    }
                }
                if (isset($value['development'])) {
                    $r = $bot['research'] ?? null;
                    if (!array_key_exists('era', $bot) || ($bot['era'] !== null && !$id($bot['era'])) || !is_array($r) || array_diff(array_keys($r), ['completed','queue']) !== [] || !is_array($r['completed'] ?? null) || !array_is_list($r['completed']) || !is_array($r['queue'] ?? null) || !array_is_list($r['queue']) || count($r['queue']) > 4 || count($r['completed']) + count($r['queue']) > 12 || !array_all($r['completed'], $id)) {
                        $fail();
                    }
                    $keys = $r['completed'];
                    foreach ($r['queue'] as $job) {
                        if (!is_array($job) || array_diff(array_keys($job), ['id','remaining','paused']) !== [] || !$id($job['id'] ?? null) || !$int($job['remaining'] ?? null, 1, 1200) || (isset($job['paused']) && !is_bool($job['paused']))) {
                            $fail();
                        }$keys[] = $job['id'];
                    }
                    if (count($keys) !== count(array_unique($keys))) {
                        $fail();
                    }
                } elseif (array_key_exists('research', $bot) || array_key_exists('era', $bot)) {
                    $fail();
                }
                if (array_key_exists('local', $bot)) {
                    $l = $bot['local'];
                    if (!is_array($l) || array_diff(array_keys($l), ['logistics','civic','economy']) !== [] || !is_array($l['logistics'] ?? null) || (isset($l['economy']) && (!is_array($l['economy']) || ($l['economy']['suppliers'] ?? null) !== []))) {
                        $fail();
                    }
                    foreach (array_keys($l['logistics']['sites'] ?? []) as $site) {
                        if (!array_any($value['structures'], static fn (array $b): bool => $b['id'] === $site && $b['side'] === $side)) {
                            $fail();
                        }
                    }
                    $projected = $value;
                    unset($projected['factions'],$projected['logistics'],$projected['civic'],$projected['economy'],$projected['terrainRuntime']);
                    $projected['resources'] = $bot['resources'];
                    $projected['sequence'] = 0;
                    $projected['history'] = [];
                    $projected['view'] = null;
                    foreach (['structures','troops','bolts'] as $kind) {
                        foreach ($projected[$kind] as &$entity) {
                            $entity['side'] = $entity['side'] === $side ? 'player' : 'enemy';
                        }
                    }unset($entity);
                    foreach ($l as $k => $part) {
                        $projected[$k] = $part;
                    }
                    $this->strategyCheckpoint(json_encode($projected, JSON_THROW_ON_ERROR));
                }


            }
            $n = count($sides);
            if (count($f['relations']) !== ($n * ($n - 1)) / 2) {
                $fail();
            }
            foreach ($sides as $i => $a) {
                foreach (array_slice($sides, $i + 1) as $b) {
                    $pair = [$a,$b];
                    sort($pair);
                    if (!in_array($f['relations'][implode(':', $pair)] ?? null, ['hostile','neutral','allied'], true)) {
                        $fail();
                    }
                }
            }
            if (isset($value['opponent']) || isset($value['enemyResources'])) {
                $fail();
            }
        }
        $entityIds = [];
        foreach ([...$value['structures'], ...$value['troops']] as $entity) {
            if (!is_array($entity) || !$id($entity['id'] ?? null) || !$id($entity['type'] ?? null)
                || !in_array($entity['side'] ?? '', $sides, true)
                || !$int($entity['x'] ?? null, 0, $coord) || !$int($entity['y'] ?? null, 0, $coord)
                || !$int($entity['hp'] ?? null, 1, 10000) || isset($entityIds[$entity['id']])) {
                $fail();
            }
            $entityIds[$entity['id']] = true;
        }
        $troops = [];
        foreach ($value['structures'] as $b) {
            if (array_key_exists('rotation', $b) && !in_array($b['rotation'], [0,90,180,270], true)
                || array_key_exists('rally', $b) && !self::strategyPoints([$b['rally']], 1, $int, $coord)) {
                $fail();
            }
            if (array_key_exists('invested', $b)) {
                if (!is_array($b['invested']) || !array_is_list($b['invested']) || count($b['invested']) > 6) {
                    $fail();
                }
                $seen = [];
                foreach ($b['invested'] as $m) {
                    if (!is_array($m) || array_diff(array_keys($m), ['resource_id','amount']) !== [] || !$id($m['resource_id'] ?? null)
                        || !$int($m['amount'] ?? null, 1, 1200000) || isset($seen[$m['resource_id']])) {
                        $fail();
                    }
                    $seen[$m['resource_id']] = true;
                }
            }
            if ((array_key_exists('open', $b) && !is_bool($b['open'])) || (array_key_exists('fortReady', $b) && !$int($b['fortReady'], 0, $large ? 13200 : 7200))) {
                $fail();
            }
        }
        foreach ($value['troops'] as $u) {
            if (array_key_exists('navWait', $u) && (!$large || !$int($u['navWait'], 0, $value['tick']))) {
                $fail();
            }
            if (array_key_exists('navAside', $u)) {
                $aside = $u['navAside'];
                if (!$large || !is_array($aside) || array_diff(array_keys($aside), ['x','y','level','until']) !== []
                    || !$int($aside['x'] ?? null, 0, $coord) || !$int($aside['y'] ?? null, 0, $coord)
                    || !$int($aside['level'] ?? null, 0, 1) || !$int($aside['until'] ?? null, 1, 12220)) {
                    $fail();
                }
            }
            foreach (['level', 'targetLevel'] as $field) {
                if (array_key_exists($field, $u) && !$int($u[$field], 0, 1)) {
                    $fail();
                }
            }
            if ((array_key_exists('ammo', $u) && !$int($u['ammo'], 0, 100)) || (array_key_exists('reloadReady', $u) && !$int($u['reloadReady'], 0, $large ? 13200 : 7200))) {
                $fail();
            }
            if (array_key_exists('waypointOrder', $u)) {
                $order = $u['waypointOrder'];
                if (!is_array($order) || array_diff(array_keys($order), ['points', 'loop', 'next']) !== []
                    || !self::strategyPoints($order['points'] ?? null, 8, $int, $coord) || !is_bool($order['loop'] ?? null)
                    || !$int($order['next'] ?? null, 0, count($order['points']) - 1)) {
                    $fail();
                }
            }
            if (array_key_exists('embarkedOn', $u) && (!$id($u['embarkedOn']) || $u['embarkedOn'] === $u['id'] || array_key_exists('waypointOrder', $u))) {
                $fail();
            }
            if (isset($troops[$u['id']])) {
                $fail();
            }
            $troops[$u['id']] = $u;
        }
        foreach ($troops as $u) {
            if (!isset($u['embarkedOn'])) {
                continue;
            }
            $carrier = $troops[$u['embarkedOn']] ?? null;
            if ($carrier === null || isset($carrier['embarkedOn']) || $carrier['side'] !== $u['side'] || $carrier['x'] !== $u['x'] || $carrier['y'] !== $u['y']) {
                $fail();
            }
        }
        foreach ($value['bolts'] as $bolt) {
            if (!is_array($bolt) || array_diff(array_keys($bolt), ['id', 'side', 'source', 'fromX', 'fromY', 'toX', 'toY', 'target', 'damage', 'launched', 'arrives', 'visualType', 'visualActor', 'splashRadius', 'splashDamage', 'friendlyFire']) !== []
                || !$int($bolt['id'] ?? null, 1, $idCap) || !in_array($bolt['side'] ?? '', $sides, true) || !$id($bolt['target'] ?? null)
                || (array_key_exists('source', $bolt) && !$id($bolt['source'])) || !$int($bolt['damage'] ?? null, 1, 1000)
                || !array_all(['fromX', 'fromY', 'toX', 'toY'], static fn (string $axis): bool => $int($bolt[$axis] ?? null, 0, $coord))
                || !$int($bolt['launched'] ?? null, 0, $value['tick']) || !$int($bolt['arrives'] ?? null, $value['tick'] + 1, $large ? 12100 : 6100)) {
                $fail();
            }
            if (array_key_exists('visualType', $bolt) || array_key_exists('visualActor', $bolt)) {
                if (!is_string($bolt['visualType'] ?? null) || preg_match('/^(unit|tower):[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/D', $bolt['visualType']) !== 1 || !$id($bolt['visualActor'] ?? null)) {
                    $fail();
                }
            }
            if (array_key_exists('splashRadius', $bolt)) {
                if (!$int($bolt['splashRadius'], 1, 3) || !$int($bolt['splashDamage'] ?? null, 1, 1000) || !is_bool($bolt['friendlyFire'] ?? null)) {
                    $fail();
                }
            } elseif (array_key_exists('splashDamage', $bolt) || array_key_exists('friendlyFire', $bolt)) {
                $fail();
            }
        }
    }

    private static function strategyPoints(mixed $points, int $max, callable $int, int $coord = 19): bool
    {
        return is_array($points) && array_is_list($points) && count($points) >= 1 && count($points) <= $max
            && array_all($points, static fn (mixed $p): bool => is_array($p) && array_diff(array_keys($p), ['x', 'y', 'level']) === []
                && $int($p['x'] ?? null, 0, $coord) && $int($p['y'] ?? null, 0, $coord) && (!array_key_exists('level', $p) || $int($p['level'], 0, 1)));
    }

    private static function strategyTerrainCommand(array $entry, callable $id, callable $int, callable $fail, bool $large = false): void
    {
        $kind = $entry['kind'];
        $coord = $large ? 127 : 19;
        $allowed = match ($kind) {
            'gate' => ['structure', 'open'],
            'repair' => ['structure'],
            'fortify' => ['segments'],
            'formation' => ['troops', 'x', 'y', 'level', 'pattern', 'heading', 'target'],
            'embark', 'disembark' => ['carrier', 'passengers'],
            'waypoints' => ['troop', 'points', 'loop'],
            'terrain_action' => ['troop', 'operation', 'x', 'y'],
        };
        if (array_diff(array_keys($entry), ['kind', 'seq', 'tick', ...$allowed]) !== []) {
            $fail();
        }
        $ids = static fn (mixed $list): bool => is_array($list) && array_is_list($list) && count($list) >= 1 && count($list) <= 12
            && array_all($list, $id) && count(array_unique($list)) === count($list);
        $cell = static fn (array $p): bool => $int($p['x'] ?? null, 0, $coord) && $int($p['y'] ?? null, 0, $coord)
            && (!array_key_exists('level', $p) || $int($p['level'], 0, 1));
        if ($kind === 'gate' || $kind === 'repair') {
            if (!$id($entry['structure'] ?? null) || ($kind === 'gate' && !is_bool($entry['open'] ?? null))) {
                $fail();
            }
        } elseif ($kind === 'embark' || $kind === 'disembark') {
            if (!$id($entry['carrier'] ?? null) || !$ids($entry['passengers'] ?? null) || in_array($entry['carrier'], $entry['passengers'], true)) {
                $fail();
            }
        } elseif ($kind === 'waypoints') {
            if (!$id($entry['troop'] ?? null) || !is_bool($entry['loop'] ?? null) || !self::strategyPoints($entry['points'] ?? null, 8, $int, $coord)) {
                $fail();
            }
        } elseif ($kind === 'formation') {
            if (!$ids($entry['troops'] ?? null) || !$cell($entry) || (array_key_exists('target', $entry) && !$id($entry['target']))
                || (array_key_exists('pattern', $entry) && !in_array($entry['pattern'], ['spread', 'line', 'column', 'wedge', 'square'], true))
                || (array_key_exists('heading', $entry) && !in_array($entry['heading'], ['north', 'east', 'south', 'west'], true))) {
                $fail();
            }
        } elseif ($kind === 'terrain_action') {
            if (!$id($entry['troop'] ?? null) || !$id($entry['operation'] ?? null) || !$cell($entry)) {
                $fail();
            }
        } else {
            $segments = $entry['segments'] ?? null;
            if (!is_array($segments) || !array_is_list($segments) || count($segments) < 1 || count($segments) > 20) {
                $fail();
            }
            $seen = [];
            foreach ($segments as $i => $p) {
                if (!is_array($p) || array_diff(array_keys($p), ['type', 'x', 'y']) !== [] || !$id($p['type'] ?? null) || !$cell($p)) {
                    $fail();
                }
                $key = $p['x'] . ':' . $p['y'];
                if (isset($seen[$key]) || ($i > 0 && abs($p['x'] - $segments[$i - 1]['x']) + abs($p['y'] - $segments[$i - 1]['y']) !== 1)) {
                    $fail();
                }
                $seen[$key] = true;
            }
        }
    }

    private static function strategyTerrainRuntime(mixed $runtime, int $tick, callable $int, callable $fail, bool $large = false): void
    {
        if (!is_array($runtime) || array_diff(array_keys($runtime), ['permanent', 'temporary']) !== []) {
            $fail();
        }
        foreach (['permanent', 'temporary'] as $kind) {
            $patches = $runtime[$kind] ?? null;
            if (!is_array($patches) || !array_is_list($patches) || count($patches) > 400) {
                $fail();
            }
            $seen = [];
            foreach ($patches as $p) {
                if (!is_array($p) || array_diff(array_keys($p), ['x', 'y', 'change', 'until']) !== []
                    || !$int($p['x'] ?? null, 0, $large ? 127 : 19) || !$int($p['y'] ?? null, 0, $large ? 127 : 19)
                    || ($kind === 'temporary' ? !$int($p['until'] ?? null, $tick + 1, $tick + 1200) : array_key_exists('until', $p))) {
                    $fail();
                }
                $key = $p['x'] . ':' . $p['y'];
                if (isset($seen[$key])) {
                    $fail();
                }
                $seen[$key] = true;
                $change = $p['change'] ?? null;
                if (!is_array($change) || $change === [] || array_diff(array_keys($change), ['surface', 'height', 'buildable', 'tunnel', 'owner', 'sprite_asset_id', 'cover', 'blocks_sight']) !== []) {
                    $fail();
                }
                foreach ($change as $field => $v) {
                    $valid = match ($field) {
                        'surface' => in_array($v, ['land', 'water', 'rock'], true),
                        'height' => $int($v, 0, 9),
                        'cover' => $int($v, 0, 999),
                        'buildable', 'tunnel', 'blocks_sight' => is_bool($v),
                        'owner' => in_array($v, [...$sides, 'neutral'], true),
                        'sprite_asset_id' => is_string($v) && preg_match('/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(png|webp|jpe?g|avif)$/iD', $v) === 1,
                    };
                    if (!$valid) {
                        $fail();
                    }
                }
            }
        }
    }

    private static function strategyDevelopmentCheckpoint(mixed $d, callable $id, callable $int, callable $fail, bool $large = false): void
    {
        $smallList = static fn (mixed $v, int $max, callable $valid): bool => is_array($v) && array_is_list($v) && count($v) <= $max && array_all($v, $valid);
        if (!is_array($d) || array_diff(array_keys($d), ['eras', 'enemyResearch', 'relation', 'fog', 'heroes', 'claimed', 'cooldowns', 'effects', 'casts', 'dropped', 'encountered']) !== []
            || !is_array($d['eras'] ?? null) || count($d['eras']) !== 2
            || !array_key_exists('player', $d['eras']) || !array_key_exists('enemy', $d['eras'])
            || !array_all($d['eras'], static fn (mixed $x): bool => $x === null || $id($x))
            || !in_array($d['relation'] ?? '', ['hostile', 'neutral', 'allied'], true)
            || !is_array($d['enemyResearch'] ?? null) || array_diff(array_keys($d['enemyResearch']), ['completed', 'queue']) !== []
            || !$smallList($d['enemyResearch']['completed'] ?? null, 12, $id)
            || !$smallList($d['enemyResearch']['queue'] ?? null, 4, static fn (mixed $x): bool => is_array($x) && array_diff(array_keys($x), ['id', 'remaining', 'paused']) === []
                && $id($x['id'] ?? null) && $int($x['remaining'] ?? null, 1, 1200) && (!array_key_exists('paused', $x) || is_bool($x['paused'])))
            || !is_array($d['heroes'] ?? null) || count($d['heroes']) > ($large ? 200 : 40)
            || !$smallList($d['claimed'] ?? null, 24, $id) || count(array_unique($d['claimed'])) !== count($d['claimed'])
            || !is_array($d['cooldowns'] ?? null) || count($d['cooldowns']) > ($large ? 200 : 40)
            || !$smallList($d['effects'] ?? null, $large ? 400 : 80, static fn (mixed $e): bool => is_array($e)
                && array_diff(array_keys($e), ['target', 'type', 'amount', 'until', 'source']) === []
                && $id($e['target'] ?? null) && $id($e['source'] ?? null) && in_array($e['type'] ?? '', ['shield', 'slow', 'stun'], true)
                && $int($e['amount'] ?? null, 1, ($e['type'] ?? '') === 'stun' ? 1 : 1000) && $int($e['until'] ?? null, 1, $large ? 13200 : 7200))) {
            $fail();
        }
        if (array_key_exists('casts', $d) && (!$smallList($d['casts'], 40, static fn (mixed $e): bool => is_array($e)
            && array_diff(array_keys($e), ['caster', 'ability', 'target', 'due', 'x', 'y', 'hp']) === []
            && $id($e['caster'] ?? null) && $id($e['ability'] ?? null) && $id($e['target'] ?? null)
            && $int($e['due'] ?? null, 1, 7200) && $int($e['x'] ?? null, 0, 127) && $int($e['y'] ?? null, 0, 127)
            && $int($e['hp'] ?? null, 1, 10000)) || count(array_unique(array_column($d['casts'], 'caster'))) !== count($d['casts']))) {
            $fail();
        }
        $keys = [...$d['enemyResearch']['completed'], ...array_column($d['enemyResearch']['queue'], 'id')];
        if (count($keys) > 12 || count(array_unique($keys)) !== count($keys)) {
            $fail();
        }
        foreach ($d['heroes'] as $key => $h) {
            if (!$id((string) $key) || !is_array($h) || array_diff(array_keys($h), ['xp', 'talents', 'loot', 'inventory', 'equipped']) !== []
                || !$int($h['xp'] ?? null, 0, 1000000) || !$smallList($h['talents'] ?? null, 16, $id)
                || !$smallList($h['loot'] ?? null, 24, $id) || count(array_unique($h['talents'])) !== count($h['talents']) || count(array_unique($h['loot'])) !== count($h['loot'])
                || (array_key_exists('inventory', $h) && (!$smallList($h['inventory'], 24, $id) || count(array_unique($h['inventory'])) !== count($h['inventory'])))
                || (isset($h['equipped']) && (!$id($h['equipped']) || !in_array($h['equipped'], $h['inventory'] ?? [], true)))) {
                $fail();
            }
        }
        foreach ($d['cooldowns'] as $key => $row) {
            if (!$id((string) $key) || !is_array($row) || count($row) > 24) {
                $fail();
            }
            foreach ($row as $ability => $until) {
                if (!$id((string) $ability) || !$int($until, 0, $large ? 13200 : 7200)) {
                    $fail();
                }
            }
        }
        if ((isset($d['encountered']) && (!$smallList($d['encountered'], 24, $id) || count(array_unique($d['encountered'])) !== count($d['encountered'])))
            || (isset($d['dropped']) && (!$smallList($d['dropped'], 40, static fn (mixed $e): bool => is_array($e) && $id($e['id'] ?? null) && $id($e['item'] ?? null) && $int($e['x'] ?? null, 0, $large ? 127 : 19) && $int($e['y'] ?? null, 0, $large ? 127 : 19)) || count(array_unique(array_column($d['dropped'], 'id'))) !== count($d['dropped'])))) {
            $fail();
        }
        if (array_key_exists('fog', $d)) {
            if (!is_array($d['fog']) || count($d['fog']) !== 2 || !isset($d['fog']['player'], $d['fog']['enemy'])) {
                $fail();
            }
            foreach ($d['fog'] as $f) {
                if (!is_array($f) || array_diff(array_keys($f), ['seen', 'memory', 'seenBits']) !== []
                    || ($large ? (($f['seen'] ?? null) !== [] || !is_string($f['seenBits'] ?? null) || preg_match('/^[0-9a-f]{4,4096}$/D', $f['seenBits']) !== 1) : (array_key_exists('seenBits', $f) || !$smallList($f['seen'] ?? null, 400, static fn (mixed $n): bool => $int($n, 0, 399)) || count(array_unique($f['seen'])) !== count($f['seen'])))
                    || !$smallList($f['memory'] ?? null, 40, static fn (mixed $e): bool => is_array($e)
                        && array_diff(array_keys($e), ['id', 'type', 'x', 'y', 'tick']) === [] && $id($e['id'] ?? null) && $id($e['type'] ?? null)
                        && $int($e['x'] ?? null, 0, $large ? 127 : 19) && $int($e['y'] ?? null, 0, $large ? 127 : 19) && $int($e['tick'] ?? null, 0, $large ? 12000 : 6000))) {
                    $fail();
                }
            }
        }
    }

    private function strategyCampaigns(mixed $all): void
    {
        $fail = static function (): never {
            throw new ApiException(422, 'Ungültige Strategie-Kampagne');
        };
        $id = static fn (mixed $v): bool => is_string($v) && preg_match('/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/D', $v) === 1 && !in_array($v, ['constructor','prototype'], true);
        $ids = static fn (mixed $v, int $max): bool => is_array($v) && array_is_list($v) && count($v) <= $max && array_all($v, $id) && count(array_unique($v)) === count($v);
        if (!is_array($all) || count($all) > 12) {
            $fail();
        }
        foreach ($all as $slot => $campaign) {
            if (!$id((string)$slot) || !is_array($campaign) || array_diff(array_keys($campaign), ['heroes','cleared']) !== [] || !$ids($campaign['cleared'] ?? null, 128) || !is_array($campaign['heroes'] ?? null) || count($campaign['heroes']) > 24) {
                $fail();
            }
            foreach ($campaign['heroes'] as $key => $hero) {
                if (!$id((string)$key) || !is_array($hero) || array_diff(array_keys($hero), ['xp','talents','inventory','equipped']) !== [] || !is_int($hero['xp'] ?? null) || $hero['xp'] < 0 || $hero['xp'] > 1000000 || !$ids($hero['talents'] ?? null, 32) || !$ids($hero['inventory'] ?? null, 24) || !array_key_exists('equipped', $hero) || (isset($hero['equipped']) && (!$id($hero['equipped']) || !in_array($hero['equipped'], $hero['inventory'], true)))) {
                    $fail();
                }
            }
        }
    }

    private function singleGame(mixed $value, ?string $release): void
    {
        $fail = static function (): never {
            throw new ApiException(422, 'Ungültiger Einzelspielstand');
        };
        $validId = static fn (mixed $v): bool => is_string($v) && preg_match('/^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$/D', $v) === 1
            && !in_array($v, ['__proto__', 'constructor', 'prototype'], true);
        if (!is_array($value) || array_diff(array_keys($value), ['serial', 'wins', 'losses', 'draws', 'equipped', 'match', 'bestTimeMs', 'bestAssistTimeMs', 'hillGarage', 'bestDistanceByTrack']) !== []) {
            $fail();
        }
        foreach (['serial', 'wins', 'losses', 'draws'] as $key) {
            if (!is_int($value[$key] ?? null) || $value[$key] < 0 || $value[$key] > 9007199254740991) {
                $fail();
            }
        }
        if ($value['wins'] + $value['losses'] + $value['draws'] > $value['serial'] || (isset($value['equipped']) && !$validId($value['equipped']))) {
            $fail();
        }
        foreach (['bestTimeMs', 'bestAssistTimeMs'] as $key) {
            if (array_key_exists($key, $value) && (!is_int($value[$key]) || $value[$key] < 1 || $value[$key] > 900000)) {
                $fail();
            }
        }
        if (array_key_exists('hillGarage', $value)) {
            $this->hillGarage($value['hillGarage']);
        }
        if (array_key_exists('bestDistanceByTrack', $value)) {
            $records = $value['bestDistanceByTrack'];
            if (!isset($value['hillGarage']) || !is_array($records) || count($records) > 12) {
                $fail();
            }
            foreach ($records as $id => $distance) {
                if (!$validId((string) $id) || !is_int($distance) || $distance < 0 || $distance > 5000) {
                    $fail();
                }
            }
        }
        if (!isset($value['match'])) {
            return;
        }
        $m = $value['match'];
        if (!is_array($m) || array_diff(array_keys($m), ['releaseId', 'phase', 'replay', 'result', 'gains', 'kind', 'track', 'distance']) !== []
            || $value['serial'] < 1 || $release === null || ($m['releaseId'] ?? null) !== $release
            || !in_array($m['phase'] ?? '', ['active', 'finished', 'abandoned'], true)
            || !is_string($m['replay'] ?? null) || strlen($m['replay']) > (match ($m['kind'] ?? '') {
                'hill_climb' => 100000, 'micro_rally' => 100000, 'strategy_simulation' => 220000, default => 28000
            })) {
            $fail();
        }
        if ($m['phase'] === 'finished') {
            if (!in_array($m['result'] ?? null, ['win', 'loss', 'draw'], true)
                || !self::isListOf($m['gains'] ?? null, 128, static fn (mixed $v): bool => is_string($v) && mb_strlen($v) <= 512)) {
                $fail();
            }
        } elseif (isset($m['result']) || isset($m['gains'])) {
            $fail();
        }
        $replay = json_decode($m['replay'], true);
        if (($m['kind'] ?? '') === 'strategy_simulation') {
            $this->strategyCheckpoint($m['replay']);
            if (array_key_exists('track', $m) || array_key_exists('distance', $m)
                || ($m['phase'] !== 'abandoned' && (($m['phase'] === 'finished') !== (($replay['phase'] ?? '') !== 'active')))) {
                $fail();
            }
            return;
        }
        if (($m['kind'] ?? '') === 'hill_climb') {
            $this->hillCheckpoint($m['replay'], false);
            if (!isset($value['hillGarage']) || !$validId($m['track'] ?? null) || !self::validDirectHillReplay($replay)
                || ($m['phase'] === 'finished'
                    ? (!is_int($m['distance'] ?? null) || $m['distance'] < 0 || $m['distance'] > 5000)
                    : array_key_exists('distance', $m))) {
                $fail();
            }
            return;
        }
        if (array_key_exists('track', $m) || array_key_exists('distance', $m)) {
            $fail();
        }
        if (isset($m['kind'])) {
            if ($m['kind'] !== 'micro_rally' || strlen($m['replay']) > (isset($replay['rigid']) ? 100000 : 5000) || !self::validRallySnapshot($replay)
                || (($m['phase'] === 'finished') !== ($replay['result'] !== 'running'))) {
                $fail();
            }
            return;
        }
        if (!is_array($replay) || array_diff(array_keys($replay), ['deck', 'actions']) !== [] || !self::isListOf($replay['deck'] ?? null, 24, $validId)
            || count($replay['deck']) < 3 || !self::isListOf($replay['actions'] ?? null, 256, static function (mixed $move) use ($validId): bool {
                if (!is_array($move)) {
                    return false;
                }
                $kind = $move['kind'] ?? null;
                if (in_array($kind, ['end', 'pass', 'draw'], true)) {
                    return count($move) === 1;
                }
                if ($kind === 'charge') {
                    return count($move) === 2 && is_int($move['index'] ?? null) && $move['index'] >= 0 && $move['index'] <= 11;
                }
                if (in_array($kind, ['quest', 'promote', 'retreat', 'undo'], true)) {
                    return count($move) === 2 && $validId($move['uid'] ?? null);
                }
                if ($kind === 'play') {
                    return array_diff(array_keys($move), ['kind', 'index', 'row', 'target']) === [] && is_int($move['index'] ?? null)
                        && $move['index'] >= 0 && $move['index'] <= 11 && $validId($move['row'] ?? null)
                        && (!array_key_exists('target', $move) || $validId($move['target']));
                }
                return $kind === 'attack' && array_diff(array_keys($move), ['kind', 'uid', 'target']) === []
                    && $validId($move['uid'] ?? null) && (!array_key_exists('target', $move) || $validId($move['target']));
            })) {
            $fail();
        }
    }

    /** Canonical input log only. The client journal reducer replays it from the stored garage. */
    private static function validDirectHillReplay(mixed $value): bool
    {
        if (!is_array($value) || !array_is_list($value) || count($value) > 4000) {
            return false;
        }
        $ticks = 0;
        $started = false;
        foreach ($value as $action) {
            if (!is_array($action)) {
                return false;
            }
            $type = $action['type'] ?? null;
            if ($type === 'start') {
                if (count($action) !== 1 || $started) {
                    return false;
                }
                $started = true;
            } elseif ($type === 'upgrade') {
                if (count($action) !== 2 || !in_array($action['part'] ?? '', ['engine', 'tires', 'nitro'], true)) {
                    return false;
                }
            } elseif ($type === 'drive') {
                if (!$started || count($action) !== 5 || !is_int($action['ticks'] ?? null) || $action['ticks'] < 1 || $action['ticks'] > 600
                    || !is_bool($action['gas'] ?? null) || !is_bool($action['brake'] ?? null) || !is_bool($action['nitro'] ?? null)
                    || ($ticks += $action['ticks']) > 10800) {
                    return false;
                }
            } else {
                // A direct endless run never retries; its next run gets a new serial.
                return false;
            }
        }

        return true;
    }

    /** Form des Renn-Speicherpunkts; die Simulation bleibt im deterministischen Browser-Reducer. */
    private static function validRallySnapshot(mixed $value): bool
    {
        $num = static fn (mixed $v, float $min, float $max): bool => (is_int($v) || is_float($v)) && is_finite($v) && $v >= $min && $v <= $max;
        $int = static fn (mixed $v, int $min, int $max): bool => is_int($v) && $v >= $min && $v <= $max;
        if (!is_array($value) || array_diff(array_keys($value), ['ticks', 'vehicle', 'cars', 'result', 'assistLane', 'arcade', 'knocked', 'rigid']) !== []
            || (array_key_exists('assistLane', $value) && !$int($value['assistLane'], 0, 2)) || !$int($value['ticks'] ?? null, 0, 54000)
            || !$int($value['vehicle'] ?? null, 0, 3) || !in_array($value['result'] ?? null, ['running', 'finished', 'timeout'], true)
            || !is_array($value['cars'] ?? null) || !array_is_list($value['cars']) || count($value['cars']) < 1 || count($value['cars']) > 4) {
            return false;
        }
        $rigid = array_key_exists('rigid', $value);
        if ($rigid) {
            $r = $value['rigid'];
            if (isset($value['knocked']) || $value['ticks'] > 32400 || !is_array($r) || count($r) !== 4
                || ($r['version'] ?? null) !== 1 || ($r['profile'] ?? null) !== 'rc-rigid-v1'
                || !is_string($r['hash'] ?? null) || !preg_match('/^[a-f0-9]{64}$/D', $r['hash'])
                || !is_string($r['inputs'] ?? null) || strlen($r['inputs']) !== 4 * (int) ceil($value['ticks'] * 2 / 3)) {
                return false;
            }
            $raw = base64_decode($r['inputs'], true);
            if ($raw === false || strlen($raw) !== $value['ticks'] * 2 || base64_encode($raw) !== $r['inputs']) {
                return false;
            }
            $assist = array_key_exists('assistLane', $value);
            for ($i = 0; $i < strlen($raw); $i += 2) {
                $code = ord($raw[$i]) | (ord($raw[$i + 1]) << 8);
                $lane = ($code >> 12) & 3;
                if ($code >= 16384 || ($code & 31) === 31 || ($assist ? $lane === 0 || ($code & 4095) !== 15 : $lane !== 0)) {
                    return false;
                }
            }
        }
        $vmax = $rigid ? 35 : 18;
        foreach ($value['cars'] as $car) {
            if (!is_array($car) || count($car) !== 14 || !$num($car['x'] ?? null, 0, 240) || !$num($car['y'] ?? null, 0, 240)
                || !$num($car['angle'] ?? null, -M_PI, 2 * M_PI) || !$num($car['vx'] ?? null, -$vmax, $vmax)
                || !$num($car['vy'] ?? null, -$vmax, $vmax) || !$num($car['z'] ?? null, 0, 7) || !$num($car['vz'] ?? null, -15, 10)
                || !$int($car['crossed'] ?? null, 0, 217) || !$int($car['lapStart'] ?? null, 0, $value['ticks'])
                || !$int($car['bestLap'] ?? null, 0, $value['ticks']) || !$int($car['finish'] ?? null, 0, $value['ticks'])
                || !$int($car['collisions'] ?? null, 0, $value['ticks']) || !$int($car['hit'] ?? null, 0, 30) || !$int($car['ramp'] ?? null, -1, 15)) {
                return false;
            }
        }
        if (array_key_exists('arcade', $value)) {
            $arcade = $value['arcade'];
            if (!is_array($arcade) || count($arcade) !== 2 || !is_array($arcade['readyAt'] ?? null) || !array_is_list($arcade['readyAt'])
                || count($arcade['readyAt']) > 16 || !is_array($arcade['effects'] ?? null) || !array_is_list($arcade['effects'])
                || count($arcade['effects']) !== count($value['cars'])) {
                return false;
            }
            foreach ($arcade['readyAt'] as $ready) {
                if (!$int($ready, 0, 55800)) {
                    return false;
                }
            }
            foreach ($arcade['effects'] as $effect) {
                if (!is_array($effect) || count($effect) !== 3) {
                    return false;
                }
                foreach (['boostUntil', 'shieldUntil', 'slowUntil'] as $key) {
                    if (!$int($effect[$key] ?? null, 0, 54300)) {
                        return false;
                    }
                }
            }
        }
        if (array_key_exists('knocked', $value)) {
            if (!is_array($value['knocked']) || !array_is_list($value['knocked']) || count($value['knocked']) > 30) {
                return false;
            }
            $seen = [];
            foreach ($value['knocked'] as $hit) {
                if (!is_array($hit) || count($hit) !== 4 || !$int($hit['index'] ?? null, 0, 29) || isset($seen[$hit['index']])
                    || !$int($hit['tick'] ?? null, 1, $value['ticks']) || !$num($hit['x'] ?? null, 0, 240) || !$num($hit['y'] ?? null, 0, 240)) {
                    return false;
                }
                $seen[$hit['index']] = true;
            }
        }
        return ($value['result'] === 'finished') === ($value['cars'][0]['finish'] > 0);
    }

    /** Team, Stufen und Ausrüstung müssen vom Spielstand-Decoder lesbar bleiben. */
    private function heroRosters(mixed $value): void
    {
        if (!is_array($value) || count($value) > 24 || strlen(json_encode($value, JSON_THROW_ON_ERROR)) > 98304) {
            throw new ApiException(422, 'Ungültige Heldensammlung');
        }
        foreach ($value as $id => $row) {
            if (!is_string($id) || !preg_match('/^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/D', $id) || in_array($id, ['__proto__','constructor','prototype'], true)
                || !is_array($row) || !is_int($row['revision'] ?? null) || $row['revision'] < 1 || $row['revision'] > 1_000_000_000 || !is_array($row['levels'] ?? null)
                || count($row['levels']) > 64 || !is_array($row['team'] ?? null) || !array_is_list($row['team'])
                || count($row['team']) < 1 || count($row['team']) > 6 || count(array_filter($row['team'], 'is_string')) !== count($row['team']) || count(array_unique($row['team'])) !== count($row['team'])) {
                throw new ApiException(422, 'Ungültiges Heldenteam');
            }
            foreach ($row['levels'] as $hero => $level) {
                if (!is_string($hero) || !preg_match('/^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/D', $hero) || in_array($hero, ['__proto__','constructor','prototype'], true)
                    || !is_int($level) || $level < 1 || $level > 60) {
                    throw new ApiException(422, 'Ungültige Heldenstufe');
                }
            }
            $ranks = $row['ranks'] ?? [];
            $equipment = $row['equipment'] ?? [];
            if (!is_array($ranks) || count($ranks) > 64 || !is_array($equipment) || count($equipment) > 64) {
                throw new ApiException(422, 'Ungültige Heldenausstattung');
            }
            foreach ($ranks as $hero => $rank) {
                if (!isset($row['levels'][$hero]) || !is_int($rank) || $rank < 1 || $rank > 5) {
                    throw new ApiException(422, 'Ungültiger Heldenrang');
                }
            }
            foreach ($equipment as $hero => $slots) {
                if (!isset($row['levels'][$hero]) || !is_array($slots) || count($slots) > 6) {
                    throw new ApiException(422, 'Ungültige Heldenausrüstung');
                }
                foreach ($slots as $slot => $item) {
                    if (!is_string($slot) || !is_string($item) || !preg_match('/^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/D', $slot)
                        || !preg_match('/^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$/D', $item) || in_array($slot, ['__proto__','constructor','prototype'], true)
                        || in_array($item, ['__proto__','constructor','prototype'], true)) {
                        throw new ApiException(422, 'Ungültiger Ausrüstungsplatz');
                    }
                }
            }
            foreach ($row['team'] as $hero) {
                if (!is_string($hero) || !isset($row['levels'][$hero])) {
                    throw new ApiException(422, 'Unbekannter Held');
                }
            }
        }
    }

    /** Werkstatt-Entwürfe sind keine Waren. Nur Form, Anzahl und Größe werden gespeichert. */
    private function assemblyProjects(mixed $value): void
    {
        if (!is_array($value) || ($value && array_is_list($value)) || count($value) > 24
            || strlen(json_encode($value, JSON_THROW_ON_ERROR)) > 98304) {
            throw new ApiException(422, 'Werkstatt-Katalog ungültig oder zu groß');
        }
        foreach ($value as $slot => $project) {
            $result = $project['result'] ?? null;
            if (!is_string($slot) || !preg_match('/^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/D', $slot)
                || in_array($slot, ['__proto__', 'constructor', 'prototype'], true)
                || !is_array($project) || count($project) !== 3
                || !is_int($project['revision'] ?? null) || $project['revision'] < 1
                || !is_string($project['updatedBy'] ?? null) || $project['updatedBy'] === ''
                || !is_string($result) || strlen(json_encode($result, JSON_THROW_ON_ERROR)) > 24576) {
                throw new ApiException(422, 'Ungültiges Werkstatt-Projekt');
            }
            $data = json_decode($result, true);
            if (!is_array($data) || ($data['schema_version'] ?? null) !== 1
                || !is_string($data['definition_id'] ?? null) || !is_int($data['definition_revision'] ?? null)
                || $data['definition_revision'] < 1 || !self::isListOf($data['instances'] ?? null, 96, self::isAssemblyPlacement(...))) {
                throw new ApiException(422, 'Ungültiges Werkstatt-Ergebnis');
            }
        }
    }

    private static function isAssemblyPlacement(mixed $row): bool
    {
        if (!is_array($row) || !is_string($row['id'] ?? null) || !is_string($row['part'] ?? null)
            || !is_string($row['slot'] ?? null) || !is_bool($row['mirror'] ?? null)) {
            return false;
        }
        foreach (['x' => [0, 1], 'y' => [0, 1], 'angle' => [-360, 360], 'scale' => [.25, 2]] as $key => [$min, $max]) {
            $value = $row[$key] ?? null;
            if ((!is_int($value) && !is_float($value)) || $value < $min || $value > $max) {
                return false;
            }
        }
        return true;
    }

    /** Nur Form und Menge. Ob Straße und Auftrag zur Welt passen, prüft der Browser. */
    private function city(mixed $roads, mixed $orders): void
    {
        $areRoadsValid = self::isListOf($roads, self::MAXIMUM_ROADS, self::isCell(...));
        // Ein leeres Objekt kommt hier als leere Liste an.
        $areOrdersValid = is_array($orders) && ($orders === [] || !array_is_list($orders))
            && count($orders) <= self::MAXIMUM_ORDERS
            && array_all($orders, self::isOrder(...));

        if (!$areRoadsValid || !$areOrdersValid) {
            throw new ApiException(422, 'Straßen oder Aufträge des Spielstands sind ungültig');
        }
    }

    /** Gekauftes Land (auch zugeschnittene Randstücke mit negativen Weltkoordinaten) und Ausweichplätze von Ruinen: nur Form und Menge. */
    private function land(mixed $parcels, mixed $sites): void
    {
        $areParcelsValid = is_array($parcels) && array_is_list($parcels) && count($parcels) <= self::MAXIMUM_PARCELS
            && array_all($parcels, static fn (mixed $id): bool => is_string($id) && $id !== '' && strlen($id) <= self::MAXIMUM_POSITION_LENGTH);
        $areSitesValid = is_array($sites) && ($sites === [] || !array_is_list($sites))
            && count($sites) <= self::MAXIMUM_PARCELS
            && array_all($sites, self::isCell(...));

        if (!$areParcelsValid || !$areSitesValid) {
            throw new ApiException(422, 'Gekauftes Land oder Ruinenplätze des Spielstands sind ungültig');
        }
    }

    /** Eingelagerte Gebäude, entfernte Straßen und der Platz in der gemeinsamen Stadt, nur Form und Menge. */
    private function sharedCity(mixed $stored, mixed $removedRoads, mixed $city): void
    {
        $isValid = self::isListOf($stored, self::MAXIMUM_STORED, self::isBuilding(...))
            && self::isListOf($removedRoads, self::MAXIMUM_ROADS, self::isCell(...))
            && ($city === null || self::isMembership($city));

        if (!$isValid) {
            throw new ApiException(422, 'Der Platz des Spielstands in der gemeinsamen Stadt ist ungültig');
        }
    }

    private static function isMembership(mixed $city): bool
    {
        $shifts = $city['shifts'] ?? [];

        return is_array($city) && self::isCell($city['origin'] ?? null)
            && is_array($shifts) && count($shifts) <= self::MAXIMUM_AREAS && array_all($shifts, self::isCell(...))
            && self::isShare($city['share'] ?? null);
    }

    private static function isShare(mixed $share): bool
    {
        return is_array($share)
            && array_all(
                ['land', 'closed', 'water', 'occupied'],
                static fn (string $key): bool => self::isListOf($share[$key] ?? null, self::MAXIMUM_AREAS, self::isArea(...)),
            )
            && self::isListOf($share['roads'] ?? null, self::MAXIMUM_ROADS, self::isCell(...))
            && self::isListOf($share['rocks'] ?? [], self::MAXIMUM_AREAS, self::isArea(...))
            && array_all(['residents', 'jobs', 'joy'], static fn (string $key): bool => self::isCount($share[$key] ?? null))
            && self::isListOf($share['areas'] ?? null, self::MAXIMUM_AREAS, self::isEffectArea(...));
    }

    /** @param callable(mixed): bool $isEntry */
    private static function isListOf(mixed $list, int $limit, callable $isEntry): bool
    {
        return is_array($list) && array_is_list($list) && count($list) <= $limit
            && array_all($list, static fn (mixed $entry): bool => $isEntry($entry));
    }

    private static function isCell(mixed $cell): bool
    {
        return is_string($cell) && preg_match(self::CELL_PATTERN, $cell) === 1;
    }

    private static function isCount(mixed $value): bool
    {
        return is_int($value) && $value >= 0;
    }

    private static function isArea(mixed $area): bool
    {
        return is_array($area) && is_int($area['x'] ?? null) && is_int($area['y'] ?? null)
            && self::isCount($area['columns'] ?? null) && self::isCount($area['rows'] ?? null);
    }

    private static function isEffectArea(mixed $area): bool
    {
        return is_array($area) && self::isArea($area['rect'] ?? null)
            && self::isCount($area['radius'] ?? null) && self::isCount($area['percent'] ?? null);
    }

    private static function isBuilding(mixed $building): bool
    {
        return is_array($building)
            && is_string($building['id'] ?? null) && $building['id'] !== ''
            && is_string($building['buildingId'] ?? null) && $building['buildingId'] !== ''
            && self::isCount($building['level'] ?? null)
            && is_int($building['x'] ?? null) && is_int($building['y'] ?? null);
    }

    private static function isOrder(mixed $order): bool
    {
        return is_array($order)
            && is_string($order['recipeId'] ?? null) && $order['recipeId'] !== ''
            && is_string($order['resourceId'] ?? null) && $order['resourceId'] !== ''
            && is_int($order['units'] ?? null) && $order['units'] >= 0
            && is_int($order['readyAtMs'] ?? null) && $order['readyAtMs'] >= 0;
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

        if (strlen($stateJson) > StrategySavePayloads::MAXIMUM_WIRE_STATE_BYTES) {
            throw new ApiException(422, 'Der Spielstand ist zu groß.');
        }
        // Validate the compact size before the repository transaction. A real
        // save may have two independently validated bounded strategy payloads.
        StrategySavePayloads::split($stateJson, 4294967295);

        return $stateJson;
    }

    private function optionalString(mixed $value): ?string
    {
        return $value === null ? null : (string) $value;
    }
}
