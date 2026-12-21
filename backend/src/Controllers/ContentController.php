<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Authoring\Access;
use App\Exceptions\ApiException;
use App\Services\ContentService;

final class ContentController
{
    private readonly ContentService $content;

    public function __construct(Access $access)
    {
        $this->content = new ContentService($access);
    }

    private function release(): string
    {
        $id = $_GET['release_id'] ?? null;
        if (!is_string($id) || $id === '') {
            throw new ApiException(400, 'Release erforderlich');
        }

        return $id;
    }

    public function manifest(string $themeId): array
    {
        return $this->content->manifest($themeId, $this->release());
    }

    public function themes(): array
    {
        $scope = $_GET['scope'] ?? 'all';
        $search = $_GET['q'] ?? '';
        $cursor = $_GET['cursor'] ?? null;
        if (!is_string($scope) || !is_string($search) || ($cursor !== null && !is_string($cursor))) {
            throw new ApiException(400, 'Ungültiger Filter');
        }

        return $this->content->themes($scope, $search, $cursor);
    }

    public function world(string $themeId): array
    {
        return $this->content->world($themeId, $this->release());
    }

    public function episode(string $themeId, string $episodeId): array
    {
        return $this->content->episode($themeId, $this->release(), $episodeId);
    }

    public function event(string $themeId, string $eventId): array
    {
        return $this->content->event($themeId, $this->release(), $eventId);
    }

    public function dataPool(string $themeId, string $poolId): array
    {
        return $this->content->dataPool($themeId, $this->release(), $poolId);
    }
}
