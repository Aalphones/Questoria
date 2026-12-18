<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Authoring\Access;
use App\Authoring\Moderation;
use App\Http\JsonResponse;
use App\Http\RequestBody;
use DomainException;
use Respect\Validation\Validator;

final readonly class ReportController
{
    public function __construct(private Access $access)
    {
    }

    public function create(): never
    {
        $body = RequestBody::json();
        foreach (['world_id', 'release_id', 'category', 'reason'] as $field) {
            if (!Validator::stringType()->length(1, 1000)->validate($body[$field] ?? null)) {
                JsonResponse::error(400, 'Unvollständige Meldung');
            }
        }
        try {
            $result = (new Moderation($this->access))->report(
                $body['world_id'],
                $body['release_id'],
                $body['category'],
                $body['reason'],
            );
            JsonResponse::send(201, $result);
        } catch (DomainException $error) {
            match ($error->getMessage()) {
                'not_found' => JsonResponse::error(404, 'Welt nicht gefunden'),
                'RATE_LIMITED' => JsonResponse::send(429, ['error' => ['code' => 'RATE_LIMITED', 'message' => 'Tageslimit erreicht']]),
                default => JsonResponse::error(400, 'Ungültige Meldung'),
            };
        }
    }
}
