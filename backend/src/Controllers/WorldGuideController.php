<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Authoring\DraftError;
use App\Authoring\WorldGuides;
use App\Exceptions\ApiException;
use App\Http\RequestBody;
use DomainException;

/** Authenticated Creator-only world metadata. No route under player content or preview. */
final readonly class WorldGuideController
{
    private int $accountId;

    public function __construct(array $user)
    {
        $this->accountId = (int) $user['id'];
    }

    public function index(): array
    {
        $cursor = $_GET['cursor'] ?? null;
        if ($cursor !== null && !is_string($cursor)) {
            throw new ApiException(422, 'Ungültige Weltliste');
        }
        return self::guard(fn (): array => WorldGuides::browser($this->accountId)->listing($cursor));
    }

    public function show(string $world): array
    {
        return self::guard(fn (): array => $this->payload($world));
    }

    public function version(string $world, string $revision): array
    {
        return self::guard(fn (): array => $this->payload($world, (int) $revision));
    }

    public function save(string $world): array
    {
        return $this->saveInput($world, RequestBody::json());
    }

    /** Actual request-body path, also used by the local API regression. */
    public function saveInput(string $world, array $body): array
    {
        return self::guard(function () use ($world, $body): array {
            $service = WorldGuides::browser($this->accountId, ['world_id' => $world]);
            if (!$service->read($world)['can_edit']) {
                throw new DomainException('not_found');
            }
            if (array_diff(array_keys($body), ['expected_revision', 'purpose', 'rules', 'idempotency_key'])
                || !is_int($body['expected_revision'] ?? null) || $body['expected_revision'] < 0
                || !is_string($body['purpose'] ?? null) || !is_string($body['rules'] ?? null)
                || !is_string($body['idempotency_key'] ?? null)) {
                throw new ApiException(422, 'Revision, Leitbild, Regeln und Änderungsschlüssel müssen angegeben werden.');
            }
            $service->save($world, $body['expected_revision'], $body['purpose'], $body['rules'], $body['idempotency_key'], 'browser');
            return $this->payload($world);
        });
    }

    private function payload(string $world, ?int $revision = null): array
    {
        $service = WorldGuides::browser($this->accountId, ['world_id' => $world]);
        return ['guide' => $service->read($world, revision: $revision, withNames: true), 'world' => $service->summary($world)];
    }

    private static function guard(callable $action): array
    {
        try {
            return $action();
        } catch (DomainException $error) {
            $status = match ($error->getMessage()) {
                'not_found' => 404,
                'forbidden' => 403,
                'revision_conflict', 'key_reused' => 409,
                default => 422,
            };
            $message = $error instanceof DraftError && $error->hint !== null ? $error->hint : 'Kein Zugriff auf diese Weltregeln.';
            throw new ApiException($status, $message, $error);
        }
    }
}
