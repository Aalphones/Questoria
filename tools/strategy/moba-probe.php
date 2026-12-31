<?php
declare(strict_types=1);
spl_autoload_register(static function (string $class): void {if(str_starts_with($class,'App\\')){$path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';if(is_file($path))require $path;}});
$c=json_decode(file_get_contents(__DIR__.'/moba-fixture.json'),true,flags:JSON_THROW_ON_ERROR);
$defs=App\Mcp\ContentSchemaCatalog::guide('strategy_simulation',2)['schema']->{'$defs'};
App\Authoring\DefinitionSchema::validate($defs,'event',['type'=>'strategy_simulation','config'=>$c],'/event');
App\Authoring\VariantRules::check('strategy_simulation',$c,'/event/config',2);
$extended=$c;
$extended['development']['abilities'][0]=array_replace($extended['development']['abilities'][0],['target'=>'ally','effect'=>'dash','amount'=>3,'range'=>3,'area_radius'=>1]);
$extended['development']['abilities'][1]=array_replace($extended['development']['abilities'][0],['id'=>$c['development']['abilities'][1]['id'],'target'=>'enemy','effect'=>'stun','amount'=>1,'duration_ticks'=>40]);
$extended['units'][]=array_replace($c['units'][20],['id'=>'ranged']);
$extended['moba']['lanes'][0]['minions']=['creep','ranged'];
$extended['moba']['lanes'][0]['enemy_minions']=['ranged','creep'];
App\Authoring\DefinitionSchema::validate($defs,'event',['type'=>'strategy_simulation','config'=>$extended],'/event');
App\Authoring\VariantRules::check('strategy_simulation',$extended,'/event/config',2);
foreach(['dash','stun','mix'] as $bad){
  $x=$extended;
  if($bad==='dash')$x['development']['abilities'][0]['amount']=7;
  elseif($bad==='stun')$x['development']['abilities'][1]['duration_ticks']=121;
  else $x['moba']['lanes'][0]['minions']=['hero-01'];
  try{App\Authoring\VariantRules::check('strategy_simulation',$x,'/event/config',2);throw new RuntimeException("$bad accepted");}catch(App\Authoring\DraftError){}
}

foreach(['duplicate_lane','wrong_role','bad_core','bad_tower','missing_passive','bad_camp','wrong_skill_count'] as $bad){
    $x=$c;
    switch($bad){
      case 'duplicate_lane':$x['moba']['lanes'][1]['id']=$x['moba']['lanes'][0]['id'];break;
      case 'wrong_role':$x['moba']['heroes'][0]['position']='unknown';break;
      case 'bad_core':$x['moba']['enemy_core']='home';break;
      case 'bad_tower':$x['moba']['lanes'][0]['enemy_towers']=['p-top-tower'];break;
      case 'missing_passive':array_shift($x['moba']['passives']);break;
      case 'bad_camp':$x['moba']['camps'][0]['point']=['x'=>1,'y'=>7];break;
      case 'wrong_skill_count':array_shift($x['development']['abilities']);break;
    }
    try{App\Authoring\VariantRules::check('strategy_simulation',$x,'/event/config',2);throw new RuntimeException("$bad accepted");}catch(App\Authoring\DraftError){}
}
$v=(new ReflectionClass(App\Validators\SavegameValidator::class))->newInstanceWithoutConstructor();$m=new ReflectionMethod($v,'strategyCheckpoint');
$save=file_get_contents($argv[1]??sys_get_temp_dir().'/questoria-moba-save.json');$m->invoke($v,$save);
foreach(['direction','campDue','passiveDue','role','command'] as $case){$fake=json_decode($save,true);switch($case){
 case 'direction':$fake['moba']['direction']['x']=99;break;
 case 'campDue':$fake['moba']['campRespawns']['camp-north']=900000;break;
 case 'passiveDue':$fake['moba']['passiveReady']['player-hero']=-1;break;
 case 'role':$fake['moba']['selection']['position']=['bad'];break;
 case 'command':$fake['history'][0]['position']=[];break;
}try{$m->invoke($v,json_encode($fake,JSON_THROW_ON_ERROR));throw new RuntimeException("Tampered $case accepted");}catch(App\Exceptions\ApiException){}}
$stun=json_decode(file_get_contents(sys_get_temp_dir().'/questoria-moba-stun-save.json'),true,flags:JSON_THROW_ON_ERROR);
$m->invoke($v,json_encode($stun,JSON_THROW_ON_ERROR));
$stun['development']['effects'][0]['amount']=5;
try{$m->invoke($v,json_encode($stun,JSON_THROW_ON_ERROR));throw new RuntimeException("Malformed stun accepted");}catch(App\Exceptions\ApiException){}
echo "MOBA schema, semantic content validation, actual JSON checkpoint and malformed references/state/commands passed.\n";
