<?php
declare(strict_types=1);
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\VariantRules;
use App\Mcp\ContentSchemaCatalog;
use App\Validators\SavegameValidator;
use App\Exceptions\ApiException;
spl_autoload_register(static function (string $class):void {
 if(str_starts_with($class,'App\\')){$file=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';if(is_file($file))require $file;}
});
$guide=ContentSchemaCatalog::guide('strategy_simulation',2);
if(!($guide['ok']??false)||!isset($guide['mechanic']['examples']->factions_lab))throw new RuntimeException('faction guide missing');
$defs=$guide['schema']->{'$defs'};
$check=static function(array $c)use($defs):void{DefinitionSchema::validate($defs,'event',['type'=>'strategy_simulation','config'=>$c],'/event');VariantRules::check('strategy_simulation',$c,'/event/config',2);};
foreach(['fixture','opponent-fixture','opponent-local-fixture','faction-4-fixture','faction-8-fixture','faction-local-fixture'] as $name)$check(json_decode(file_get_contents(__DIR__.'/'.$name.'.json'),true,flags:JSON_THROW_ON_ERROR));
$check(json_decode(file_get_contents('/tmp/questoria-faction-research-config.json'),true,flags:JSON_THROW_ON_ERROR));
$check(json_decode(file_get_contents('/tmp/questoria-faction-terrain-config.json'),true,flags:JSON_THROW_ON_ERROR));
$check(json_decode(file_get_contents('/tmp/questoria-faction-round-config.json'),true,flags:JSON_THROW_ON_ERROR));
$c=json_decode(file_get_contents(__DIR__.'/faction-4-fixture.json'),true,flags:JSON_THROW_ON_ERROR);
$reject=static function(array $bad)use($check):void{try{$check($bad);}catch(DraftError){return;}throw new RuntimeException('Invalid faction authoring accepted');};
$bad=$c;$bad['factions']['parties'][1]['side']='player';$reject($bad);
$bad=$c;$bad['starting_units'][1]['side']='ai7';$reject($bad);
$bad=$c;$bad['factions']['parties'][1]['profile']['initial'][0]['amount']=10000;$reject($bad);
$bad=$c;$bad['factions']['relations'][]=['a'=>'ai2','b'=>'enemy','relation'=>'allied'];$reject($bad);
$validator=(new ReflectionClass(SavegameValidator::class))->newInstanceWithoutConstructor();$method=new ReflectionMethod(SavegameValidator::class,'strategyCheckpoint');
foreach(['4','8','research','local','terrain','round'] as $n)$method->invoke($validator,file_get_contents('/tmp/questoria-faction-'.$n.'-checkpoint.json'));
$raw=json_decode(file_get_contents('/tmp/questoria-faction-4-checkpoint.json'),true,flags:JSON_THROW_ON_ERROR);
$bad=$raw;$bad['factions']['bots']['ai2']['resources']['supply']=-1;
$bad2=$raw;$bad2['troops'][0]['side']='ai7';
$bad3=$raw;unset($bad3['factions']['relations']['ai2:enemy']);
foreach([$bad,$bad2,$bad3] as $v){try{$method->invoke($validator,json_encode($v,JSON_THROW_ON_ERROR));}catch(ApiException){continue;}throw new RuntimeException('Invalid faction save accepted');}
echo "Faction PHP schema, guide, independent research, saves and tamper guards passed\n";
