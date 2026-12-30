<?php

declare(strict_types=1);

use App\Authoring\AssemblyRules;
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\VariantRules;
use App\Mcp\ContentSchemaCatalog;
use App\Validators\SavegameValidator;
use App\Exceptions\ApiException;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
        if (is_file($path)) {
            require $path;
        }
    }
});
$c = json_decode(file_get_contents(sys_get_temp_dir().'/questoria-project-transfer-config.json'),true,flags:JSON_THROW_ON_ERROR);
$schema = ContentSchemaCatalog::guide('strategy_simulation',2);
DefinitionSchema::validate($schema['schema']->{'$defs'},'event',['type'=>'strategy_simulation','config'=>$c],'/event');
VariantRules::check('strategy_simulation',$c,'/event/config',2);
$board = $c['operations']['products'][0]['board'];
$board['store_slot'] = 'workshop';
$source = ['type'=>'assembly_composer','config'=>$board];
$target = ['type'=>'strategy_simulation','config'=>$c];
$missions = ['source'=>['events'=>[$source]],'target'=>['events'=>[$target]]];
AssemblyRules::projects($missions);
foreach (['missing', 'prototype'] as $slot) {
    $bad = $missions;
    $bad['target']['events'][0]['config']['operations']['products'][0]['project_slot'] = $slot;
    try {
        AssemblyRules::projects($bad);
        throw new RuntimeException('Invalid source accepted');
    } catch (DraftError) {}
}
$bad = $missions;
$bad['source']['events'][0]['config']['definition_revision']++;
try {
    AssemblyRules::projects($bad);
    throw new RuntimeException('Mismatched revision accepted');
} catch (DraftError) {}
$validator = (new ReflectionClass(SavegameValidator::class))->newInstanceWithoutConstructor();
$method = new ReflectionMethod(SavegameValidator::class,'strategyCheckpoint');
$raw = file_get_contents(sys_get_temp_dir().'/questoria-project-transfer-state.json');
$method->invoke($validator,$raw);
$bad = json_decode($raw,true,flags:JSON_THROW_ON_ERROR);
$bad['operations']['revision'][0]['source']['revision'] = 0;
try {
    $method->invoke($validator,json_encode($bad,JSON_THROW_ON_ERROR));
    throw new RuntimeException('Invalid source checkpoint accepted');
} catch (ApiException) {}
echo "Montage transfer MCP schema, world graph, wrong slot and definition rejection, actual receiver checkpoint passed.\n";
