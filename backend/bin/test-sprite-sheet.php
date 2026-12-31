<?php

/** CPU-only server contract test. No DB or rendering calls. */
declare(strict_types=1);
use App\Authoring\DraftError;
use App\Authoring\SpriteSheet;

foreach (['DraftError','ImageSizing','SpriteSheet'] as $name) {
    require __DIR__.'/../src/Authoring/'.$name.'.php';
}
foreach (['Schema','Registry','AuthorTools'] as $name) {
    require __DIR__.'/../src/Mcp/'.$name.'.php';
}
function check(bool $ok): void
{
    if (!$ok) {
        throw new RuntimeException('check failed');
    }
}
function rejects(callable $fn): void
{
    try {
        $fn();
    } catch (DraftError) {
        return;
    } throw new RuntimeException('unexpected acceptance');
}
$args = ['type' => 'image','role' => 'sprite','sprite_sheet' => ['columns' => 4,'rows' => 2,'gutter' => 16,'alignment' => 'baseline','guide' => 'none'],
 'render_size' => ['width' => 1536,'height' => 1280],'output_size' => ['width' => 256,'height' => 384]];
$sheet = SpriteSheet::input($args)['sprite_sheet'];
check($sheet === $args['sprite_sheet']);
foreach ([
 ['role' => 'icon'],['type' => 'speech'],['footprint' => ['columns' => 3,'rows' => 3]],['region_edit' => ['source_asset_id' => 'a']],
 ['render_size' => ['width' => 1537,'height' => 1280]],['render_size' => ['width' => 1536,'height' => 1536]],
 ['output_size' => ['width' => 1024,'height' => 1536]],['references' => ['a']],['tags' => ['sheet-frame-01']],
 ['sprite_sheet' => array_merge($sheet, ['workflow' => 'arbitrary'])],['sprite_sheet' => array_merge($sheet, ['gutter' => 2])],
] as $patch) {
    rejects(fn () => SpriteSheet::input(array_replace($args, $patch)));
}
$guided = array_replace($args, ['sprite_sheet' => array_merge($sheet, ['guide' => 'cells']),'references' => array_fill(0, 8, 'a')]);
check(SpriteSheet::input($guided)['sprite_sheet']['guide'] === 'cells');
check(SpriteSheet::input(array_replace($args, ['sprite_sheet' => array_merge($sheet, ['guide' => 'character']),'references' => ['a']]))['sprite_sheet']['guide'] === 'character');
rejects(fn () => SpriteSheet::input(array_replace($guided, ['references' => ['a']])));
$ids = range(1, 8);
SpriteSheet::verifyCount($sheet, $ids);
rejects(fn () => SpriteSheet::verifyCount($sheet, [1]));
rejects(fn () => SpriteSheet::verifyCount($sheet, array_fill(0, 8, 1)));
SpriteSheet::verifyFrame(['tags' => ['sheet-frame-01','sprite-sheet']], 0);
rejects(fn () => SpriteSheet::verifyFrame(['tags' => ['sheet-frame-02']], 0));
rejects(fn () => SpriteSheet::verifyFrame(['tags' => ['sheet-frame-01','sheet-frame-02']], 0));
$property = new ReflectionMethod(App\Mcp\AuthorTools::class, 'property');
$rule = $property->invoke(null, 'sprite_sheet', 'request_asset_generation');
check(App\Mcp\Registry::valid($rule, $sheet));
check(!App\Mcp\Registry::valid($rule, $sheet + ['arbitrary' => 'workflow']));
check(!App\Mcp\Registry::valid($rule, array_replace($sheet, ['guide' => 'unverified'])));
echo "Sprite-sheet typed contract, budget, roles, reference counts, frame order: OK\n";
