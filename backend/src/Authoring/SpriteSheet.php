<?php

declare(strict_types=1);

namespace App\Authoring;

/** Fixed-grid, ordered animation frames from one image-generation job. */
final class SpriteSheet
{
    public static function input(array $args): array
    {
        if (!isset($args['sprite_sheet'])) {
            return [];
        }
        $sheet = $args['sprite_sheet'];
        $keys = ['columns','rows','gutter','alignment','guide'];
        if (!is_array($sheet) || array_diff($keys, array_keys($sheet)) || array_diff(array_keys($sheet), $keys)
            || ($args['type'] ?? null) !== 'image' || ($args['role'] ?? null) !== 'sprite'
            || isset($args['footprint']) || isset($args['region_edit'])) {
            throw new DraftError('invalid_sprite_sheet', '/sprite_sheet');
        }
        foreach (['columns','rows'] as $k) {
            if (!is_int($sheet[$k]) || $sheet[$k] < 1 || $sheet[$k] > 8) {
                throw new DraftError('invalid_sprite_sheet', "/sprite_sheet/$k");
            }
        }
        $count = $sheet['columns'] * $sheet['rows'];
        if ($count < 2 || $count > 16 || !is_int($sheet['gutter']) || $sheet['gutter'] < 4 || $sheet['gutter'] > 64
            || !in_array($sheet['alignment'], ['baseline','cell'], true)
            || !in_array($sheet['guide'], ['none','character','sheet','cells'], true)) {
            throw new DraftError('invalid_sprite_sheet', '/sprite_sheet');
        }
        $sizes = ImageSizing::input($args);
        $native = $sizes['render_size'] ?? null;
        $output = $sizes['output_size'] ?? null;
        if (!$native || !$output || $native['width'] % 16 || $native['height'] % 16
            || $native['width'] % $sheet['columns'] || $native['height'] % $sheet['rows']
            || $output['width'] * $output['height'] * $count > 4194304) {
            throw new DraftError('invalid_sprite_sheet_size', '/render_size', hint:'Exact native grid, 16-pixel alignment, max 2 MP; output_size is each frame, max 4 MP across all frames.');
        }
        $cell = min(intdiv($native['width'], $sheet['columns']), intdiv($native['height'], $sheet['rows']));
        if ($cell < 96 || $sheet['gutter'] * 4 >= $cell) {
            throw new DraftError('invalid_sprite_sheet_size', '/sprite_sheet/gutter');
        }
        $expected = match($sheet['guide']) {
            'none' => 0,'character','sheet' => 1,'cells' => $count
        };
        if (count($args['references'] ?? []) !== $expected) {
            throw new DraftError('invalid_sprite_sheet_references', '/references');
        }
        foreach ($args['tags'] ?? [] as $tag) {
            if (is_string($tag) && preg_match('/^sheet-frame-\d+$/D', $tag)) {
                throw new DraftError('reserved_frame_tag', '/tags');
            }
        }
        return ['sprite_sheet' => $sheet];
    }

    /** Server verifies the resulting frame count and stable order metadata; it never
     * accepts the whole generated sheet in place of its individual frames. */
    public static function verifyCount(array $sheet, array $ids): void
    {
        if (count($ids) !== $sheet['columns'] * $sheet['rows'] || count(array_unique($ids)) !== count($ids)) {
            throw new DraftError('invalid_sprite_sheet_frames', '/asset_ids');
        }
    }

    public static function verifyFrame(array $metadata, int $index): void
    {
        if (array_values(array_filter($metadata['tags'] ?? [], static fn ($tag) => is_string($tag) && preg_match('/^sheet-frame-\d+$/D', $tag))) !== [sprintf('sheet-frame-%02d', $index + 1)]) {
            throw new DraftError('invalid_sprite_sheet_order', '/asset_ids');
        }
    }
}
