<?php
declare(strict_types=1);
spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class,'App\\')) {
        $path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
        if(is_file($path))require $path;
    }
});
$c=json_decode(file_get_contents(__DIR__.'/sphaerenbruch-config.json'),true,flags:JSON_THROW_ON_ERROR);
$defs=App\Mcp\ContentSchemaCatalog::guide('strategy_simulation',2)['schema']->{'$defs'};
App\Authoring\DefinitionSchema::validate($defs,'event',['type'=>'strategy_simulation','config'=>$c],'/event');
App\Authoring\VariantRules::check('strategy_simulation',$c,'/event/config',2);
echo "Sphärenbruch schema and semantic validation passed.\n";
