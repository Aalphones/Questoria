<?php
spl_autoload_register(function(string $class):void {
 if(!str_starts_with($class,'App\\'))return;
 $path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
 if(is_file($path))require $path;
});
use App\Validators\SavegameValidator;
use App\Exceptions\ApiException;
$r=new ReflectionClass(SavegameValidator::class);$validator=$r->newInstanceWithoutConstructor();$method=$r->getMethod('strategyCheckpoint');
$files=['/tmp/terrain-save.json','/tmp/terrain-embark-save.json','/tmp/terrain-formation-save.json','/tmp/terrain-runtime-save.json','/tmp/terrain-combat-save.json','/tmp/integrated-scenario-state.json'];
foreach($files as $f){$method->invoke($validator,file_get_contents($f));echo basename($f)." accepted\n";}
$runtime=json_decode(file_get_contents($files[3]),true);$combat=json_decode(file_get_contents($files[4]),true);$embark=json_decode(file_get_contents($files[1]),true);$formation=json_decode(file_get_contents($files[2]),true);
$reject=function(array $state,string $name)use($method,$validator){try{$method->invoke($validator,json_encode($state));throw new Exception('accepted invalid '.$name);}catch(ApiException $e){echo $name." rejected\n";}};
$bad=$runtime;$bad['terrainRuntime']['temporary'][0]['change']['injected']=true;$reject($bad,'unknown terrain mutation');
$bad=$runtime;$bad['terrainRuntime']['temporary'][0]['until']=$bad['tick'];$reject($bad,'expired temporary mutation');
$bad=$runtime;foreach($bad['history'] as &$cmd)if($cmd['kind']==='terrain_action')$cmd['operation']=[];unset($cmd);$reject($bad,'malformed terrain action');
$bad=$combat;$bad['bolts'][0]['splashRadius']=999;$reject($bad,'malformed projectile');
$bad=$embark;foreach($bad['troops'] as &$u)if(isset($u['embarkedOn']))$u['embarkedOn']='missing';unset($u);$reject($bad,'phantom carrier');
$bad=$formation;foreach($bad['history'] as &$cmd)if($cmd['kind']==='formation')$cmd['troops']=['hero','hero'];unset($cmd);$reject($bad,'duplicated formation member');
$draw=$runtime;$draw['phase']='draw';$method->invoke($validator,json_encode($draw));echo "draw checkpoint preserved\n";
$view=$formation;$view['view']=['zoom'=>1.5,'x'=>0,'y'=>0,'selected'=>'hero','build'=>null,'selection'=>['hero','shore'],'groups'=>['1'=>['hero','shore'],'9'=>[]],'research_open'=>false,'routes_open'=>false,'selected_tech'=>null];$method->invoke($validator,json_encode($view));echo "Control group view accepted\n";
$bad=$view;$bad['view']['groups']['10']=['hero'];$reject($bad,'out-of-range control group');
$bad=$view;$bad['view']['selection']=['hero','hero'];$reject($bad,'duplicate selection');
