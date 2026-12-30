<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Authoring\Access;
use App\Authoring\DraftPreview;
use App\Exceptions\ApiException;
use App\Http\JsonResponse;
use App\Http\RequestBody;
use App\Services\ContentFileService;
use App\Services\ContentReader;
use App\Services\PackageSource;

/**
 * Spiegel der Content-Routen für Entwurfsvorschauen (ADR-029). Jede Anfrage prüft Sitzung, Token,
 * Besitzer und Ablauf neu; geschrieben wird nur der Fehlerbericht, nie ein Spielstand.
 */
final class DraftPreviewController
{
    private const KINDS = '/^[a-z_]{1,40}$/D';
    private const MEDIA = '/^[a-f0-9]{32}\.(?:png|jpe?g|webp|svg|mp3|ogg|wav|glb)$/D';

    public function __construct(private readonly Access $access)
    {
    }

    private function link(string $token): array
    {
        return DraftPreview::open($token, $this->access->accountId);
    }

    private function reader(array $link): ContentReader
    {
        return new ContentReader(new PackageSource($link['world_id'], $link['package_id'], $link['manifest_hash']));
    }

    private function forWorld(string $token, string $themeId): ContentReader
    {
        $link = $this->link($token);
        if ($link['world_id'] !== $themeId) {
            throw new ApiException(404, 'Nicht gefunden');
        }

        return $this->reader($link);
    }

    public function info(string $token): array
    {
        $link = $this->link($token);
        $manifest = $this->reader($link)->manifest();
        $info = [
            'world_id' => $link['world_id'], 'release_id' => $manifest['release_id'],
            'expires_at' => gmdate(DATE_ATOM, strtotime($link['expires_at'] . ' UTC')),
        ];

        $validation = json_decode($link['validation'], true, flags: JSON_THROW_ON_ERROR);
        if (isset($validation['strategy_probe'])) {
            $info['strategy_probe'] = $validation['strategy_probe'];
        }
        return $link['mission_id'] === null ? $info : $info + ['mission_id' => $link['mission_id']];
    }

    public function manifest(string $token, string $themeId): array
    {
        return $this->forWorld($token, $themeId)->manifest();
    }

    public function world(string $token, string $themeId): array
    {
        return $this->forWorld($token, $themeId)->world();
    }

    public function episode(string $token, string $themeId, string $episodeId): array
    {
        return $this->forWorld($token, $themeId)->episode($episodeId);
    }

    public function event(string $token, string $themeId, string $eventId): array
    {
        return $this->forWorld($token, $themeId)->event($eventId);
    }

    public function dataPool(string $token, string $themeId, string $poolId): array
    {
        return $this->forWorld($token, $themeId)->dataPool($poolId);
    }

    public function media(string $token, string $assetId): never
    {
        if (!preg_match(self::MEDIA, $assetId)) {
            throw new ApiException(404, 'Nicht gefunden');
        }
        [$bytes, $mime] = $this->reader($this->link($token))->asset($assetId);

        (new ContentFileService())->deliver($this->access->accountId . ':draft-preview:' . $token . ':' . $assetId, $bytes, $mime);
    }

    public function report(string $token): never
    {
        $link = $this->link($token);
        if (strlen(RequestBody::raw()) > 4096) {
            throw new ApiException(413, 'Bericht zu groß');
        }
        $body = RequestBody::json();
        $kind = $body['kind'] ?? null;
        $detail = $body['detail'] ?? null;
        if (!is_string($kind) || !preg_match(self::KINDS, $kind) || !is_string($detail) || !mb_check_encoding($detail, 'UTF-8')) {
            throw new ApiException(400, 'Ungültiger Bericht');
        }
        DraftPreview::record($link['token_hash'], $kind, $detail);

        JsonResponse::noContent();
    }
}
