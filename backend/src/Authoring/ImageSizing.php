<?php

declare(strict_types=1);

namespace App\Authoring;

final class ImageSizing
{
    /** Optional independent native render dimensions and final asset dimensions.
     * The native pixel limit includes ComfyUI's 16-pixel alignment. */
    public static function input(array $args): array
    {
        $sizes = [];
        foreach (['render_size', 'output_size'] as $key) {
            if (!isset($args[$key])) {
                continue;
            }
            if (($args['type'] ?? null) !== 'image' || ($key === 'output_size' && isset($args['footprint']))) {
                throw new DraftError('invalid_image_size', "/$key");
            }
            $size = $args[$key];
            $minimum = $key === 'render_size' ? 512 : 64;
            if (!is_array($size) || count($size) !== 2 ||
                !is_int($size['width'] ?? null) || !is_int($size['height'] ?? null) ||
                $size['width'] < $minimum || $size['height'] < $minimum ||
                $size['width'] > 4096 || $size['height'] > 4096) {
                throw new DraftError('invalid_image_size', "/$key");
            }
            $pixels = $key === 'render_size'
                ? intdiv($size['width'] + 15, 16) * 16 * intdiv($size['height'] + 15, 16) * 16
                : $size['width'] * $size['height'];
            if ($pixels > ($key === 'render_size' ? 2000000 : 4194304)) {
                throw new DraftError('image_size_limit', "/$key");
            }
            $sizes[$key] = $size;
        }

        return $sizes;
    }
}
