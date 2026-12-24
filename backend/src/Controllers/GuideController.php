<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Auth\Scopes;
use App\Authoring\DraftError;
use App\Documents\Documents;
use App\Exceptions\ApiException;
use App\Http\JsonResponse;
use App\Http\RequestBody;
use DomainException;

/** Leitfäden im Browser. Freigeben geht nur hier, weil Agenten fremde Vorschlagstexte lesen (ADR-048). */
final readonly class GuideController
{
    private int $accountId;
    private Documents $documents;

    public function __construct(array $user)
    {
        $this->accountId = (int) $user['id'];
        $this->documents = new Documents($this->accountId);
    }

    public function index(): array
    {
        return ['guides' => $this->documents->guides()];
    }

    public function show(string $slug): array
    {
        return self::guard(fn (): array => $this->payload($slug));
    }

    public function save(string $slug): array
    {
        return self::guard(function () use ($slug): array {
            // Vor der Prüfung der Eingabe, damit Nichtbetreiber immer 404 erhalten.
            $this->documents->requireOperator();
            $body = RequestBody::json();
            $input = ['expected_version' => $body['expected_version'] ?? null, 'note' => $body['note'] ?? ''];
            if (!is_int($input['expected_version'])) {
                throw new ApiException(422, 'Die Versionsnummer fehlt');
            }
            foreach (['title', 'summary', 'body'] as $field) {
                $input[$field] = $body[$field] ?? null;
                if (!is_string($input[$field])) {
                    throw new ApiException(422, 'Titel, Zusammenfassung und Text müssen angegeben werden');
                }
            }
            if (!is_string($input['note'])) {
                throw new ApiException(422, 'Ungültige Angaben');
            }
            $this->documents->saveGuide($slug, $input);
            return $this->payload($slug);
        });
    }

    public function archive(string $slug): never
    {
        self::guard(fn () => $this->documents->archiveGuide($slug));
        JsonResponse::noContent();
    }

    public function proposals(): array
    {
        return self::guard(fn (): array => ['proposals' => $this->documents->openProposals()]);
    }

    public function decide(string $id): array
    {
        return self::guard(function () use ($id): array {
            $this->documents->requireOperator();
            $body = RequestBody::json();
            $decision = $body['decision'] ?? null;
            $reason = $body['reason'] ?? '';
            if (!in_array($decision, ['approve', 'reject'], true) || !is_string($reason)) {
                throw new ApiException(422, 'Ungültige Entscheidung');
            }
            return ['proposal' => $this->documents->decideProposal($id, $decision === 'approve', $reason)];
        });
    }

    private function payload(string $slug): array
    {
        return ['guide' => $this->documents->guide($slug, withNames: Scopes::isOperator($this->accountId))];
    }

    private static function guard(callable $action): mixed
    {
        try {
            return $action();
        } catch (DomainException $error) {
            $reason = $error->getMessage();
            $status = match ($reason) {
                'not_found' => 404,
                'revision_conflict', 'already_decided' => 409,
                default => 422,
            };
            $message = $error instanceof DraftError && $error->hint !== null ? $error->hint : 'Nicht gefunden';
            throw new ApiException($status, $message, $error);
        }
    }
}
