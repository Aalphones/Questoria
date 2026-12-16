<?php

declare(strict_types=1);

namespace App\Mcp;

use RuntimeException;

final class ImageProbe
{
    public const INLINE_LIMIT = 262144;
    public const PUT_LIMIT = 5242880;

    public static function inline(string $base64): array
    {
        $bytes = base64_decode($base64, true);
        if ($bytes === false || base64_encode($bytes) !== $base64) {
            return self::invalid();
        }

        return self::store($bytes, self::INLINE_LIMIT);
    }

    public static function store(string $bytes, int $limit): array
    {
        if (strlen($bytes) > $limit) {
            return ToolResult::error('ASSET_LIMIT_EXCEEDED', 'Bild zu groß.', 'Dateigröße reduzieren.');
        }
        // Abmessungen vor GD begrenzen, damit kleine, stark komprimierte Bilder den Speicher nicht erschöpfen.
        $info = @getimagesizefromstring($bytes);
        if (!$info || !in_array($info[2], [IMAGETYPE_PNG, IMAGETYPE_JPEG, IMAGETYPE_WEBP], true)
            || $info[0] * $info[1] > 16777216) {
            return self::invalid();
        }
        $image = @imagecreatefromstring($bytes);
        if (!$image) {
            return self::invalid();
        }
        $directory = dirname(__DIR__, 2) . '/storage/probe';
        if (!is_dir($directory) && !@mkdir($directory, 0700, true) && !is_dir($directory)) {
            throw new RuntimeException('Probespeicher fehlt.');
        }
        $hash = hash('sha256', $bytes);
        if (file_put_contents($directory . '/' . $hash, $bytes, LOCK_EX) !== strlen($bytes)) {
            throw new RuntimeException('Schreiben fehlgeschlagen.');
        }

        return ['ok' => true, 'sha256' => $hash, 'size_bytes' => strlen($bytes),
            'width' => imagesx($image), 'height' => imagesy($image), 'mime' => $info['mime']];
    }

    private static function invalid(): array
    {
        return ToolResult::error('INVALID_IMAGE', 'Ungültiges Bild.', 'PNG, JPEG oder WebP bis 16 Megapixel verwenden.');
    }
}
