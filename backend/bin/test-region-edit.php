<?php

/** Standalone GD regression; no DB, no production operations. */
declare(strict_types=1);
use App\Authoring\AssetValidator;
use App\Authoring\DraftError;
use App\Authoring\RegionEdit;

foreach (['DraftError','AssetValidator','RegionEdit'] as $name) {
    require __DIR__.'/../src/Authoring/'.$name.'.php';
}
function png(GdImage $i): string
{
    imagealphablending($i, false);
    imagesavealpha($i, true);
    ob_start();
    imagepng($i);
    return (string)ob_get_clean();
}
function assertTrue(bool $ok): void
{
    if (!$ok) {
        throw new RuntimeException('assertion failed');
    }
}
function rejects(callable $fn, string $reason): void
{
    try {
        $fn();
    } catch (DraftError $e) {
        assertTrue($e->getMessage() === $reason);
        return;
    }
    throw new RuntimeException('unexpected acceptance');
}
$i = imagecreatetruecolor(40, 40);
imagealphablending($i, false);
imagefilledrectangle($i, 0, 0, 39, 39, 0x40112233);
imagesetpixel($i, 1, 1, 0x7f123456);
$source = AssetValidator::check(png($i), 'image/png', 'sprite');
assertTrue($source['mime'] === AssetValidator::storedImageMime());
$m = imagecreatetruecolor(40, 40);
imagefilledrectangle($m, 15, 15, 25, 25, 0xffffff);
$mask = AssetValidator::check(png($m), 'image/png', 'conditioning');
assertTrue($mask['mime'] === 'image/png');
RegionEdit::validate($source['bytes'], $mask['bytes']);
$edited = RegionEdit::decode($source['bytes']);
imagealphablending($edited, false);
imagesetpixel($edited, 20, 20, 0xff00ff);
$output = AssetValidator::check(png($edited), 'image/png', 'sprite', true);
assertTrue($output['mime'] === 'image/png');
RegionEdit::validate($source['bytes'], $mask['bytes'], $output['bytes']);
imagesetpixel($edited, 2, 2, 0xff00ff);
$bad = AssetValidator::check(png($edited), 'image/png', 'sprite', true);
rejects(fn () => RegionEdit::validate($source['bytes'], $mask['bytes'], $bad['bytes']), 'region_protected_pixels');
imagesetpixel($m, 2, 2, 0x000080);
rejects(fn () => AssetValidator::check(png($m), 'image/png', 'conditioning'), 'invalid_region_mask');
rejects(fn () => RegionEdit::validate($source['bytes'], png(imagecreatetruecolor(2, 2))), 'invalid_region_mask');
$m2 = imagecreatetruecolor(2, 2);
imagesetpixel($m2, 0, 0, 0xffffff);
rejects(fn () => RegionEdit::validate($source['bytes'], png($m2)), 'region_size_mismatch');
rejects(fn () => AssetValidator::check($source['bytes'], 'image/webp', 'sprite', true), 'invalid_region_image');
echo "GD region edit checks passed (canonical PNG, source WebP, protected alpha/colors, strict mask).\n";
foreach (['Schema','Registry','AuthorTools'] as $name) {
    require __DIR__.'/../src/Mcp/'.$name.'.php';
}
$property = new ReflectionMethod(App\Mcp\AuthorTools::class, 'property');
$rule = $property->invoke(null, 'region_edit', 'request_asset_generation');
$valid = static fn ($value) => App\Mcp\Registry::valid($rule, $value);
assertTrue($valid(['source_asset_id' => 'a','mask_asset_id' => 'b']));
assertTrue(!$valid(['source_asset_id' => 'a']));
assertTrue(!$valid(['source_asset_id' => 'a','mask_asset_id' => 'b','workflow' => 'arbitrary']));
assertTrue(!$valid(['source_asset_id' => 42,'mask_asset_id' => 'b']));
echo "Closed region edit schema checks passed.\n";
