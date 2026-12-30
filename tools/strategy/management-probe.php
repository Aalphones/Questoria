<?php
spl_autoload_register(static function(string $class):void {
  $p=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
  if(is_file($p))require $p;
});
use App\Authoring\DefinitionSchema;
use App\Authoring\StrategyRules;
use App\Authoring\DraftError;
$defs=json_decode(file_get_contents(dirname(__DIR__,2).'/data/_authoring/schemas/v2/content.schema.json'))->{'$defs'};
$examples=array_intersect_key(json_decode(file_get_contents(dirname(__DIR__,2).'/data/_authoring/schemas/v2/mechanics.json'),true)['mechanics']['strategy_simulation']['examples'],array_flip(['management_park','management_restaurant','management_event','management_analytics']));
foreach($examples as $name=>$example){
  $config=$example['operations'][0]['definition']['events'][0]['config'];
  DefinitionSchema::validate($defs,'strategy_simulation_config',$config,'/config');
  StrategyRules::check($config,'/config');
  echo "$name php schema + references valid\n";
}
$c=$examples['management_event']['operations'][0]['definition']['events'][0]['config'];
$mutations=[
  fn($x)=>array_replace_recursive($x,['management'=>['offers'=>[0=>['site'=>'absent']]]]),
  fn($x)=>array_replace_recursive($x,['management'=>['offers'=>[0=>['min_batch'=>2]]]]),
  fn($x)=>array_replace_recursive($x,['management'=>['offers'=>[0=>['role'=>'absent']]]]),
  fn($x)=>array_replace_recursive($x,['management'=>['arrivals'=>[0=>['reservation'=>'absent']]]]),
  fn($x)=>array_replace_recursive($x,['management'=>['arrivals'=>[0=>['entry'=>['x'=>2,'y'=>2]]]]]),
  fn($x)=>array_replace_recursive($x,['management'=>['reservations'=>[0=>['end_tick'=>9999]]]]),
];
foreach($mutations as $change){
  try{StrategyRules::check($change($c),'/config');throw new Exception('invalid config accepted');}
  catch(DraftError $e){echo $e->path ." rejected\n";}
}
$validator=(new ReflectionClass(App\Validators\SavegameValidator::class))->newInstanceWithoutConstructor();
$method=new ReflectionMethod(App\Validators\SavegameValidator::class,'strategyCheckpoint');
foreach (['management','management-analytics'] as $name) {
    $raw=file_get_contents('/tmp/questoria-'.$name.'-checkpoint.json');$method->invoke($validator,$raw);
    $state=json_decode($raw,true,flags:JSON_THROW_ON_ERROR);
    foreach ([
        static function($x){$x['management']['arrived']=-1;return $x;},
        static function($x){$x['management']['visitors'][0]['budget']=-1;return $x;},
        static function($x){$x['management']['extra']='unknown';return $x;},
        static function($x){$x['management']['ledgerCount']=-1;return $x;},
    ] as $mutation) {
        try{$method->invoke($validator,json_encode($mutation($state),JSON_THROW_ON_ERROR));throw new RuntimeException('Invalid management checkpoint accepted');}
        catch(App\Exceptions\ApiException){/* expected 422 */}
    }
    if(isset($state['management']['analytics'])){
        $state['history'][0]['campaign']='bad key';
        try{$method->invoke($validator,json_encode($state,JSON_THROW_ON_ERROR));throw new RuntimeException('Invalid campaign history accepted');}catch(App\Exceptions\ApiException){}
    }
    echo "$name checkpoint accepted, tampered saves rejected\n";
}
