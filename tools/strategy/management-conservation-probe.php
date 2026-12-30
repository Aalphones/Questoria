<?php
declare(strict_types=1);
spl_autoload_register(static function(string $class):void {
 $p=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';if(is_file($p))require $p;
});
use App\Authoring\DefinitionSchema;
use App\Authoring\StrategyRules;
use App\Authoring\DraftError;
use App\Validators\StrategyManagementSave;
$defs=json_decode(file_get_contents(dirname(__DIR__,2).'/data/_authoring/schemas/v2/content.schema.json'))->{'$defs'};
$examples=json_decode(file_get_contents(dirname(__DIR__,2).'/data/_authoring/schemas/v2/mechanics.json'),true)['mechanics']['strategy_simulation']['examples'];
$example=$examples['management_capacity']['operations'][0]['definition']['events'][0]['config'];
DefinitionSchema::validate($defs,'strategy_simulation_config',$example,'/config');StrategyRules::check($example,'/config');
$c=$examples['management_park']['operations'][0]['definition']['events'][0]['config'];
$c['management']['analytics']=['detail'=>'statistical','period_ticks'=>100,'active_cohort_groups'=>10000];$c['management']['arrivals'][0]['batch_groups']=1000;
$c['management']['offers'][0]['queue_mode']='separate';$c['management']['offers'][0]['ambience']=90;
$c['management']['ticket_identity']=true;$c['management']['explain_choices']=true;$c['management']['profiles'][0]['ambience_weight']=4;$c['management']['profiles'][0]['quality_weight']=6;$c['management']['profiles'][0]['priority']=20;
DefinitionSchema::validate($defs,'strategy_simulation_config',$c,'/config');StrategyRules::check($c,'/config');
$invalid=$c;$invalid['management']['analytics']['detail']='individual';
try{StrategyRules::check($invalid,'/config');throw new RuntimeException('Invalid aggregation policy accepted');}catch(DraftError){}
$s=json_decode(file_get_contents('/tmp/questoria-active-cohort-checkpoint.json'),true,flags:JSON_THROW_ON_ERROR);
$m=$s['management'];if(!StrategyManagementSave::valid($m))throw new RuntimeException('Valid 10000-person checkpoint rejected');
$validator=(new ReflectionClass(App\Validators\SavegameValidator::class))->newInstanceWithoutConstructor();$method=new ReflectionMethod(App\Validators\SavegameValidator::class,'strategyCheckpoint');$method->invoke($validator,json_encode($s,JSON_THROW_ON_ERROR));
foreach([
 static function($x){$x['cohorts'][0]['firstId']=1;return $x;},
 static function($x){$x['cohorts'][0]['groups']++;return $x;},
 static function($x){$x['cohorts'][1]['firstId']=$x['cohorts'][0]['firstId'];return $x;},
 static function($x){$x['cohorts']=null;return $x;},
 static function($x){$x['visitors'][0]['counter']=null;return $x;},
] as $mutate){if(StrategyManagementSave::valid($mutate($m)))throw new RuntimeException('Tampered state accepted');}
$ticket=json_decode(file_get_contents('/tmp/questoria-ticket-identity-checkpoint.json'),true,flags:JSON_THROW_ON_ERROR);
$method->invoke($validator,json_encode($ticket,JSON_THROW_ON_ERROR));$t=$ticket['management'];
$bad=$t;$bad['visitors'][0]['decision']['score']++;if(StrategyManagementSave::valid($bad))throw new RuntimeException('Tampered customer decision accepted');
$bad=$t;$bad['visitors'][0]['tickets'][0]['ref']='invalid';if(StrategyManagementSave::valid($bad))throw new RuntimeException('Tampered ticket identity accepted');
$bad=$t;$j=$bad['jobs'][0];$j['id']++;$j['counter']=1-($j['counter']??0);$bad['jobs'][]=$j;if(StrategyManagementSave::valid($bad))throw new RuntimeException('Duplicate visitor job accepted');
echo "PASS: actual management schema, statistical policy enforcement, 10000-person checkpoint strict backend validation, tampered ranges and counts rejected.\n";
