<?php
declare(strict_types=1);
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\VariantRules;
use App\Mcp\ContentSchemaCatalog;
spl_autoload_register(static function(string $class):void{if(str_starts_with($class,'App\\')){$path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';if(is_file($path))require $path;}});
$config=json_decode(file_get_contents(__DIR__.'/sorting-scene-fixture.json'),true,flags:JSON_THROW_ON_ERROR);
foreach([1,2] as $version){
    $schema=ContentSchemaCatalog::guide('sorting',$version)['schema']->{'$defs'};
    DefinitionSchema::validate($schema,'sorting_config',$config,'/config');
    VariantRules::check('sorting',$config,'/config',$version);
    $pool=['pool'=>[['id'=>'fixture',...$config]]];DefinitionSchema::validate($schema,'sorting_variant',$pool,'/variant');
    $bad=$config;unset($bad['categories'][0]['image']);
    try{VariantRules::check('sorting',$bad,'/config',$version);throw new RuntimeException('Scene without target image accepted');}catch(DraftError $e){}
}
echo "Sorting scene schema v1/v2, pool validation and required actual target image semantic pass\n";
