<?php
spl_autoload_register(function(string $class):void {
 if(!str_starts_with($class,'App\\'))return;
 $path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
 if(is_file($path))require $path;
});
use App\Mcp\ContentSchemaCatalog;
use App\Authoring\DefinitionSchema;
use App\Authoring\StrategyRules;
use App\Authoring\DraftError;
use App\Validators\SavegameValidator;
use App\Exceptions\ApiException;
$guide=ContentSchemaCatalog::guide('strategy_simulation',2);
$mission=json_decode(json_encode($guide['mechanic']['examples']->scenario_lab->operations[0]->definition),true);
$config=&$mission['events'][0]['config'];
$config=json_decode(file_get_contents(__DIR__.'/scenario-fixture.json'),true);
$config['scenario']['triggers'][]=['id'=>'wave','at'=>2,'max'=>2,'repeat'=>5,'action'=>['kind'=>'reinforce','type'=>'drifter','side'=>'enemy','at'=>['x'=>3,'y'=>2],'label'=>'Welle']];
$config['scenario']['goals'][]=['id'=>'waves','label'=>'Wellen','kind'=>'waves_resolved','triggers'=>['wave'],'amount'=>2];
$config['scenario']['goals'][]=['id'=>'arrive','label'=>'Ziel','kind'=>'arrive','entity'=>'hero','area'=>['x'=>3,'y'=>3,'width'=>1,'height'=>1]];
$config['scenario']['goals'][]=['id'=>'deadline','label'=>'Frist','kind'=>'deadline','item'=>'arrive','end_tick'=>20];
$config['scenario']['goals'][]=['id'=>'score','label'=>'Punkte','kind'=>'score','items'=>[['goal'=>'deadline','points'=>3],['goal'=>'waves','points'=>2]],'amount'=>5];
DefinitionSchema::check('mission',$mission,'/mission',2);StrategyRules::check($config,'/config');
$invalid=$config;$invalid['scenario']['goals'][6]['amount']=3;
try{StrategyRules::check($invalid,'/config');throw new Exception('invalid threshold accepted');}catch(DraftError $e){}
$config=json_decode(file_get_contents(__DIR__.'/logistics-fixture.json'),true);
$config['logistics']['track_production']=true;
$config['scenario']=['goals'=>[['id'=>'window','label'=>'Fenster','kind'=>'production_window','site'=>'field','resource'=>'grain','start_tick'=>41,'end_tick'=>100,'amount'=>8]],'win'=>'window'];
DefinitionSchema::check('mission',$mission,'/mission',2);StrategyRules::check($config,'/config');
$invalid=$config;$invalid['scenario']['goals'][0]['end_tick']=20;
try{StrategyRules::check($invalid,'/config');throw new Exception('invalid window accepted');}catch(DraftError $e){}
$r=new ReflectionClass(SavegameValidator::class);$validator=$r->newInstanceWithoutConstructor();$method=$r->getMethod('strategyCheckpoint');
foreach(['/tmp/mission-goal-save.json','/tmp/mission-window-save.json'] as $f)$method->invoke($validator,file_get_contents($f));
$bad=json_decode(file_get_contents('/tmp/mission-goal-save.json'),true);$bad['scenario']['spawned']['wave'][1]=$bad['scenario']['spawned']['wave'][0];
try{$method->invoke($validator,json_encode($bad));throw new Exception('duplicate accepted');}catch(ApiException $e){}
$bad=json_decode(file_get_contents('/tmp/mission-window-save.json'),true);$bad['scenario']['productionBaseline']['window']=-1;
try{$method->invoke($validator,json_encode($bad));throw new Exception('negative baseline accepted');}catch(ApiException $e){}
echo "PASS v2 MCP guide schema, semantic invalid wave count and interval, PHP checkpoints/negative/duplicate rejected.\n";
