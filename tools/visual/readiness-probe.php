<?php

declare(strict_types=1);

use App\Authoring\VisualReadiness;

require __DIR__.'/../../backend/src/Authoring/StoryCanon.php';
require __DIR__.'/../../backend/src/Authoring/VisualReadiness.php';
$paths = static fn (array $defs): array => array_column(VisualReadiness::check($defs), 'path');
$event = static fn (string $type, array $config): array => ['type' => $type, 'config' => $config];
$wrap = static fn (array $events): array => ['mission' => ['test' => ['events' => $events]]];
$cases = [
    ['text and geometry stay valid', $wrap([$event('multiple_choice', ['presentation' => 'labels', 'options' => [['label' => '4']]]), $event('text_input', ['input_type' => 'text']), $event('light_sequence', ['mode' => 'repeat', 'signals' => [['shape' => 'circle']]]), $event('compose', [])]), []],
    ['scene sorting missing container', $wrap([$event('sorting', ['presentation' => 'scene', 'categories' => [['image' => 'sign.webp']], 'items' => [['image' => 'apple.png']]])]), ['/mission/test/events/0/config/categories/0/container_image']],
    ['scene MC dynamic binding not missing', $wrap([$event('multiple_choice', ['presentation' => 'scene', 'options' => [['image' => ['$bind' => '${item.image}']], ['label' => 'A']]])]), ['/mission/test/events/0/config/options/1/image']],
    ['real raster preset and instrument', $wrap([$event('text_input', ['input_type' => 'number', 'ui_skin' => ['preset' => 'wood']]), $event('light_sequence', ['mode' => 'count_taps', 'instrument_background' => 'drum.webp', 'signals' => [['shape' => 'circle']]])]), []],
    ['bare count pad warning', $wrap([$event('light_sequence', ['mode' => 'count_taps', 'signals' => [['shape' => 'circle']]])]), ['/mission/test/events/0/config/signals/0/image']],
    ['bare numeric keycaps', $wrap([$event('text_input', ['input_type' => 'number', 'ui_skin' => ['frame_asset_id' => 'frame.png']])]), ['/mission/test/events/0/config/ui_skin/keycaps']],
    ['world skin satisfies inherited number controls', $wrap([$event('text_input', ['input_type' => 'number']), $event('number_line', [])]) + ['world' => ['id' => ['look' => ['ui_art' => ['button_surface' => 'button.png', 'panel_frame' => 'panel.webp']]]]], []],
    ['platformer only used tile', $wrap([$event('platformer', ['level' => ['So'], 'look' => ['hero' => ['idle' => ['sprite' => 'hero.png']], 'layers' => [['background' => 'sky.jpg']]]])]), ['/mission/test/events/0/config/look/tiles/thread/prop']],
    ['registered tiled course and ramp sprite', ['world' => ['test' => ['single_game' => ['kind' => 'micro_rally', 'config' => ['background_mode' => 'course', 'background_base_tiles' => [['asset_id' => 'tile.webp']], 'vehicles' => [['race_sprite' => 'car.webp']], 'ramps' => [['sprite' => 'ramp.webp']]]]]]], []],
    ['reference pool and generated template', ['mission' => ['test' => ['events' => [$event('sorting', ['ref' => 'r'])]]], 'sorting' => ['r' => ['variants' => ['a' => ['pool' => [['presentation' => 'scene', 'categories' => [['image' => 'marker.png']]]]], 'b' => ['generated' => ['template' => ['presentation' => 'scene', 'items' => [['label' => 'A']]]]]]]]], ['/sorting/r/variants/a/pool/0/categories/0/container_image', '/sorting/r/variants/b/generated/template/items/0/image']],
    ['storybook svg and real photo', $wrap([$event('storybook', ['pages' => [['illustration' => 'scene.svg'], ['illustration' => 'scene.webp']]])]), ['/mission/test/events/0/config/pages/0/illustration']],
    ['real mix art from world kit', $wrap([$event('creative', ['mode' => 'mix'])]) + ['world' => ['id' => ['look' => ['ui_art' => ['mix_vessel' => 'vessel.png']]]]], []],
];
foreach ($cases as [$name, $defs, $expected]) {
    if ($paths($defs) !== $expected) {
        fwrite(STDERR, $name.' failed: '.json_encode($paths($defs)).PHP_EOL);
        exit(1);
    }
}
echo count($cases)." advisory visual readiness probes passed\n";
