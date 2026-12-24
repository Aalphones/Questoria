<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\Scopes;
use App\Database\Connection;
use App\Exceptions\ApiException;

final class AvatarStorage
{
    private const ROOT = __DIR__ . '/../../storage/avatars';
    private const LIMIT = 2 * 1024 * 1024;
    private const SIZE = 512;

    public static function isUpload(string $name): bool
    {
        return preg_match('/^[a-f0-9]{32}\.png$/D', $name) === 1;
    }

    public static function pathFor(int $userId, string $name): string
    {
        $query = Connection::pdo()->prepare(
            'SELECT 1 FROM player_profiles WHERE BINARY avatar = ? AND (user_id = ? OR ? = 1) LIMIT 1',
        );
        $query->execute([$name, $userId, (int) Scopes::isOperator($userId)]);
        if (!self::isUpload($name) || !$query->fetchColumn()) {
            throw new ApiException(404, 'Nicht gefunden');
        }
        return self::ROOT . '/' . $name;
    }

    public static function upload(): string
    {
        $bytes = file_get_contents('php://input', false, null, 0, self::LIMIT + 1);
        if (strlen($bytes ?: '') > self::LIMIT || (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > self::LIMIT) {
            throw new ApiException(413, 'Das Profilbild darf höchstens 2 MB groß sein');
        }
        $info = $bytes ? @getimagesizefromstring($bytes) : false;
        if (!$info || !in_array($info[2], [IMAGETYPE_PNG, IMAGETYPE_JPEG, IMAGETYPE_WEBP], true)) {
            throw new ApiException(422, 'Bitte ein Bild im Format PNG, JPEG oder WebP hochladen');
        }
        [$width, $height] = $info;
        if (min($width, $height) < 1 || max($width, $height) > 4096) {
            throw new ApiException(422, 'Das Bild darf höchstens 4096 Pixel breit und hoch sein');
        }
        if (!function_exists('imagecreatefromstring')) {
            throw new ApiException(503, 'Bildverarbeitung ist nicht verfügbar');
        }
        $image = @imagecreatefromstring($bytes);
        if (!$image) {
            throw new ApiException(422, 'Das Bild lässt sich nicht lesen');
        }
        $side = min($width, $height);
        $canvas = imagecreatetruecolor(self::SIZE, self::SIZE);
        imagealphablending($canvas, false);
        imagesavealpha($canvas, true);
        imagecopyresampled(
            $canvas,
            $image,
            0,
            0,
            intdiv($width - $side, 2),
            intdiv($height - $side, 2),
            self::SIZE,
            self::SIZE,
            $side,
            $side,
        );
        if (!is_dir(self::ROOT) && !@mkdir(self::ROOT, 0700, true) && !is_dir(self::ROOT)) {
            throw new ApiException(500, 'Bildablage ist nicht verfügbar');
        }
        $name = bin2hex(random_bytes(16)) . '.png';
        ob_start();
        try {
            $ok = imagepng($canvas);
            $png = ob_get_contents();
        } finally {
            ob_end_clean();
        }
        if (!$ok || !$png || @file_put_contents(self::ROOT . '/' . $name, $png) !== strlen($png)) {
            self::remove($name);
            throw new ApiException(500, 'Bild konnte nicht gespeichert werden');
        }
        return $name;
    }

    public static function remove(?string $name): void
    {
        if ($name !== null && self::isUpload($name)) {
            $path = self::ROOT . '/' . $name;
            if (is_file($path) && !@unlink($path)) {
                error_log('Altes Profilbild konnte nicht gelöscht werden');
            }
        }
    }
}
