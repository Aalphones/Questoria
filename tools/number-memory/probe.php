<?php
declare(strict_types=1);
spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $p = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\','/',substr($class,4)) . '.php';
        if (is_file($p)) { require $p; }
    }
});
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Authoring\VariantRules;
use App\Authoring\RoundRules;
use App\Authoring\NumberMemoryRules;
use App\Authoring\DataFlow;
use App\Validators\SavegameValidator;
use App\Exceptions\ApiException;
$cfg = json_decode(file_get_contents(__DIR__ . '/pilot.json'), true, 512, JSON_THROW_ON_ERROR);
$legacy = json_decode(file_get_contents(__DIR__.'/legacy-release.json'),true,512,JSON_THROW_ON_ERROR)['config'];
$catalog = json_decode(file_get_contents(__DIR__.'/../../data/_authoring/schemas/v2/mechanics.json'),true,512,JSON_THROW_ON_ERROR);
$mission = $catalog['mechanics']['memory']['examples']['minimal']['operations'][0]['definition'];
foreach ([$cfg,$legacy] as $c) {
    $mission['events'][0]['config'] = $c;
    DefinitionSchema::check('mission',$mission,'/mission',2);
    VariantRules::config('memory',$c,'/config');
}
if (RoundRules::isScored(['type'=>'memory','config'=>$cfg],[]) || !RoundRules::isScored(['type'=>'memory','config'=>$legacy],[])) {
    throw new RuntimeException('number memory scoring classification');
}
$media = iterator_to_array(DraftValidator::media($cfg,'/config','mission'),false);
foreach ($cfg['number_groups']['finger_assets'] as $i=>$sprite) {
    if (!in_array(["/config/number_groups/finger_assets/$i",$sprite,'sprite'],$media,true)) { throw new RuntimeException('hand media role'); }
}
foreach (['quantity_asset_id','card_back_asset_id','card_face_asset_id'] as $field) {
    if (!in_array(["/config/number_groups/$field",$cfg['number_groups'][$field],'sprite'],$media,true)) { throw new RuntimeException('number media role'); }
}
$bad = [$cfg,$cfg,$cfg,$cfg,$cfg,$cfg];
$bad[0]['pairs']=$legacy['pairs'];$bad[1]['number_groups']['values']=[1,1,3];$bad[2]['number_groups']['forms']=['digit','digit'];
$bad[3]['number_groups']['finger_assets']=['a.png'];$bad[4]['number_groups']['values']=[1,2,21];$bad[5]['number_groups']['card_back_asset_id']='fake.svg';
foreach ($bad as $invalid) {
    try {
        $mission['events'][0]['config']=$invalid;
        DefinitionSchema::check('mission',$mission,'/mission',2);
        VariantRules::config('memory',$invalid,'/config');
        throw new RuntimeException('invalid authoring accepted');
    } catch (DraftError) {}
}
// Same existing numeric data_pool/generate wiring used by other events.
$generated=$cfg;$generated['number_groups']['values']=['$bind'=>'${round.numbers}'];
$generate=['type'=>'generate','config'=>['mode'=>'shuffle','count'=>3,'sources'=>[['pool'=>'number-pool']]],'outputs'=>[['scope'=>'round','name'=>'numbers','type'=>['type'=>'list','items'=>['type'=>'number'],'min_items'=>3]]]];
DataFlow::check(['/events/0'=>$generate,'/events/1'=>['type'=>'memory','config'=>$generated]],[],['number-pool']);
VariantRules::config('memory',$generated,'/config');
$invalidGenerate=$generate;$invalidGenerate['outputs'][0]['type']['items']['type']='text';
try {DataFlow::check(['/events/0'=>$invalidGenerate,'/events/1'=>['type'=>'memory','config'=>$generated]],[],['number-pool']);throw new RuntimeException('wrong generated type accepted');}catch(DraftError){}
$state=['version'=>1,'key'=>'13|2,5,8,10|digit,quantity,fingers','matched'=>[1],'seen'=>[0,1,2,3,4],'open'=>[3,4],'mistakes'=>1];
$validator = new SavegameValidator();
$release = new ReflectionMethod($validator,'release');
$validate=static fn(array $interaction)=>$release->invoke($validator,['worldProgress'=>['version'=>5,'releaseId'=>'lab-release'],'run'=>['cursor'=>['interaction'=>$interaction]]],5);
$raw=json_encode($state,JSON_THROW_ON_ERROR);
if (!NumberMemoryRules::validReplay($raw) || $validate(['memoryGroups'=>$raw])!=='lab-release' || $validate(['matched'=>[1],'seen'=>[0,1],'mistakes'=>0])!=='lab-release') {
    throw new RuntimeException('partial group or legacy save rejected');
}
foreach ([
array_replace($state,['open'=>[3,3]]),array_replace($state,['seen'=>[0,2,3,4]]),
array_replace($state,['open'=>[0]]),array_replace($state,['key'=>'13|2,2,8,10|digit,quantity,fingers']),
array_replace($state,['key'=>'13|2,5,8,10|digit,digit']),$state+['extra'=>true],
] as $invalid) {
    $raw=json_encode($invalid,JSON_THROW_ON_ERROR);
    if (NumberMemoryRules::validReplay($raw)) {throw new RuntimeException('invalid save accepted');}
    try {$validate(['memoryGroups'=>$raw]);throw new RuntimeException('invalid cursor accepted');} catch(ApiException) {}
}
echo "PASS Number Memory authoring, exact protected media references, generated numeric list, non-scoring and legacy classification, valid partial and invalid server replays.\n";
