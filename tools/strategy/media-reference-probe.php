<?php
declare(strict_types=1);
spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($path)) { require $path; }
    }
});
$config = json_decode(file_get_contents(__DIR__ . '/terrain-example4.json'), true, flags: JSON_THROW_ON_ERROR);
$config['buildings'][0]['sprite_asset_id'] = 'keep.webp';
$config['resources'][0]['icon_asset_id'] = 'money.webp';
$mission = ['background'=>'stage.webp','events'=>[['type'=>'strategy_simulation','config'=>$config]]];
$actual = iterator_to_array(App\Authoring\DraftValidator::media($mission,'','mission'),false);
if ($actual !== [['/background','stage.webp','background'],['/events/0/config/resources/0/icon_asset_id','money.webp','achievement'],['/events/0/config/buildings/0/sprite_asset_id','keep.webp','sprite']]) {
    throw new RuntimeException(json_encode($actual, JSON_THROW_ON_ERROR));
}
$world = ['cover'=>'cover.webp','maps'=>[['id'=>'a','tiles'=>[['background'=>'map.webp']]]]];
if (iterator_to_array(App\Authoring\DraftValidator::media($world, '', 'world'),false) !== [['/cover','cover.webp','cover'],['/maps/0/tiles/0/background','map.webp','map']]) {
    throw new RuntimeException('actual cover lost');
}
echo "PASS numeric terrain cover is not a media ID; real world cover and map still referenced.\n";
$art = [
    'events' => [
        ['type' => 'strategy_simulation', 'config' => [
            'control_art' => ['bezel' => 'ring.webp', 'action' => 'button.png'],
            'units' => [['sprite_animation' => ['frame_ticks' => 3, 'run' => ['left' => ['run1.webp', 'run2.webp']], 'idle' => ['right' => ['idle.png']]]]],
        ]],
        ['type' => 'runner', 'config' => [
            'road_texture' => ['texture_asset_id' => 'road.webp', 'meters' => 4],
            'side_texture' => ['texture_asset_id' => 'garden.webp', 'meters' => 5, 'role' => 'background'],
            'player_animation' => ['slide' => [['sprite' => 'slide.webp'], ['sprite' => 'slide2.png', 'mirror_x' => true]]],
        ]],
        ['type' => 'squad_battle', 'config' => [
            'heroes' => [['abilities' => [['sprite_asset_id' => 'magic.webp']]]],
        ]],
    ],
];
$expected = [
    ['/events/0/config/control_art/bezel', 'ring.webp', 'sprite'],
    ['/events/0/config/control_art/action', 'button.png', 'sprite'],
    ['/events/0/config/units/0/sprite_animation/run/left/0', 'run1.webp', 'sprite'],
    ['/events/0/config/units/0/sprite_animation/run/left/1', 'run2.webp', 'sprite'],
    ['/events/0/config/units/0/sprite_animation/idle/right/0', 'idle.png', 'sprite'],
    ['/events/1/config/road_texture/texture_asset_id', 'road.webp', 'texture'],
    ['/events/1/config/side_texture/texture_asset_id', 'garden.webp', 'background'],
    ['/events/1/config/player_animation/slide/0/sprite', 'slide.webp', 'sprite'],
    ['/events/1/config/player_animation/slide/1/sprite', 'slide2.png', 'sprite'],
    ['/events/2/config/heroes/0/abilities/0/sprite_asset_id', 'magic.webp', 'sprite'],
];
$actual = iterator_to_array(App\Authoring\DraftValidator::media($art, '', 'mission'), false);
if ($actual !== $expected) {
    throw new RuntimeException(json_encode($actual, JSON_THROW_ON_ERROR));
}
echo "PASS configurable HUD, directional frame arrays, runner materials and squad ability media roles.\n";
