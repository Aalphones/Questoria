<?php

declare(strict_types=1);

namespace App\Services;

use App\Authoring\Access;
use App\Exceptions\ApiException;

final class ContentFileService
{
    public function serve(Access $access, string $path): never
    {
        if (preg_match('~^/content/avatars/([a-z0-9_-]+\.png)$~D', $path, $match)) {
            $root = $_ENV['AVATAR_PATH'] ?? dirname(__DIR__, 3) . '/avatars';
            $bytes = $this->file(AvatarStorage::isUpload($match[1])
                ? AvatarStorage::pathFor($access->accountId, $match[1])
                : $root . '/' . $match[1]);
            $mime = 'image/png';
        } elseif (preg_match('~^/content/audio/engine/(erzaehler_(?:resume_prompt|reward_done)\.mp3)$~D', $path, $match)) {
            $bytes = $this->file(__DIR__ . '/../../resources/engine/' . $match[1]);
            $mime = 'audio/mpeg';
        } elseif (preg_match('~^/content/worlds/([a-f0-9]{32})/([a-f0-9]{32})/([a-f0-9]{32}\.(png|jpe?g|webp|svg|mp3|ogg|wav|glb))$~D', $path, $match)) {
            [$bytes, $mime] = (new ContentService($access))->asset($match[1], $match[2], $match[3]);
        } else {
            throw new ApiException(404, 'Nicht gefunden');
        }

        $this->deliver($access->accountId . ':' . $path, $bytes, $mime);
    }

    /** Antwort mit Typkopf, ETag und Bereichsabruf; `$key` trennt die Zwischenspeicher von Konten und Pfaden. */
    public function deliver(string $key, string $bytes, string $mime): never
    {
        if ($mime === 'image/svg+xml') {
            header("Content-Security-Policy: default-src 'none'; sandbox");
        }
        header('X-Content-Type-Options: nosniff');
        header('Content-Type: ' . $mime);
        $etag = '"' . hash('sha256', $key . ':' . $bytes) . '"';
        header('ETag: ' . $etag);
        if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) {
            http_response_code(304);
            exit;
        }

        $size = strlen($bytes);
        header('Accept-Ranges: bytes');
        $range = $_SERVER['HTTP_RANGE'] ?? '';
        if ($_SERVER['REQUEST_METHOD'] === 'GET' && ($_SERVER['HTTP_IF_RANGE'] ?? $etag) === $etag
            && preg_match('/^bytes=(\d*)-(\d*)$/D', $range, $parts) && $range !== 'bytes=-') {
            $start = $parts[1] === '' ? max(0, $size - (int) $parts[2]) : (int) $parts[1];
            $end = $parts[1] === '' || $parts[2] === '' ? $size - 1 : min($size - 1, (int) $parts[2]);
            if ($start > $end) {
                http_response_code(416);
                header("Content-Range: bytes */$size");
                exit;
            }
            http_response_code(206);
            header("Content-Range: bytes $start-$end/$size");
            $bytes = substr($bytes, $start, $end - $start + 1);
        }
        header('Content-Length: ' . strlen($bytes));
        if ($_SERVER['REQUEST_METHOD'] === 'GET') {
            echo $bytes;
        }
        exit;
    }

    private function file(string $path): string
    {
        $bytes = is_link($path) ? false : @file_get_contents($path);
        if ($bytes === false) {
            throw new ApiException(404, 'Nicht gefunden');
        }

        return $bytes;
    }
}
