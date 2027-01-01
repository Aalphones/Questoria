<?php

declare(strict_types=1);

namespace App\Validators;

use App\Authoring\RoundRules;
use App\Exceptions\ApiException;
use DateTimeImmutable;
use DateTimeZone;
use Respect\Validation\Exceptions\ValidationException;
use Respect\Validation\Validator;

final class LearningResultsValidator
{
    private const STATUSES = ['open', 'completed'];

    private const MODES = ['read', 'assisted', 'heard'];
    private const EVIDENCE = ['answer', 'activity', 'legacy'];
    private const HELP = ['none', 'orientation', 'shown', 'read_aloud'];

    private const RUN_ID_PATTERN = '/^[\x21-\x7E]{1,64}$/D';

    private const ID_PATTERN = '/^[A-Za-z0-9_][A-Za-z0-9_-]{0,99}$/D';

    private const TIME_PATTERN = '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/D';

    private const MAXIMUM_RESULTS = 50;

    private const MAXIMUM_ENTRIES = 50;

    private const MAXIMUM_QUESTION_LENGTH = 500;

    private const MAXIMUM_ANSWER_LENGTH = 1000;

    private const MAXIMUM_POSITION = 65535;

    private const MAXIMUM_RETRIES = 1000;

    private const MAXIMUM_DURATION_MS = 600000;

    /**
     * @return array{run_id: string, world_id: string, release_id: string, episode_id: string, status: string, results: list<array<string, mixed>>}
     */
    public function validate(array $requestBody): array
    {
        $id = Validator::stringType()->regex(self::ID_PATTERN);
        $position = Validator::intType()->min(0)->max(self::MAXIMUM_POSITION);
        $text = Validator::nullable(Validator::stringType());

        $result = Validator::arrayType()
            ->key('step', $position)
            ->key('round', $position)
            ->key('item', $position, false)
            ->key('event_type', Validator::in(RoundRules::SCORABLE, true))
            ->key('set_id', Validator::nullable($id), false)
            ->key('entries', Validator::arrayType()->length(0, self::MAXIMUM_ENTRIES)->each(
                Validator::arrayType()->key('pool_id', $id)->key('entry_id', $id)
                    ->key('set_id', Validator::stringType()->regex('/^[a-f0-9]{32}$/D'), false),
            ), false)
            ->key('question', $text, false)
            ->key('given', $text, false)
            ->key('expected', $text, false)
            ->key('correct', Validator::boolType())
            ->key('retries', Validator::intType()->min(0)->max(self::MAXIMUM_RETRIES))
            ->key('duration_ms', Validator::intType()->min(0)->max(self::MAXIMUM_DURATION_MS))
            ->key('mode', Validator::in(self::MODES, true))
            ->key('stage', Validator::intType()->min(1)->max(3), false)
            ->key('game_stage', Validator::intType()->min(1)->max(3), false)
            ->key('evidence', Validator::in(self::EVIDENCE, true), false)
            ->key('help', Validator::in(self::HELP, true), false)
            ->key('audio_failed', Validator::boolType(), false)
            ->key('occurred_at', Validator::stringType()->regex(self::TIME_PATTERN));

        $rules = Validator::key('run_id', Validator::stringType()->regex(self::RUN_ID_PATTERN))
            ->key('world_id', $id)
            ->key('release_id', $id)
            ->key('episode_id', $id)
            ->key('status', Validator::in(self::STATUSES, true))
            ->key('results', Validator::arrayType()->length(0, self::MAXIMUM_RESULTS)->each($result));

        try {
            $rules->assert($requestBody);
            $results = array_map($this->normalize(...), array_values($requestBody['results']));
        } catch (ValidationException $failure) {
            throw new ApiException(422, 'Die Lernergebnisse haben nicht das erwartete Format', $failure);
        }

        return [
            'run_id' => $requestBody['run_id'],
            'world_id' => $requestBody['world_id'],
            'release_id' => $requestBody['release_id'],
            'episode_id' => $requestBody['episode_id'],
            'status' => $requestBody['status'],
            'results' => $results,
        ];
    }

    /**
     * @param array<string, mixed> $result
     * @return array<string, mixed>
     */
    private function normalize(array $result): array
    {
        return [
            'step' => $result['step'],
            'round' => $result['round'],
            'item' => $result['item'] ?? 0,
            'event_type' => $result['event_type'],
            'set_id' => $result['set_id'] ?? null,
            'entries' => array_map(
                static fn (array $entry): array => ['pool_id' => $entry['pool_id'], 'entry_id' => $entry['entry_id']]
                    + (isset($entry['set_id']) ? ['set_id' => $entry['set_id']] : []),
                array_values($result['entries'] ?? []),
            ),
            'question' => $this->shorten($result['question'] ?? '', self::MAXIMUM_QUESTION_LENGTH),
            'given' => $this->shorten($result['given'] ?? null, self::MAXIMUM_ANSWER_LENGTH),
            'expected' => $this->shorten($result['expected'] ?? null, self::MAXIMUM_ANSWER_LENGTH),
            'correct' => (int) $result['correct'],
            'retries' => $result['retries'],
            'duration_ms' => $result['duration_ms'],
            'mode' => $result['mode'],
            'stage' => $result['stage'] ?? 2,
            'game_stage' => $result['game_stage'] ?? null,
            'evidence' => $result['evidence'] ?? 'legacy',
            'help' => $result['mode'] === 'assisted' ? 'read_aloud' : ($result['help'] ?? 'none'),
            'audio_failed' => (int) ($result['audio_failed'] ?? false),
            'occurred_at' => $this->utcTime($result['occurred_at']),
        ];
    }

    private function shorten(?string $text, int $length): ?string
    {
        if ($text === null) {
            return null;
        }

        return mb_substr($text, 0, $length);
    }

    /** Eine vorgehende Geräteuhr darf kein Ergebnis in die Zukunft legen. */
    private function utcTime(string $time): string
    {
        $utc = new DateTimeZone('UTC');
        $now = new DateTimeImmutable('now', $utc);

        return min((new DateTimeImmutable($time))->setTimezone($utc), $now)->format('Y-m-d H:i:s');
    }
}
