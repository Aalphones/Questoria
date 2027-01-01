<?php

declare(strict_types=1);

use App\Authoring\CreativeRules;
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Authoring\InteractionRules;
use App\Mcp\ContentSchemaCatalog;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2).'/backend/src/'.str_replace('\\', '/', substr($class, 4)).'.php';
        if (is_file($path)) {
            require $path;
        }
    }
});
function check(bool $ok, string $message): void
{
    if (!$ok) {
        throw new RuntimeException($message);
    }
}
function rejects(callable $run): void
{
    try {
        $run();
    } catch (DraftError) {
        return;
    }
    throw new RuntimeException('Invalid fixture accepted');
}

$schema = ContentSchemaCatalog::guide('creative', 2)['schema']->{'$defs'};
$art = ['palette'=>'0ea6348ab49d43e2ba28992e6dc31026.png','dab'=>'2fc24539fb0540b8bd4a7c49f2f47d0c.png','brush'=>'61d30d3c34474ef591a230a32be4b04e.png','erase'=>'7bb57bdaf26b420aa6d2be9a2c5bd4a8.png','undo'=>'3d9bd0da4dfa4ad7a81948d8c6b0f501.png',
    'aspect'=>576/691,'positions'=>[[.179,.301],[.701,.129],[.872,.352],[.483,.493],[.155,.575],[.835,.615],[.312,.808],[.653,.838]]];
$paint = ['id'=>'turm_malerin','mode'=>'free','question'=>'Male, was dir gefällt!','palette'=>[['id'=>'gold','label'=>'Gold','hex'=>'#F4C04B']], 'background'=>'4aa7a60fbecc483497420011bde9e239.webp','frames'=>1,'layers'=>2,'painting_art'=>$art];
DefinitionSchema::validate($schema,'creative_config',$paint,'/config');
CreativeRules::creative($paint,'/config');
$media=iterator_to_array(DraftValidator::media(['events'=>[['type'=>'creative','config'=>$paint]]],'/mission/p','mission'),false);
check(count(array_filter($media,static fn ($r)=>$r[2]==='sprite'))===5,'Five actual painting sprites protected');
$bad=$paint;$bad['painting_art']['positions']=[[.2,.2],[.21,.21]];
rejects(static fn()=>CreativeRules::creative($bad,'/config'));
$bad=$paint;$bad['painting_art']['surprise']='not permitted';
rejects(static fn()=>DefinitionSchema::validate($schema,'creative_config',$bad,'/config'));
$legacy=$paint;unset($legacy['painting_art']);
DefinitionSchema::validate($schema,'creative_config',$legacy,'/config');
CreativeRules::creative($legacy,'/config');

$schema = ContentSchemaCatalog::guide('interaction_scene', 2)['schema']->{'$defs'};
$cells=[0,2,4,7,9,11,13,15,20,22,25,28,30,33,35];
$scene=['mode'=>'process','scored'=>true,'start_scene'=>'zimmer','scenes'=>[['id'=>'zimmer','label'=>'Turmzimmer','background'=>'9fae8d83ccce4f4d99bad76519ebdc68.webp','aspect'=>1.5,'layers'=>[]]],
 'tools'=>[['id'=>'schwamm','label'=>'Schwamm','sprite'=>'d04ee91267134f28ab2981de2dbd85b3.png','home'=>['scene'=>'zimmer','x'=>.25,'y'=>.49,'width'=>.12,'height'=>.18]]],'variables'=>[],
 'actions'=>[['id'=>'boden','scene'=>'zimmer','label'=>'Boden','prompt'=>'Wisch den Boden sauber.','audio_path'=>'e2e30e26f03b41a4bc329ffd2f3c08bc.mp3','tool'=>'schwamm','zone'=>['x'=>.39,'y'=>.7,'width'=>.57,'height'=>.26],'gesture'=>'stroke','effect'=>'clean','goal'=>count($cells),'mask'=>['sprite'=>'1ec83d78e4ac4ad29fa21f0b5bade340.png','cells'=>$cells]]],'help'=>'on_request','allow_skip'=>false];
DefinitionSchema::validate($schema,'interaction_scene_config',$scene,'/config');
InteractionRules::config($scene,'/config');
$refs=iterator_to_array(DraftValidator::media(['events'=>[['type'=>'interaction_scene','config'=>$scene]]],'/mission/p','mission'),false);
check(count(array_filter($refs,static fn($r)=>$r[2]==='sprite'))===2,'Exact mask and sponge sprite refs');
check(count(iterator_to_array(InteractionRules::sparseMasks($scene,'/config'),false))===1,'Only authored sparse mask checked');
foreach ([['goal',2],['gesture','tap']] as [$key,$val]) {
    $bad=$scene;$bad['actions'][0][$key]=$val;
    rejects(static fn()=>InteractionRules::config($bad,'/config'));
}
$bad=$scene;$bad['actions'][0]['mask']['cells']=[0,0];
rejects(static fn()=>InteractionRules::config($bad,'/config'));
$bad=$scene;$bad['tools'][0]['home']['x']=.98;
rejects(static fn()=>InteractionRules::config($bad,'/config'));

$im=imagecreatetruecolor(120,120);
imagealphablending($im,false);
imagesavealpha($im,true);
$clear=imagecolorallocatealpha($im,0,0,0,127);
$earth=imagecolorallocatealpha($im,123,83,47,0);
imagefill($im,0,0,$clear);
imagefilledellipse($im,10,10,10,8,$earth);
imagefilledellipse($im,50,30,10,8,$earth); // cell 8
ob_start();imagepng($im);$bytes=ob_get_clean();
InteractionRules::validateMaskCells($bytes,[0,8],'/mask/cells');
rejects(static fn()=>InteractionRules::validateMaskCells($bytes,[0],'/mask/cells'));
rejects(static fn()=>InteractionRules::validateMaskCells($bytes,[0,8,9],'/mask/cells'));
imagefilledellipse($im,20,10,12,8,$earth); // seam crossing
ob_start();imagepng($im);$bad=ob_get_clean();
rejects(static fn()=>InteractionRules::validateMaskCells($bad,[0,1,8],'/mask/cells'));
if (isset($argv[1])) {
    InteractionRules::validateMaskCells(file_get_contents($argv[1]),$cells,'/real_floor/cells');
    echo "Real stored Rap footprint mask 15 occupied cells PASS.\n";
}
echo "PASS old/new art, exact sprite roles, tool home bounds, sparse mask schema/goal and canonical alpha occupancy/seam guards.\n";
