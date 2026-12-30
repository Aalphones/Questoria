<?php
spl_autoload_register(static function($class){if(str_starts_with($class,'App\\')){$path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';if(is_file($path))require $path;}});
$cls=new ReflectionClass(App\Validators\SavegameValidator::class);$v=$cls->newInstanceWithoutConstructor();$method=$cls->getMethod('strategyCheckpoint');$raw=file_get_contents($argv[1]??sys_get_temp_dir().DIRECTORY_SEPARATOR.'questoria-paint-save.json');$method->invoke($v,$raw);
$bad=json_decode($raw,true);$bad['history'][0]['points'][]=$bad['history'][0]['points'][0];$rejected=false;try{$method->invoke($v,json_encode($bad));}catch(App\Exceptions\ApiException $e){$rejected=true;}if(!$rejected)throw new RuntimeException('Duplicate point accepted');
$bad=json_decode($raw,true);$bad['history'][1]['structures'][]=$bad['history'][1]['structures'][0];$rejected=false;try{$method->invoke($v,json_encode($bad));}catch(App\Exceptions\ApiException $e){$rejected=true;}if(!$rejected)throw new RuntimeException('Duplicate demolition accepted');
echo 'Strategy batch save accepted and forged duplicate points/IDs denied'.PHP_EOL;
