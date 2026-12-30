<?php

declare(strict_types=1);
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\VariantRules;
use App\Mcp\ContentSchemaCatalog;
use App\Validators\SavegameValidator;
use App\Exceptions\ApiException;
spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($file)) { require $file; }
    }
});
$guide=ContentSchemaCatalog::guide('strategy_simulation',2);
if (!($guide['ok'] ?? false) || !isset($guide['mechanic']['examples']->opponent_lab)) { throw new RuntimeException('opponent_lab missing'); }
$defs=$guide['schema']->{'$defs'};
$check=static function(array $c) use($defs):void {DefinitionSchema::validate($defs,'event',['type'=>'strategy_simulation','config'=>$c],'/event');VariantRules::check('strategy_simulation',$c,'/event/config',2);};
$c=json_decode(file_get_contents(__DIR__.'/opponent-fixture.json'),true,flags:JSON_THROW_ON_ERROR);$check($c);
foreach(['fixture','civic-fixture','logistics-fixture','research-fixture','economy-fixture'] as $name){$check(json_decode(file_get_contents(__DIR__.'/'. $name .'.json'),true,flags:JSON_THROW_ON_ERROR));}
$reject=static function(array $x) use($check):void{try{$check($x);}catch(DraftError){return;}throw new RuntimeException('Bad opponent accepted');};
$bad=$c;$bad['opponent']['initial'][0]['amount']=100;$reject($bad);$bad=$c;$bad['opponent']['unit_targets'][0]['type']='defender';$reject($bad);$bad=$c;$bad['opponent']['research_priority']=['missing'];$reject($bad);
$validator=(new ReflectionClass(SavegameValidator::class))->newInstanceWithoutConstructor();$method=new ReflectionMethod(SavegameValidator::class,'strategyCheckpoint');
foreach(['/tmp/questoria-opponent-checkpoint.json','/tmp/questoria-opponent-trade-checkpoint.json','/tmp/questoria-expanded-economy-checkpoint.json','/tmp/questoria-logistics-checkpoint.json','/tmp/questoria-civic-checkpoint.json'] as $file){$method->invoke($validator,file_get_contents($file));}
$raw=json_decode(file_get_contents('/tmp/questoria-opponent-checkpoint.json'),true,flags:JSON_THROW_ON_ERROR);$raw['enemyResources']['supply']=-1;
try{$method->invoke($validator,json_encode($raw,JSON_THROW_ON_ERROR));}catch(ApiException){echo "Opponent PHP schema/MCP/save checks passed\n";return;}throw new RuntimeException('Invalid enemy funds accepted');
