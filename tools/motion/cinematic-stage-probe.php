<?php

declare(strict_types=1);
spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = dirname(__DIR__, 2).'/backend/src/'.str_replace('\\', '/', substr($class, 4)).'.php';
        if (is_file($file)) require $file;
    }
});
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Authoring\VariantRules;
use App\Authoring\MotionRules;
function check(bool $valid, string $label): void { if (!$valid) throw new RuntimeException($label); }
function reject(callable $fn): void { try {$fn();} catch (DraftError) {return;} throw new RuntimeException('Invalid stage accepted'); }
$config=json_decode(file_get_contents(__DIR__.'/cinematic-stage-fixture.json'), true, flags:JSON_THROW_ON_ERROR);
function mission(array $c):array {return ['episode_id'=>'probe','active_map_id'=>'dock','node_id'=>'start','background'=>'background.png','events'=>[['type'=>'storybook','config'=>$c]]];}
function valid(array $c):void {DefinitionSchema::check('mission', mission($c), '/mission', 2);VariantRules::config('storybook',$c,'/config');}
valid($config);
$film=$config;$film['playback']='cutscene';valid($film);
$film['auto']=false;reject(static fn()=>valid($film));
$film['auto']=true;$film['presentation']='book';reject(static fn()=>valid($film));
$saveValidator=new \App\Validators\SavegameValidator();
$checkRelease=new ReflectionMethod($saveValidator,'release');
$checkCursor=static fn(array $interaction)=>$checkRelease->invoke($saveValidator,['worldProgress'=>['version'=>5,'releaseId'=>'lab-release'],'run'=>['cursor'=>['interaction'=>$interaction]]],5);
foreach ([['pageIndex'=>0,'segmentIndex'=>1,'stageResume'=>0],['pageIndex'=>1,'segmentIndex'=>1,'stageResume'=>8456],['pageIndex'=>1,'segmentIndex'=>0],['pageIndex'=>59,'segmentIndex'=>31,'stageResume'=>120000]] as $cursor)check($checkCursor($cursor)==='lab-release','valid story cursor');
foreach ([['stageResume'=>0],['pageIndex'=>0,'stageResume'=>0],['pageIndex'=>0,'segmentIndex'=>0,'stageResume'=>-1],['pageIndex'=>0,'segmentIndex'=>0,'stageResume'=>120001],['pageIndex'=>0,'segmentIndex'=>0,'stageResume'=>1.5],['pageIndex'=>0,'segmentIndex'=>0,'stageResume'=>'1000'],['pageIndex'=>60,'segmentIndex'=>0,'stageResume'=>0],['pageIndex'=>0,'segmentIndex'=>32,'stageResume'=>0],['pageIndex'=>0,'segmentIndex'=>0,'stageResume'=>0,'matched'=>[1]]] as $cursor) {
    try {$checkCursor($cursor);throw new RuntimeException('Invalid story resume accepted');} catch (\App\Exceptions\ApiException) {}
}
$refs=iterator_to_array(DraftValidator::media(mission($config),'/mission','mission'),false);
$roles=[];foreach($refs as [$pointer,$id,$role])$roles[$id]=$role;
foreach(['sky.webp'=>'background','hero.png'=>'sprite','hero_walk.png'=>'sprite','hero_wave.png'=>'sprite','mountains.png'=>'sprite','plane.png'=>'sprite','second.wav'=>'sfx','line.wav'=>'voice','landscape.png'=>'illustration'] as $id=>$role)check(($roles[$id]??null)===$role,"incorrect reference role: $id");
$objects=['world'=>['w'=>['theme_id'=>'w']],'mission'=>['m'=>mission($config)]];MotionRules::catalog($objects,'w');
$bad=$objects;$bad['mission']['m']['events'][0]['config']['pages'][0]['stage']['objects'][2]['motion_id']='motion_'.str_repeat('f',32);reject(static fn()=>MotionRules::catalog($bad,'w'));
$invalid=$config;$invalid['presentation']='book';reject(static fn()=>valid($invalid));
$invalid=$config;$invalid['pages'][0]['stage']['objects'][]=$invalid['pages'][0]['stage']['objects'][0];reject(static fn()=>valid($invalid));
$invalid=$config;$invalid['pages'][0]['stage']['objects'][0]['keys'][1]['at_ms']=1000;reject(static fn()=>valid($invalid));
$invalid=$config;$invalid['pages'][0]['stage']['objects'][0]['keys'][0]['script']='alert(1)';reject(static fn()=>valid($invalid));
$invalid=$config;$invalid['pages'][0]['stage']['objects'][0]['keys'][0]['sprite']='https://invalid/img.png';reject(static fn()=>valid($invalid));
$invalid=$config;$invalid['pages'][0]['stage']['objects'][0]['frames'][0]['sprite']='x.svg';reject(static fn()=>valid($invalid));
$invalid=$config;$invalid['pages'][0]['stage']['cues'][0]['at_ms']=5900;reject(static fn()=>valid($invalid));
$invalid=$config;$invalid['pages'][0]['segments'][0]['at_ms']=3000;reject(static fn()=>valid($invalid));
$old=$config;unset($old['pages'][0]['stage']);foreach($old['pages'][0]['segments'] as &$segment)unset($segment['at_ms']);unset($segment);$old['presentation']='book';valid($old);
echo "PASS actual mission schema, role extraction from nested stage, missing motion ref, bounded ordered timeline, unsafe data and legacy.\n";
