<?php
require dirname(__DIR__, 2).'/backend/src/Exceptions/ApiException.php';
require dirname(__DIR__, 2).'/backend/src/Repositories/StrategySavePayloads.php';
use App\Repositories\StrategySavePayloads as Save;
function check($ok,$msg){if(!$ok)throw new RuntimeException($msg);}
function rejects($fn){try{$fn();}catch(App\Exceptions\ApiException $e){return;}throw new RuntimeException('Invalid accepted');}
$replay = json_encode(['label'=>str_repeat('ä',85000)],JSON_UNESCAPED_UNICODE);
$state = (object)['version'=>6,'run'=>(object)['cursor'=>(object)['interaction'=>(object)['strategyState'=>$replay]]],
 'worldProgress'=>(object)['singleGame'=>(object)['match'=>(object)['kind'=>'strategy_simulation','replay'=>$replay]]],
 'extra'=>str_repeat('Z',150000),'empty'=>(object)[]];
$original = json_encode($state,JSON_UNESCAPED_UNICODE);
check(strlen($original)>262144,'fixture insufficient');
$split=Save::split($original,19);
check(strlen($split['json'])<262144,'compact');
check(count($split['payloads'])===2,'two slots');
check(Save::hydrate($split['json'],19,$split['payloads'])===$original,'roundtrip');
check(Save::hydrate($original,18,[])===$original,'legacy');
rejects(fn()=>Save::hydrate($split['json'],18,$split['payloads']));
rejects(fn()=>Save::hydrate($split['json'],19,[]));
$corrupted=$split['payloads'];$corrupted['run']['payload'].='!';
rejects(fn()=>Save::hydrate($split['json'],19,$corrupted));
rejects(fn()=>Save::split($split['json'],19));
$state->extra=str_repeat('Z',262144);
rejects(fn()=>Save::split(json_encode($state,JSON_UNESCAPED_UNICODE),19));
$state->extra='';$state->run->cursor->interaction->strategyState=str_repeat('ä',110001);
rejects(fn()=>Save::split(json_encode($state,JSON_UNESCAPED_UNICODE),19));
echo "PASS dual-slot UTF8, compact cap, legacy, reference injection, corruption, wrong revision & size limits\n";
