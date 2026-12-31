<?php

declare(strict_types=1);

namespace App\Authoring;

use GdImage;

final class RegionEdit
{
    public static function decode(string $bytes): GdImage
    {
        $info = @getimagesizefromstring($bytes);
        if (!$info || !in_array($info['mime'], ['image/png','image/jpeg','image/webp'], true)
            || $info[0] * $info[1] > 2000000 || max($info[0], $info[1]) > 4096) {
            throw new DraftError('invalid_region_image', '/region_edit');
        }
        if (!function_exists('imagecreatefromstring')) {
            throw new DraftError('decoder_unavailable', '/mime');
        }
        $im = @imagecreatefromstring($bytes);
        if (!$im) {
            throw new DraftError('invalid_region_image', '/region_edit');
        }
        imagepalettetotruecolor($im);
        return $im;
    }

    /** White edits, black protects. Refuse soft masks, alpha masks and empty/full masks. */
    public static function mask(string $bytes): GdImage
    {
        if (AssetValidator::detect($bytes) !== 'image/png') {
            throw new DraftError('invalid_region_mask', '/region_edit/mask_asset_id');
        }
        $im = self::decode($bytes);
        $black = $white = false;
        for ($y = 0; $y < imagesy($im); $y++) {
            for ($x = 0; $x < imagesx($im); $x++) {
                $pixel = imagecolorat($im, $x, $y);
                if ($pixel === 0) {
                    $black = true;
                } elseif ($pixel === 0xffffff) {
                    $white = true;
                } else {
                    throw new DraftError('invalid_region_mask', '/region_edit/mask_asset_id');
                }
            }
        }
        if (!$black || !$white) {
            throw new DraftError('invalid_region_mask', '/region_edit/mask_asset_id');
        }
        return $im;
    }

    public static function validate(string $source, string $mask, ?string $output = null): void
    {
        $original = self::decode($source);
        $guide = self::mask($mask);
        if (imagesx($original) !== imagesx($guide) || imagesy($original) !== imagesy($guide)) {
            throw new DraftError('region_size_mismatch', '/region_edit');
        }
        if ($output === null) {
            return;
        }
        $result = self::decode($output);
        if (imagesx($original) !== imagesx($result) || imagesy($original) !== imagesy($result)) {
            throw new DraftError('region_size_mismatch', '/bytes');
        }
        for ($y = 0; $y < imagesy($original); $y++) {
            for ($x = 0; $x < imagesx($original); $x++) {
                if (imagecolorat($guide, $x, $y) === 0 && imagecolorat($original, $x, $y) !== imagecolorat($result, $x, $y)) {
                    throw new DraftError('region_protected_pixels', '/bytes');
                }
            }
        }
    }

    public static function assets(Assets $assets, string $world, ?string $draft, ?string $release, array $edit, bool $forRequest = false): array
    {
        $sourceId = $edit['source_asset_id'] ?? '';
        $maskId = $edit['mask_asset_id'] ?? '';
        if (!is_string($sourceId) || !is_string($maskId) || array_diff(array_keys($edit), ['source_asset_id','mask_asset_id']) || $sourceId === $maskId || !preg_match(AssetValidator::ID, $sourceId) || !preg_match(AssetValidator::ID, $maskId)) {
            throw new DraftError('invalid_region_input', '/region_edit');
        }
        $get = static fn ($id) => $draft === null
            ? $assets->worldReference($world, $release, $id, $forRequest) : $assets->get($world, ['draft_id' => $draft], $id);
        $source = $get($sourceId);
        $mask = $get($maskId);
        if ($mask['roles'] !== ['conditioning'] || in_array('conditioning', $source['roles'], true)) {
            throw new DraftError('invalid_region_input', '/region_edit');
        }
        return [Assets::bytes($source), Assets::bytes($mask)];
    }
}
