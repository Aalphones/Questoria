<?php

declare(strict_types=1);

namespace App\Validators;

use App\Exceptions\ApiException;

/** Canonical, bounded non-interlaced RGB(A) PNG. No upload filenames or metadata survive. */
final class ArtworkPng
{
    public const MAX_BYTES = 1600000;
    public const MAX_SIDE = 1024;
    private const SIGNATURE = "\x89PNG\r\n\x1a\n";

    /** @return array{png:string,width:int,height:int,hash:string} */
    public static function decode(string $encoded): array
    {
        if (strlen($encoded) > (int) ceil(self::MAX_BYTES / 3) * 4) {
            throw new ApiException(413, 'Das Kunstwerk ist zu groß.');
        }
        $bytes = base64_decode($encoded, true);
        if ($bytes === false || strlen($bytes) > self::MAX_BYTES || !str_starts_with($bytes, self::SIGNATURE)) {
            throw new ApiException(400, 'Ungültiges Kunstwerk.');
        }
        $header = null;
        $data = '';
        $ended = false;
        $dataClosed = false;
        $offset = 8;
        $chunks = 0;
        while ($offset < strlen($bytes) && ++$chunks <= 2048) {
            if ($offset + 12 > strlen($bytes)) {
                break;
            }
            $length = unpack('Nlength', substr($bytes, $offset, 4))['length'];
            $type = substr($bytes, $offset + 4, 4);
            if ($length > self::MAX_BYTES || $offset + 12 + $length > strlen($bytes) || !preg_match('/^[A-Za-z]{4}$/D', $type)) {
                break;
            }
            $payload = substr($bytes, $offset + 8, $length);
            $crc = substr($bytes, $offset + 8 + $length, 4);
            if (!hash_equals(hash('crc32b', $type . $payload, true), $crc)) {
                break;
            }
            $offset += 12 + $length;
            if ($header === null) {
                if ($type !== 'IHDR' || $length !== 13) {
                    break;
                }
                $header = $payload;
                continue;
            }
            if ($type === 'IDAT' && !$dataClosed) {
                $data .= $payload;
            } elseif ($type === 'IEND' && $length === 0) {
                $ended = true;
                break;
            } elseif ($type[0] >= 'a' && $type[0] <= 'z') {
                // Ancillary metadata is deliberately discarded.
                $dataClosed = $data !== '';
            } else {
                break;
            }
        }
        if (!$ended || $offset !== strlen($bytes) || $header === null || $data === '') {
            throw new ApiException(400, 'Ungültiges Kunstwerk.');
        }
        $h = unpack('Nwidth/Nheight/Cdepth/Ccolor/Ccompression/Cfilter/Cinterlace', $header);
        $width = $h['width'];
        $height = $h['height'];
        if ($width < 1 || $height < 1 || $width > self::MAX_SIDE || $height > self::MAX_SIDE ||
            $width * $height > self::MAX_SIDE * self::MAX_SIDE || $h['depth'] !== 8 || !in_array($h['color'], [2, 6], true) ||
            $h['compression'] !== 0 || $h['filter'] !== 0 || $h['interlace'] !== 0) {
            throw new ApiException(400, 'Ungültiges Bildformat.');
        }
        $probe = @getimagesizefromstring($bytes);
        if ($probe === false || $probe['mime'] !== 'image/png' || $probe[0] !== $width || $probe[1] !== $height) {
            throw new ApiException(400, 'Ungültiges Bildformat.');
        }
        $row = $width * ($h['color'] === 6 ? 4 : 3) + 1;
        $size = $row * $height;
        $raw = @zlib_decode($data, $size);
        if ($raw === false || strlen($raw) !== $size) {
            throw new ApiException(400, 'Ungültige Bilddaten.');
        }
        for ($i = 0; $i < $size; $i += $row) {
            if (ord($raw[$i]) > 4) {
                throw new ApiException(400, 'Ungültige Bilddaten.');
            }
        }
        $compressed = gzcompress($raw, 6);
        if ($compressed === false) {
            throw new ApiException(400, 'Ungültige Bilddaten.');
        }
        $png = self::SIGNATURE . self::chunk('IHDR', $header) . self::chunk('IDAT', $compressed) . self::chunk('IEND', '');
        if (strlen($png) > self::MAX_BYTES) {
            throw new ApiException(413, 'Das Kunstwerk ist zu groß.');
        }

        return ['png' => $png, 'width' => $width, 'height' => $height, 'hash' => hash('sha256', $png)];
    }

    private static function chunk(string $type, string $payload): string
    {
        return pack('N', strlen($payload)) . $type . $payload . hash('crc32b', $type . $payload, true);
    }
}
