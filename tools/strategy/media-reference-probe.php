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
$mission = ['background'=>'stage.webp','events'=>[['type'=>'strategy_simulation','config'=>$config]]];
$actual = iterator_to_array(App\Authoring\DraftValidator::media($mission,'','mission'),false);
if ($actual !== [['/background','stage.webp','background'],['/events/0/config/buildings/0/sprite_asset_id','keep.webp','sprite']]) {
    throw new RuntimeException(json_encode($actual, JSON_THROW_ON_ERROR));
}
$world = ['cover'=>'cover.webp','maps'=>[['id'=>'a','tiles'=>[['background'=>'map.webp']]]]];
if (iterator_to_array(App\Authoring\DraftValidator::media($world, '', 'world'),false) !== [['/cover','cover.webp','cover'],['/maps/0/tiles/0/background','map.webp','map']]) {
    throw new RuntimeException('actual cover lost');
}
echo "PASS numeric terrain cover is not a media ID; real world cover and map still referenced.\n";
