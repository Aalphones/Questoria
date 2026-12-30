<?php
declare(strict_types=1);
use App\Authoring\DefinitionSchema;
use App\Authoring\VariantRules;
use App\Mcp\ContentSchemaCatalog;
use App\Validators\SavegameValidator;
spl_autoload_register(static function (string $class):void {
    if(str_starts_with($class,'App\\')){
        $file=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
        if(is_file($file))require $file;
    }
});
$schema=ContentSchemaCatalog::guide('strategy_simulation',2)['schema']->{'$defs'};
$levels=json_decode(file_get_contents(__DIR__.'/labor/rest-fixtures.json'),true,flags:JSON_THROW_ON_ERROR)['levels'];
$validator=(new ReflectionClass(SavegameValidator::class))->newInstanceWithoutConstructor();
$method=new ReflectionMethod(SavegameValidator::class,'strategyCheckpoint');
foreach($levels as $level){
    $c=$level['config'];
    DefinitionSchema::validate($schema,'event',['type'=>'strategy_simulation','config'=>$c],'/event');
    VariantRules::check('strategy_simulation',$c,'/event/config',2);
    $method->invoke($validator,file_get_contents('/tmp/questoria-rest-labor-'.$level['key'].'.json'));
    echo 'PASS '.$level['key']." schema and final checkpoint\n";
}
