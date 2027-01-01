<?php

declare(strict_types=1);

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Authoring\DressUpRules;
use App\Mcp\ContentSchemaCatalog;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
        if (is_file($path)) {
            require $path;
        }
    }
});

$schema = ContentSchemaCatalog::guide('dress_up',2);
$defs = $schema['schema']->{'$defs'};
$def = json_decode(file_get_contents(dirname(__DIR__, 2).'/data/_authoring/schemas/v2/mechanics.json'),true,flags:JSON_THROW_ON_ERROR);
$event = $def['mechanics']['dress_up']['examples']['minimal']['operations'][0]['definition']['events'][0];
DefinitionSchema::validate($defs,'event',$event,'/dress_up');
DressUpRules::check($event['config'],'/dress_up/config');
$old = $event;
foreach (['rest_frames','blink_frames','react_frames','frame_ms','motion_id'] as $field) {
    unset($old['config']['figure'][$field]);
}
unset($old['config']['wardrobe_background']);
DefinitionSchema::validate($defs,'event',$old,'/dress_up');
$live = json_decode(file_get_contents(__DIR__.'/dress-up-live-fixture.json'), true, flags: JSON_THROW_ON_ERROR);
$foreground = ['type' => 'dress_up', 'config' => $live['config']];
$foreground['config']['wardrobe_sprite'] = 'freigestellter-schrank.png';
DefinitionSchema::validate($defs, 'event', $foreground, '/dress_up');
DressUpRules::check($foreground['config'], '/dress_up/config');
$foregroundMedia = [];
foreach (DraftValidator::media($foreground, '/mission', 'mission') as [$path, $id, $role]) {
    $foregroundMedia[$id] = $role;
}
if (($foregroundMedia['freigestellter-schrank.png'] ?? null) !== 'sprite' || ($foregroundMedia[$live['config']['wardrobe_background']] ?? null) !== 'background') {
    throw new RuntimeException('Wardrobe sprite/legacy media role incorrectly typed.');
}
foreach (['', '../wardrobe.png', 'https://remote.test/wardrobe.png', 'wardrobe.mp3'] as $value) {
    $bad = $foreground;
    $bad['config']['wardrobe_sprite'] = $value;
    try {
        DefinitionSchema::validate($defs, 'event', $bad, '/dress_up');
        throw new RuntimeException('Invalid foreground wardrobe accepted.');
    } catch (DraftError) {}
}

foreach (['rest_frames'=>[], 'blink_frames'=>array_fill(0,13,'x.png'), 'frame_ms'=>10] as $field=>$value) {
    $bad=$event;$bad['config']['figure'][$field]=$value;
    try {
        DefinitionSchema::validate($defs,'event',$bad,'/dress_up');
        throw new RuntimeException('Unexpected valid configuration');
    } catch (DraftError) {}
}
$bad=$event;$bad['config']['items'][0]['preview_scale']=2;
try {
    DefinitionSchema::validate($defs,'event',$bad,'/dress_up');
    throw new RuntimeException('Invalid preview scale accepted');
} catch (DraftError) {}
$media=[];
foreach (DraftValidator::media($event,'/mission','mission') as [$path,$id,$role]) {
    $media[$id]=$role;
}
foreach (['figur.png'=>'sprite','figur-blick.png'=>'sprite','figur-blinzel.png'=>'sprite','figur-laecheln.png'=>'sprite','kleiderschrank.webp'=>'background'] as $id=>$role) {
    if (($media[$id]??null)!==$role) {
        throw new RuntimeException("Missing media role for ".$id);
    }
}
echo "PASS actual V2 DressUp schema, legacy config, authored frame bounds and release media references.\n";
