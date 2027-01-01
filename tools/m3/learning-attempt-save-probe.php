<?php

declare(strict_types=1);

use App\Exceptions\ApiException;
use App\Validators\SavegameValidator;
use App\Validators\LearningResultsValidator;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = dirname(__DIR__, 2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
        if (is_file($file)) {
            require $file;
        }
    }
});
$v = new SavegameValidator();
$release = new ReflectionMethod($v, 'release');
$validate = static fn(array $i) => $release->invoke($v, ['worldProgress'=>['version'=>5,'releaseId'=>'lab-release'],'run'=>['cursor'=>['interaction'=>$i]]], 5);
$a = ['item'=>0,'given'=>'3','expected'=>'4','correct'=>false,'help'=>'none','mode'=>'read','audioFailed'=>false,'occurredAt'=>'2026-12-31T23:59:00.000Z','durationMs'=>120];
$b = array_replace($a,['item'=>1,'given'=>'4','correct'=>true,'help'=>'shown']);
if($validate(['learningAttempts'=>[$a,$b],'learningHelp'=>'shown','foundValue'=>4,'mistakeCount'=>1])!=='lab-release')throw new RuntimeException('actual history rejected');
if($validate(['learningHearing'=>['mode'=>'assisted','audioFailed'=>true]])!=='lab-release')throw new RuntimeException('actual hearing rejected');
foreach ([['mode'=>'bad','audioFailed'=>true],['mode'=>'heard','audioFailed'=>'yes'],['mode'=>'read','audioFailed'=>false,'extra'=>1]] as $invalid) {
    try {$validate(['learningHearing'=>$invalid]);throw new RuntimeException('invalid hearing accepted');}catch(ApiException $e){}
}
if($validate(['foundValue'=>4,'mistakeCount'=>1])!=='lab-release')throw new RuntimeException('old history rejected');
foreach ([[$a,$a],[array_replace($a,['item'=>1001])],[array_replace($a,['help'=>'wrong'])],[array_replace($a,['mode'=>'wrong'])],[array_replace($a,['given'=>str_repeat('x',1001)])],[array_replace($a,['occurredAt'=>'today'])],[$a+['unknown'=>1]]] as $invalid) {
    try {$validate(['learningAttempts'=>$invalid]);throw new RuntimeException('invalid history accepted');}catch(ApiException $e){}
}
try {$validate(['learningHelp'=>'invalid']);throw new RuntimeException('invalid help accepted');}catch(ApiException $e){}
// Test the server's real normalization; the route's validator uses the same method.
$normal=new ReflectionMethod(new LearningResultsValidator(),'normalize');
$vector=json_encode(range(999900,999999),JSON_THROW_ON_ERROR);
$row=$normal->invoke(new LearningResultsValidator(),['step'=>0,'round'=>0,'item'=>0,'event_type'=>'cell_grid','given'=>$vector,'expected'=>$vector,'correct'=>false,'retries'=>0,'duration_ms'=>80,'mode'=>'read','help'=>'none','evidence'=>'answer','occurred_at'=>'2026-12-31T23:59:00.000Z']);
if(strlen($vector)<=200||$row['given']!==$vector||$row['expected']!==$vector)throw new RuntimeException('full actual response truncated');
echo "PASS release-bound answer history, invalid/legacy cases, exact full vector through real learning normalization.\n";
