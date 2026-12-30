<?php

declare(strict_types=1);
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\VariantRules;
use App\Mcp\ContentSchemaCatalog;
use App\Validators\SavegameValidator;
use App\Exceptions\ApiException;
spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($file)) { require $file; }
    }
});

$guide=ContentSchemaCatalog::guide('strategy_simulation',2);
if (!($guide['ok'] ?? false) || !isset($guide['mechanic']['examples']->tactics_lab)) { throw new RuntimeException('tactics_lab missing'); }
$defs=$guide['schema']->{'$defs'};
$check=static function(array $c) use($defs):void {DefinitionSchema::validate($defs,'event',['type'=>'strategy_simulation','config'=>$c],'/event');VariantRules::check('strategy_simulation',$c,'/event/config',2);};
$c=json_decode(file_get_contents(__DIR__.'/tactics-fixture.json'),true,flags:JSON_THROW_ON_ERROR);$check($c);
foreach(['fixture','civic-fixture','logistics-fixture','research-fixture','economy-fixture','opponent-fixture','opponent-local-fixture'] as $name){$check(json_decode(file_get_contents(__DIR__.'/'. $name .'.json'),true,flags:JSON_THROW_ON_ERROR));}
$reject=static function(array $x) use($check):void{try{$check($x);}catch(DraftError){return;}throw new RuntimeException('Bad tactics accepted');};
$bad=$c;$bad['tactics']['safe_points'][]=$bad['tactics']['safe_points'][0];$reject($bad);
$bad=$c;$bad['tactics']['safe_points'][0]['x']=99;$reject($bad);
$large=$c;$large['scale']='large';$check($large);$bad=$large;$bad['operations']=[];$reject($bad);
$bad=$c;$bad['tactics']['replan_ticks']=-1;$reject($bad);
$validator=(new ReflectionClass(SavegameValidator::class))->newInstanceWithoutConstructor();$method=new ReflectionMethod(SavegameValidator::class,'strategyCheckpoint');
foreach(['/tmp/questoria-tactics-checkpoint.json','/tmp/questoria-tactics-ai-checkpoint.json','/tmp/questoria-opponent-local-checkpoint.json'] as $file){$method->invoke($validator,file_get_contents($file));}
$raw=json_decode(file_get_contents('/tmp/questoria-tactics-checkpoint.json'),true,flags:JSON_THROW_ON_ERROR);
$bad=$raw;$bad['tactics']['orders']['ghost']=['kind'=>'hold','anchor'=>['x'=>1,'y'=>1],'status'=>'holding','nextPlan'=>0];
$bad2=$raw;foreach($bad2['history'] as &$cmd){if($cmd['kind']==='stance'){$cmd['stance']='invalid';break;}}unset($cmd);
foreach([$bad,$bad2] as $v){try{$method->invoke($validator,json_encode($v,JSON_THROW_ON_ERROR));}catch(ApiException){continue;}throw new RuntimeException('Bad tactics save accepted');}
echo "Tactics PHP schema/MCP/save checks passed\n";
