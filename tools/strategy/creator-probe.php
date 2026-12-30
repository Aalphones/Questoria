<?php
require dirname(__DIR__,2).'/backend/src/Authoring/DraftError.php';
require dirname(__DIR__,2).'/backend/src/Authoring/StrategyProbe.php';
use App\Authoring\StrategyProbe;
$steps=['steps'=>[['kind'=>'build','type'=>'home','x'=>1,'y'=>2],['kind'=>'advance','ticks'=>100]]];
if(StrategyProbe::check($steps,null)!==$steps)throw new RuntimeException('legal rejected');
foreach ([['steps'=>[['kind'=>'advance','ticks'=>400],['kind'=>'advance','ticks'=>201]]],['steps'=>[['kind'=>'build','type'=>'home','x'=>1,'y'=>2,'seq'=>5]]],['steps'=>[['kind'=>'advance','ticks'=>0]]],['steps'=>[['kind'=>'move','troop'=>'__proto__','x'=>1,'y'=>2]]],$steps+['event_index'=>2]] as $bad){
  try{StrategyProbe::check($bad,null);}catch(App\Authoring\DraftError){continue;}
  throw new RuntimeException('invalid plan accepted');
}
echo "PASS bounded author plan accepted; invalid command, budget, injection and mission context rejected\n";
