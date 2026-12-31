<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth\Scopes;
use App\Authoring\DraftError;
use App\Authoring\Jobs;
use App\Authoring\MediaDuplicates;
use App\Database\Connection;
use App\Development\Board;
use App\Development\Proposals;
use App\Development\WorkerTelemetry;
use App\Documents\Documents;
use App\Exceptions\ApiException;
use App\Http\JsonResponse;
use App\Http\RequestBody;
use DomainException;

/**
 * Auftragszentrale im Browser. Dieselben Schritte gehen per MCP über `DevelopmentTools` (ADR-055). Autoren lesen
 * Eigenes, alles Schreibende ist dem Betreiber vorbehalten. Spieler weist schon der Front-Controller ab.
 */
final readonly class DevelopmentController
{
    private int $accountId;
    private Board $board;
    private Proposals $proposals;

    public function __construct(array $user)
    {
        $this->accountId = (int) $user['id'];
        $this->board = new Board($this->accountId);
        $this->proposals = new Proposals($this->accountId);
    }

    public function waiting(): array
    {
        return ['waiting' => $this->proposals->waiting()];
    }

    public function proposals(): array
    {
        return self::guard(fn (): array => $this->proposals->list(
            self::query('status', Proposals::STATUSES),
            self::query('cursor'),
        ));
    }

    public function proposal(string $id): array
    {
        return self::guard(fn (): array => $this->proposalPayload($id));
    }

    public function decideProposal(string $id): array
    {
        return self::guard(function () use ($id): array {
            $this->requireOperator();
            $body = RequestBody::json();
            $action = $body['action'] ?? null;
            $priority = $body['priority'] ?? null;
            $note = $body['note'] ?? null;
            if (!in_array($action, Proposals::ACTIONS, true) || !($priority === null || self::isPriority($priority))
                || !($note === null || is_string($note))) {
                throw new ApiException(422, 'Ungültige Entscheidung');
            }
            $this->proposals->review($id, $action, $priority, $note);
            return $this->proposalPayload($id);
        });
    }

    public function jobs(): array
    {
        return self::guard(function (): array {
            if (self::query('area', ['development', 'assets']) === 'assets') {
                return Jobs::forOperator($this->accountId)->run('list_jobs', [
                    'cursor' => self::query('cursor'),
                    'status' => self::query('status', ['pending', 'claimed', 'ready', 'failed', 'cancelled', 'review']),
                ]);
            }
            return $this->board->list(
                self::query('status', Board::STATUSES),
                self::query('proposal_id'),
                self::query('cursor'),
            );
        });
    }

    public function workerStatus(): array
    {
        $this->requireOperator();
        return self::guard(fn (): array => (new WorkerTelemetry(Connection::pdo(), $this->accountId))->overview(500));
    }

    public function job(string $id): array
    {
        return self::guard(function () use ($id): array {
            if (self::query('area', ['development', 'assets']) === 'assets') {
                return ['job' => Jobs::forOperator($this->accountId)->run('get_job_status', ['job_id' => $id])];
            }
            return $this->jobPayload($id);
        });
    }

    public function phonemePreview(string $id): array
    {
        return self::guard(function () use ($id): array {
            $this->requireOperator();
            return Jobs::forOperator($this->accountId)->phonemePreview($id);
        });
    }

    public function decideJob(string $id): array
    {
        return self::guard(function () use ($id): array {
            $this->requireOperator();
            $body = RequestBody::json();
            $action = $body['action'] ?? null;
            $note = $body['note'] ?? null;
            $media = self::query('area', ['development', 'assets']) === 'assets';
            $phoneme = $media && in_array($action, ['approve_phoneme','reject_phoneme'], true);
            if (!is_string($action) || (!isset(Board::DECISIONS[$action]) && !$phoneme) || !($note === null || is_string($note))
                || ($phoneme && (!is_string($body['sha256'] ?? null) || !preg_match('/^[a-f0-9]{64}$/D', $body['sha256'])))) {
                throw new ApiException(422, 'Ungültige Entscheidung');
            }
            if ($media) {
                return ['job' => Jobs::forOperator($this->accountId)->run('review_job', [
                    'job_id' => $id,
                    'action' => $action,
                    'note' => $note,
                    ...($phoneme ? ['sha256' => $body['sha256']] : []),
                ])];
            }
            $this->board->decide($id, $action, $note);
            return $this->jobPayload($id);
        });
    }

    public function createJob(): never
    {
        $job = self::guard(function (): array {
            $this->requireOperator();
            return ['job' => $this->proposals->submitJob(self::jobInput(RequestBody::json()))];
        });
        JsonResponse::send(201, $job);
    }

    public function inspectMediaDuplicate(): array
    {
        return self::guard(fn (): array => (new MediaDuplicates($this->accountId))->inspect(
            self::query('asset_id') ?? '',
            self::query('keep_asset_id') ?? '',
        ));
    }

    public function removeMediaDuplicate(): array
    {
        return self::guard(function (): array {
            $duplicates = new MediaDuplicates($this->accountId);
            $body = RequestBody::json();
            foreach (['asset_id', 'keep_asset_id', 'confirm_asset_id'] as $name) {
                if (!is_string($body[$name] ?? null)) {
                    throw new ApiException(422, 'Gib die beiden Medienkennungen und die Bestätigung an.');
                }
            }
            return $duplicates->remove($body['asset_id'], $body['keep_asset_id'], $body['confirm_asset_id']);
        });
    }

    private function proposalPayload(string $id): array
    {
        $development = $this->proposals->development($id) ?? throw new DraftError('not_found', '/concept_id');
        $concept = (new Documents($this->accountId))->concept($id);
        return [
            'proposal' => $development + ['actions' => $this->proposals->actions($development)],
            'concept' => array_intersect_key($concept, ['title' => true, 'body' => true, 'owner_name' => true]),
        ];
    }

    private function jobPayload(string $id): array
    {
        return ['job' => $this->board->get($id) + ['successors' => $this->board->successors($id)]];
    }

    private function requireOperator(): void
    {
        if (!Scopes::isOperator($this->accountId)) {
            throw new ApiException(403, 'Darüber entscheidet der Betreiber');
        }
    }

    /**
     * Die MCP-Werkzeuge prüfen die Form über ihr Schema, hier prüft diese Stelle. Längen und Zustände prüft `Proposals`.
     *
     * @return array<string, mixed>
     */
    private static function jobInput(array $body): array
    {
        $job = array_intersect_key($body, array_flip(
            ['type', 'title', 'description', 'acceptance', 'priority', 'proposal_id', 'depends_on'],
        ));
        $isValid = in_array($job['type'] ?? null, Board::TYPES, true)
            && array_all(['title', 'description', 'acceptance'], static fn (string $field): bool => is_string($job[$field] ?? null))
            && (!isset($job['priority']) || self::isPriority($job['priority']))
            && is_string($job['proposal_id'] ?? '')
            && is_array($job['depends_on'] ?? [])
            && array_all($job['depends_on'] ?? [], static fn (mixed $id): bool => is_string($id));
        if (!$isValid) {
            throw new ApiException(422, 'Art, Titel, Beschreibung und Abnahmekriterien müssen angegeben werden');
        }
        return $job;
    }

    private static function isPriority(mixed $value): bool
    {
        return is_int($value) && $value >= 1 && $value <= Proposals::PRIORITY_MAX;
    }

    /** @param list<string>|null $allowed */
    private static function query(string $name, ?array $allowed = null): ?string
    {
        $value = $_GET[$name] ?? null;
        if ($value === null) {
            return null;
        }
        if (!is_string($value) || ($allowed !== null && !in_array($value, $allowed, true))) {
            throw new ApiException(422, 'Ungültiger Filter');
        }
        return $value;
    }

    private static function guard(callable $action): mixed
    {
        try {
            return $action();
        } catch (DomainException $error) {
            $reason = $error->getMessage();
            $status = match ($reason) {
                'not_found' => 404,
                'forbidden' => 403,
                'invalid_transition', 'already_submitted', 'open_jobs' => 409,
                default => 422,
            };
            // Manche Hinweise nennen Werkzeuge; im Browser braucht es dort eigene Worte.
            $message = match ($reason) {
                'not_found' => 'Nicht gefunden',
                'forbidden' => 'Darüber entscheidet der Betreiber',
                'invalid_transition' => 'Der Stand hat sich inzwischen geändert.',
                'proposal_not_accepted' => 'Aufträge gehören zu angenommenen Vorschlägen.',
                default => $error instanceof DraftError && $error->hint !== null ? $error->hint : 'Ungültige Angaben',
            };
            throw new ApiException($status, $message, $error);
        }
    }
}
