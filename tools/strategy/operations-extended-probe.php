<?php
declare(strict_types=1);
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\VariantRules;
use App\Mcp\ContentSchemaCatalog;
spl_autoload_register(static function(string $class):void{if(str_starts_with($class,'App\\')){$path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';if(is_file($path))require $path;}});
$defs=ContentSchemaCatalog::guide('strategy_simulation',2)['schema']->{'$defs'};
$check=static function(array $c) use($defs):void{DefinitionSchema::validate($defs,'event',['type'=>'strategy_simulation','config'=>$c],'/event');VariantRules::check('strategy_simulation',$c,'/event/config',2);};
foreach(['handover','branch','purchase','rail','calendar'] as $name){
    $c=json_decode(file_get_contents("/tmp/questoria-ops-$name-fixture.json"),true,flags:JSON_THROW_ON_ERROR);
    $check($c);$s=json_decode(file_get_contents("/tmp/questoria-ops-$name-save.json"),true,flags:JSON_THROW_ON_ERROR);
    if(!App\Validators\StrategyOperationsSave::valid($s['operations']))throw new RuntimeException("Invalid checkpoint $name");
    $bad=$s['operations'];if($name==='handover')$bad['handovers'][0]['incoming']=['other'];elseif($name==='branch'||$name==='purchase')$bad['branches']['autonorth']['spent']=-1;elseif($name==='rail')$bad['vehicles'][0]['segment']=999;else$bad['calendar'][0]['completedRuns'][0]['end']=-1;
    if(App\Validators\StrategyOperationsSave::valid($bad))throw new RuntimeException("Forged checkpoint $name");
}
$validator=(new ReflectionClass(App\Validators\SavegameValidator::class))->newInstanceWithoutConstructor();
$method=new ReflectionMethod($validator,'strategyCheckpoint');
foreach(['handover','branch-inflight','rail-inflight','calendar','purchase'] as $name)$method->invoke($validator,file_get_contents("/tmp/questoria-ops-$name-save.json"));
echo "Handover/branch/rail/calendar/purchase schema and full active/final checkpoints passed\n";
