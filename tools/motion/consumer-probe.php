<?php
declare(strict_types=1);
spl_autoload_register(static function (string $class): void {
 if(str_starts_with($class,'App\\')){$path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';if(is_file($path))require $path;}
});
use App\Authoring\InteractionRules;
use App\Authoring\MotionRules;
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
function reject(callable $fn):void {try{$fn();}catch(DraftError){return;}throw new RuntimeException('Invalid motion accepted');}
$mechanics=json_decode(file_get_contents(dirname(__DIR__,2).'/data/_authoring/schemas/v2/mechanics.json'),true,flags:JSON_THROW_ON_ERROR)['mechanics'];
$interaction=$mechanics['interaction_scene']['examples']['waschanlage']['operations'][0]['definition'];
$reward=$mechanics['reward']['examples']['minimal']['operations'][0]['definition'];
InteractionRules::config($interaction['events'][0]['config'],'/interaction');
DefinitionSchema::check('mission',$interaction,'/interaction',2);
DefinitionSchema::check('mission',$reward,'/reward',2);
$objects=['world'=>['w'=>['theme_id'=>'w']],'mission'=>['m'=>$interaction,'r'=>$reward]];
MotionRules::catalog($objects,'w');
$invalid=$objects;$invalid['mission']['m']['events'][0]['config']['actions'][0]['motion_id']='motion_'.str_repeat('f',32);reject(static fn()=>MotionRules::catalog($invalid,'w'));
$invalid=$objects;$invalid['mission']['r']['events'][0]['config']['motion_id']='motion_'.str_repeat('f',32);reject(static fn()=>MotionRules::catalog($invalid,'w'));
$invalid=$interaction['events'][0]['config'];$invalid['scenes'][0]['layers'][0]['motion_id']='builtin_float';reject(static fn()=>InteractionRules::config($invalid,'/interaction'));
echo "PASS: real mission schemas, shared built-in references, missing recipe rejection and interactive surface protection.\n";
