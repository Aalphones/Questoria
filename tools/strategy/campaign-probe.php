<?php

declare(strict_types=1);
spl_autoload_register(static function (string $class): void {if(str_starts_with($class,'App\\')){$path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';if(is_file($path))require $path;}});
$c=json_decode(file_get_contents(__DIR__.'/campaign-fixture.json'),true,flags:JSON_THROW_ON_ERROR);
$defs=App\Mcp\ContentSchemaCatalog::guide('strategy_simulation',2)['schema']->{'$defs'};
App\Authoring\DefinitionSchema::validate($defs,'event',['type'=>'strategy_simulation','config'=>$c],'/event');
App\Authoring\VariantRules::check('strategy_simulation',$c,'/event/config',2);
$v=(new ReflectionClass(App\Validators\SavegameValidator::class))->newInstanceWithoutConstructor();
(new ReflectionMethod($v,'strategyCheckpoint'))->invoke($v,file_get_contents(sys_get_temp_dir().'/questoria-campaign-checkpoint.json'));
$m=new ReflectionMethod($v,'strategyCampaigns');$progress=json_decode(file_get_contents(sys_get_temp_dir().'/questoria-campaign-progress.json'),true,flags:JSON_THROW_ON_ERROR);$m->invoke($v,$progress);
$progress['adventure']['heroes']['wanderer']['equipped']='fake';try{$m->invoke($v,$progress);throw new RuntimeException('Invalid equipment should be rejected');}catch(App\Exceptions\ApiException){}
echo "Campaign PHP schema, semantic references, checkpoint, persistence and malformed equipment rejection passed.\n";
