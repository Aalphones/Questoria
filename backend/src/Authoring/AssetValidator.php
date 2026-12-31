<?php

declare(strict_types=1);

namespace App\Authoring;

use finfo;

final class AssetValidator
{
    public const INLINE = 262144;
    public const ECONOMY_ROLES = [
        'icon_asset_id' => 'achievement',
        'sprite_asset_id' => 'sprite',
        'image_asset_id' => 'answer',
        'audio_asset_id' => 'voice',
        'feedback_asset_id' => 'voice',
    ];
    public const ID = '/^[a-f0-9]{32}\.(png|jpe?g|webp|svg|mp3|ogg|wav|glb)$/D';
    private const TYPES = [
        'image' => ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'],
        'audio' => ['audio/mpeg', 'audio/ogg', 'audio/wav'],
        'model' => ['model/gltf-binary'],
        'conditioning' => ['image/png'],
        'phoneme' => ['audio/wav'],
    ];
    private const ROLES = [
        'image' => ['map', 'illustration', 'cover', 'sprite', 'background', 'answer', 'card', 'prop', 'level', 'achievement', 'texture', 'material'],
        'audio' => ['voice', 'music', 'sfx'],
        'model' => ['model', 'scene'],
        'conditioning' => ['conditioning'],
        'phoneme' => [PhonemeJobs::ROLE],
    ];

    public static function limits(): array
    {
        $limits = [];
        foreach (self::ROLES as $kind => $roles) {
            foreach ($roles as $role) {
                $limits[$role] = ['mime' => self::TYPES[$kind], 'max_bytes' => self::limit($role)];
            }
        }
        return $limits;
    }

    public static function limit(string $role, ?string $mime = null): int
    {
        foreach (self::ROLES as $kind => $roles) {
            if (in_array($role, $roles, true)) {
                if ($mime !== null && !in_array($mime, self::TYPES[$kind], true)) {
                    throw new DraftError('invalid_mime', '/mime');
                }
                if ($kind === 'phoneme') {
                    return PhonemeJobs::MAX_BYTES;
                }
                return ['image' => 8, 'audio' => 10, 'model' => 20, 'conditioning' => 8][$kind] * 1048576;
            }
        }
        throw new DraftError('invalid_role', '/role');
    }

    public static function detect(string $bytes): string
    {
        return match (true) {
            str_starts_with($bytes, 'glTF') => 'model/gltf-binary',
            str_starts_with($bytes, 'OggS') => 'audio/ogg',
            str_starts_with($bytes, 'RIFF') && substr($bytes, 8, 4) === 'WAVE' => 'audio/wav',
            str_starts_with($bytes, 'ID3') || preg_match('/^\xff[\xe2\xe3\xf2\xf3\xfa\xfb]/', $bytes) => 'audio/mpeg',
            // match (true) vergleicht strikt; preg_match liefert 1, nicht true.
            preg_match('/^(?:\xef\xbb\xbf)?\s*</', $bytes) === 1 => 'image/svg+xml',
            default => self::rasterMime($bytes),
        };
    }

    private static function rasterMime(string $bytes): string
    {
        $mime = (new finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
        return in_array($mime, ['image/png', 'image/jpeg', 'image/webp'], true) ? $mime : '';
    }

    public static function sourceMime(string $id): string
    {
        return match (pathinfo($id, PATHINFO_EXTENSION)) {
            'png' => 'image/png',
            'jpg', 'jpeg' => 'image/jpeg',
            'webp' => 'image/webp',
            'svg' => 'image/svg+xml',
            'mp3' => 'audio/mpeg',
            'ogg' => 'audio/ogg',
            'wav' => 'audio/wav',
            'glb' => 'model/gltf-binary',
            default => throw new DraftError('invalid_id', '/metadata/asset_id'),
        };
    }

    /** Rasterbilder werden beim Prüfen neu kodiert, das Ergebnis hat unabhängig von der Quelle dieses Format. */
    public static function storedImageMime(): string
    {
        return function_exists('imagewebp') && (imagetypes() & IMG_WEBP) ? 'image/webp' : 'image/png';
    }

    public static function check(string $bytes, string $declaredMime, string $role, bool $regionOutput = false): array
    {
        $max = self::limit($role, $declaredMime);
        if ($regionOutput && $declaredMime !== 'image/png') {
            throw new DraftError('invalid_region_image', '/mime');
        }
        if (strlen($bytes) > $max) {
            throw new DraftError('ASSET_LIMIT_EXCEEDED', '/bytes');
        }
        if ($role === 'conditioning') {
            RegionEdit::mask($bytes);
        }
        $mime = self::detect($bytes);
        if ($mime !== $declaredMime || strlen($bytes) < 10) {
            throw new DraftError('invalid_media', '/mime');
        }
        $metadata = $role === PhonemeJobs::ROLE ? PhonemeJobs::metrics($bytes) : [];
        if ($mime === 'image/svg+xml') {
            $bytes = SvgGeometry::clean($bytes);
        } elseif ($mime === 'model/gltf-binary') {
            $metadata = GlbStats::read($bytes);
        } elseif (str_starts_with($mime, 'image/')) {
            $info = @getimagesizefromstring($bytes);
            if (!$info || $info['mime'] !== $mime || min($info[0], $info[1]) < 1 || max($info[0], $info[1]) > 4096) {
                throw new DraftError('invalid_dimensions', '/bytes');
            }
            if (($regionOutput || $role === 'conditioning') && $info[0] * $info[1] > 2000000) {
                throw new DraftError('invalid_region_image', '/bytes');
            }
            $metadata = ['width' => $info[0], 'height' => $info[1]];
            if (!function_exists('imagecreatefromstring')) {
                throw new DraftError('decoder_unavailable', '/mime');
            }
            $image = @imagecreatefromstring($bytes);
            if (!$image) {
                throw new DraftError('invalid_image', '/bytes');
            }
            imagepalettetotruecolor($image);
            imagesavealpha($image, true);
            $mime = ($regionOutput || $role === 'conditioning') ? 'image/png' : self::storedImageMime();
            ob_start();
            try {
                $ok = $mime === 'image/webp' ? imagewebp($image) : imagepng($image);
                $bytes = ob_get_contents();
            } finally {
                ob_end_clean();
            }
            if (!$ok || !$bytes || self::detect($bytes) !== $mime) {
                throw new DraftError('encoding_failed', '/bytes');
            }
        }
        if (strlen($bytes) > $max) {
            throw new DraftError('ASSET_LIMIT_EXCEEDED', '/bytes');
        }
        return compact('mime', 'metadata', 'bytes');
    }
}
