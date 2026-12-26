<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Authoring\DraftError;
use App\Documents\ConceptFiles;
use App\Documents\Documents;
use App\Exceptions\ApiException;
use App\Http\JsonResponse;
use App\Http\RequestBody;
use DomainException;

/** Spielkonzepte im Browser. Autoreninhalt mit eigener Besitzprüfung, kein Spiel-Content (ADR-048). */
final readonly class ConceptController
{
    private Documents $documents;
    private ConceptFiles $files;

    public function __construct(array $user)
    {
        $this->documents = new Documents((int) $user['id']);
        $this->files = new ConceptFiles((int) $user['id']);
    }

    public function index(): array
    {
        return self::guard(fn (): array => ['concepts' => $this->documents->concepts(($_GET['all'] ?? '') === '1')]);
    }

    public function show(string $id): array
    {
        return self::guard(fn (): array => $this->payload($id));
    }

    public function version(string $id, string $version): array
    {
        return self::guard(fn (): array => ['version' => $this->documents->conceptVersion($id, (int) $version)]);
    }

    public function create(): never
    {
        $concept = self::guard(function (): array {
            $saved = $this->documents->saveConcept(['expected_version' => 0] + self::input(RequestBody::json()), 'browser');
            return $this->payload($saved['concept_id']);
        });
        JsonResponse::send(201, $concept);
    }

    public function update(string $id): array
    {
        return self::guard(function () use ($id): array {
            $body = RequestBody::json();
            if (!is_int($body['expected_version'] ?? null)) {
                throw new ApiException(422, 'Die Versionsnummer fehlt');
            }
            $this->documents->saveConcept(
                ['concept_id' => $id, 'expected_version' => $body['expected_version']] + self::input($body),
                'browser',
            );
            return $this->payload($id);
        });
    }

    public function delete(string $id): never
    {
        self::guard(fn () => $this->documents->deleteConcept($id));
        JsonResponse::noContent();
    }

    public function addFile(string $id): never
    {
        $file = self::guard(function () use ($id): array {
            // Vor dem Lesen des Körpers, damit niemand für fremde Konzepte Speicher belegt.
            $this->documents->ownConcept($id);
            $name = $_GET['name'] ?? '';
            $bytes = (string) file_get_contents('php://input', false, null, 0, ConceptFiles::MAX_BYTES + 1);
            return $this->files->store($id, is_string($name) ? $name : '', $bytes);
        });
        JsonResponse::send(201, ['file' => $file]);
    }

    public function file(string $id, string $fileId): never
    {
        [$file, $bytes] = self::guard(function () use ($id, $fileId): array {
            $file = $this->files->find($id, $fileId);
            return [$file, $this->files->bytes($file)];
        });
        ConceptFiles::send($file, $bytes);
    }

    public function deleteFile(string $id, string $fileId): never
    {
        self::guard(fn () => $this->files->delete($id, $fileId));
        JsonResponse::noContent();
    }

    private function payload(string $id): array
    {
        return ['concept' => $this->documents->concept($id) + ['files' => $this->files->list($id)]];
    }

    /** @return array{title: string, body: string, note: string, world_id?: ?string} */
    private static function input(array $body): array
    {
        foreach (['title', 'body'] as $field) {
            if (!is_string($body[$field] ?? null)) {
                throw new ApiException(422, 'Titel und Text müssen angegeben werden');
            }
        }
        if (!is_string($body['note'] ?? '') || !is_string($body['world_id'] ?? '')) {
            throw new ApiException(422, 'Ungültige Angaben');
        }
        return array_intersect_key($body, ['title' => true, 'body' => true, 'world_id' => true]) + ['note' => $body['note'] ?? ''];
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
                'revision_conflict', 'limit_reached', 'open_jobs' => 409,
                'ASSET_LIMIT_EXCEEDED' => 413,
                default => 422,
            };
            $message = match ($reason) {
                'not_found' => 'Nicht gefunden',
                'forbidden' => 'Das darf nur der Eigentümer',
                'invalid_mime', 'invalid_media' => 'Erlaubt sind PNG, JPEG, WebP, MP3, OGG, WAV und GLB',
                'invalid_dimensions' => 'Bilder dürfen höchstens 4096 Pixel breit und hoch sein',
                default => $error instanceof DraftError && $error->hint !== null ? $error->hint : 'Die Datei konnte nicht gelesen werden',
            };
            throw new ApiException($status, $message, $error);
        }
    }
}
