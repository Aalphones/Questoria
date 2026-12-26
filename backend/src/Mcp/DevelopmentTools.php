<?php

declare(strict_types=1);

namespace App\Mcp;

use App\Authoring\Access;
use App\Authoring\DraftError;
use App\Authoring\JobRequests;
use App\Database\Connection;
use App\Development\Board;

/**
 * Entwicklungsaufträge hinter denselben Werkzeugen wie die Medienaufträge (ADR-055). Definiert sind die Werkzeuge in
 * `AuthorTools`; hier fällt die Entscheidung, ob ein Aufruf Entwicklung meint, und welches Recht er dann braucht.
 */
final readonly class DevelopmentTools
{
    private Board $board;

    public function __construct(private array $grant)
    {
        $this->board = new Board((int) $grant['user_id']);
    }

    public function handles(string $tool, array $args): bool
    {
        return match ($tool) {
            'heartbeat_job', 'review_job' => true,
            'claim_job' => self::isDevelopment($args['types']),
            'list_jobs' => ($args['area'] ?? 'assets') === 'development',
            'get_job_status', 'complete_job', 'fail_job' => self::isDevelopmentJob($args['job_id']),
            default => false,
        };
    }

    public function run(string $tool, array $args): array
    {
        Access::mcp($this->grant)->requireScope(match ($tool) {
            'list_jobs', 'get_job_status' => 'development:read',
            'review_job' => 'development:approve',
            default => 'development:work',
        });
        return match ($tool) {
            'list_jobs' => $this->list($args),
            'get_job_status' => $this->board->get($args['job_id']),
            'heartbeat_job' => $this->board->heartbeat($args['job_id'], $args['note'] ?? null),
            'fail_job' => $this->board->fail($args['job_id'], $args['reason'], $args['retryable']),
            'claim_job' => $this->once($tool, $args, fn (): array => $this->board->claim($args['types'])),
            'complete_job' => $this->once($tool, $args, fn (): array => $this->complete($args)),
            'review_job' => $this->once(
                $tool,
                $args,
                fn (): array => $this->board->decide($args['job_id'], $args['action'], $args['note'] ?? null),
            ),
        };
    }

    private function once(string $tool, array $args, callable $action): array
    {
        $requests = new JobRequests(Connection::pdo(), (int) $this->grant['user_id'], $this->grant['family']);
        return $this->board->locked(static fn (): array => $requests->once($tool, $args, $action));
    }

    private function list(array $args): array
    {
        if (isset($args['world_id'])) {
            throw new DraftError('invalid_filter', '/world_id', hint: 'Entwicklungsaufträge gehören zu einem Vorschlag, nicht zu einer Welt. proposal_id verwenden.');
        }
        return $this->board->list($args['status'] ?? null, $args['proposal_id'] ?? null, $args['cursor'] ?? null);
    }

    private function complete(array $args): array
    {
        if (isset($args['asset_ids'])) {
            throw new DraftError('invalid_result', '/asset_ids', hint: 'Entwicklungsaufträge liefern result mit summary, keine asset_ids.');
        }
        return $this->board->complete($args['job_id'], $args['result'] ?? []);
    }

    private static function isDevelopment(array $types): bool
    {
        $development = array_intersect($types, Board::TYPES);
        if ($development !== [] && count($development) !== count($types)) {
            throw new DraftError('invalid_types', '/types', hint: 'Medienarten und Entwicklungsarten getrennt übernehmen.');
        }
        return $development !== [];
    }

    private static function isDevelopmentJob(string $id): bool
    {
        $query = Connection::pdo()->prepare('SELECT type FROM jobs WHERE job_id = ?');
        $query->execute([$id]);
        return in_array($query->fetchColumn(), Board::TYPES, true);
    }
}
