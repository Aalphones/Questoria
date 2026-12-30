<?php
declare(strict_types=1);
spl_autoload_register(static function (string $class): void {if(str_starts_with($class,'App\\')){$path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';if(is_file($path))require $path;}});
$c=json_decode(file_get_contents(sys_get_temp_dir().'/questoria-scale-fixture.json'),true,flags:JSON_THROW_ON_ERROR);
$defs=App\Mcp\ContentSchemaCatalog::guide('strategy_simulation',2)['schema']->{'$defs'};
App\Authoring\DefinitionSchema::validate($defs,'event',['type'=>'strategy_simulation','config'=>$c],'/event');
App\Authoring\VariantRules::check('strategy_simulation',$c,'/event/config',2);
$v=(new ReflectionClass(App\Validators\SavegameValidator::class))->newInstanceWithoutConstructor();
$m=new ReflectionMethod($v,'strategyCheckpoint');$save=file_get_contents(sys_get_temp_dir().'/questoria-scale-snapshot.json');$m->invoke($v,$save);
$fake=json_decode($save,true);unset($fake['scale']);
try{$m->invoke($v,json_encode($fake,JSON_THROW_ON_ERROR));throw new RuntimeException('Invalid large snapshot without marker accepted');}catch(App\Exceptions\ApiException){}
echo "Large battlefield MCP schema/semantic rules, actual 64KB save and missing marker rejection passed.\n";
