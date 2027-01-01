<?php
declare(strict_types=1);
require __DIR__.'/../../backend/src/Authoring/DraftError.php';
require __DIR__.'/../../backend/src/Authoring/GridPuzzleRules.php';
use App\Authoring\GridPuzzleRules;
use App\Authoring\DraftError;
$d=json_decode(file_get_contents(__DIR__.'/../../data/_authoring/schemas/v2/mechanics.json'),true,512,JSON_THROW_ON_ERROR);
foreach($d['mechanics']['grid_puzzle']['examples'] as $name=>$example){$c=$example['operations'][0]['definition']['events'][0]['config'];GridPuzzleRules::check($c,'/grid');echo "Authoring $name PASS\n";}
$merge=$d['mechanics']['grid_puzzle']['examples']['merge']['operations'][0]['definition']['events'][0]['config'];$merge['recipes'][0]['inputs']=['five'];try{GridPuzzleRules::check($merge,'/grid');throw new RuntimeException('Invalid conservation accepted');}catch(DraftError $e){if($e->path!=='/grid/recipes/0')throw $e;}
$replay=static fn(array $moves):string=>json_encode(['version'=>1,'moves'=>$moves],JSON_THROW_ON_ERROR);
if(!GridPuzzleRules::validReplay($replay([['type'=>'slide','direction'=>'left'],['type'=>'swap','from'=>2,'to'=>3],['type'=>'place','slot'=>2,'at'=>99,'rotation'=>3],['type'=>'recipe','recipe'=>'bundle','input'=>[1,2],'output'=>[2]]])))throw new RuntimeException('Valid replay rejected');
foreach([[['type'=>'swap','from'=>-1,'to'=>3]],[['type'=>'place','slot'=>4,'at'=>0,'rotation'=>0]],[['type'=>'recipe','recipe'=>'bundle','input'=>[2,2],'output'=>[0]]],[['type'=>'slide','direction'=>'north']],array_fill(0,201,['type'=>'slide','direction'=>'left'])] as $moves)if(GridPuzzleRules::validReplay($replay($moves)))throw new RuntimeException('Invalid replay accepted');
echo "Grid PHP bounded replay, relational authoring and shared-value author check PASS\n";

$labels=$d['mechanics']['grid_puzzle']['examples']['slide']['operations'][0]['definition']['events'][0]['config'];
foreach ([['x'=>1.2], ['scale'=>.1], ['ink'=>'invisible']] as $invalid) {
    $bad=$labels;$bad['palette'][0]['label_layout']=$invalid;
    try {GridPuzzleRules::check($bad,'/grid');throw new RuntimeException('Invalid label layout accepted');} catch (DraftError $e) {if(!str_starts_with($e->path,'/grid/palette/label_layout'))throw $e;}
}
$bad=$labels;$bad['palette'][0]['show_label']=false;
try {GridPuzzleRules::check($bad,'/grid');throw new RuntimeException('Invisible label layout accepted');} catch (DraftError $e) {if($e->path!=='/grid/palette/label_layout')throw $e;}
echo "Grid PHP bounded dynamic label layout PASS\n";

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class,'App\\')) {
        $p=__DIR__.'/../../backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
        if(is_file($p))require $p;
    }
});
use App\Authoring\DefinitionSchema;
use App\Authoring\VariantRules;
use App\Authoring\DraftValidator;
use App\Authoring\RoundRules;
$pools=json_decode(file_get_contents(__DIR__.'/learning-pools-test-fixture.json'),true,512,JSON_THROW_ON_ERROR);
foreach($pools as $file){
    DefinitionSchema::check('grid_puzzle',$file,'/grid_pool',2);
    VariantRules::check('grid_puzzle',$file['variants']['start'],'/grid_pool/variants/start',2);
    $mission=['episode_id'=>'test','active_map_id'=>'map','node_id'=>'node','background'=>'bg.webp','events'=>[['type'=>'grid_puzzle','config'=>['ref'=>$file['event_id']]]]];
    DefinitionSchema::check('mission',$mission,'/mission',2);
    if(RoundRules::isScored($mission['events'][0],['grid_puzzle'=>[$file['event_id']=>$file]]))throw new RuntimeException('practice pool scored');
    foreach(DraftValidator::media($file,'/grid_pool','grid_puzzle') as [$path,$asset,$role])if(!in_array($role,['voice','sprite','background'],true))throw new RuntimeException('wrong media: '.$role);
    $bad=$file;$bad['variants']['start']['pool'][0]['assessment']=['recipe_id'=>'ziel','question'=>'Aufgabe?'];unset($bad['variants']['start']['pool'][0]['question'],$bad['variants']['start']['pool'][0]['question_audio_path']);
    try{DefinitionSchema::check('grid_puzzle',$bad,'/grid_pool',2);throw new RuntimeException('assessed grid pool allowed');}catch(DraftError){}
    $bad=$file;$bad['variants']['start']['pool'][0]['question']=' ';
    try{VariantRules::check('grid_puzzle',$bad['variants']['start'],'/grid_pool/variants/start',2);throw new RuntimeException('empty instruction accepted');}catch(DraftError){}
    $bad=$file;$bad['variants']['start']['pool'][0]['id']=$bad['variants']['start']['pool'][1]['id'];
    try{VariantRules::check('grid_puzzle',$bad['variants']['start'],'/grid_pool/variants/start',2);throw new RuntimeException('duplicate board IDs');}catch(DraftError){}
}
echo "PASS actual PHP unassessed grid reference pools, protected roles, legacy and assessed rejection.\n";
$practice=$pools['lexoria']['variants']['start']['pool'][0];unset($practice['question_audio_path']);
try {\App\Authoring\SpokenEverything::check(['mission'=>['test'=>['events'=>[['type'=>'grid_puzzle','config'=>$practice]]]]]);throw new RuntimeException('missing practice voice in all-spoken world accepted');} catch (DraftError) {}
$bad=$practice;unset($bad['question']);$bad['question_audio_path']='voice.mp3';
try{DefinitionSchema::check('mission',['episode_id'=>'test','active_map_id'=>'map','node_id'=>'node','background'=>'bg.webp','events'=>[['type'=>'grid_puzzle','config'=>$bad]]],'/mission',2);throw new RuntimeException('audio without visible instruction accepted');}catch(DraftError){}
echo "PASS spoken-world instruction requirement and missing-question audio guard.\n";
