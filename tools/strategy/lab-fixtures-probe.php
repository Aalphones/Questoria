<?php
declare(strict_types=1);
spl_autoload_register(function($c){if(str_starts_with($c,'App\\')){$p=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($c,4)).'.php';if(is_file($p))require $p;}});
$x=json_decode(file_get_contents(__DIR__.'/labor/fixtures.json'),true,flags:JSON_THROW_ON_ERROR);
$defs=App\Mcp\ContentSchemaCatalog::guide('strategy_simulation',2)['schema']->{'$defs'};
foreach($x['levels'] as $entry){$e=['type'=>'strategy_simulation','config'=>$entry['config']];App\Authoring\DefinitionSchema::validate($defs,'event',$e,'/event');App\Authoring\VariantRules::check('strategy_simulation',$e['config'],'/event/config',2);echo $entry['key']." OK\n";}
