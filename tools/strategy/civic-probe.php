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
        $path = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($path)) { require $path; }
    }
});
$c = json_decode(file_get_contents(__DIR__ . '/civic-fixture.json'), true, flags: JSON_THROW_ON_ERROR);
$guide = ContentSchemaCatalog::guide('strategy_simulation', 2);
if (!($guide['ok'] ?? false) || !isset($guide['mechanic']['examples']->civic_lab)) { throw new RuntimeException('civic_lab missing'); }
$defs = $guide['schema']->{'$defs'};
$check = static function (array $config) use ($defs): void {
    DefinitionSchema::validate($defs, 'event', ['type' => 'strategy_simulation', 'config' => $config], '/event');
    VariantRules::check('strategy_simulation', $config, '/event/config', 2);
};
$check($c);
foreach (['fixture', 'research-fixture', 'logistics-fixture'] as $name) { $check(json_decode(file_get_contents(__DIR__ . '/' . $name . '.json'), true, flags: JSON_THROW_ON_ERROR)); }
$reject = static function(array $bad) use ($check): void { try { $check($bad); } catch (DraftError) { return; } throw new RuntimeException('Invalid config accepted'); };
$bad=$c; $bad['civic']['housing'][0]['needs'][0]['amount']=100; $reject($bad);
$bad=$c; $bad['civic']['housing'][0]['initial']=5; $reject($bad);
$bad=$c; $bad['civic']['offers'][0]['market']='missing'; $reject($bad);
$bad=$c; $bad['civic']['currency']='missing'; $reject($bad);
$bad=$c; unset($bad['civic']); $reject($bad);
$validator=(new ReflectionClass(SavegameValidator::class))->newInstanceWithoutConstructor();
$method=new ReflectionMethod(SavegameValidator::class,'strategyCheckpoint');
$raw=file_get_contents('/tmp/questoria-civic-checkpoint.json');$method->invoke($validator,$raw);
$method->invoke($validator,file_get_contents('/tmp/questoria-logistics-checkpoint.json'));
$fail=static function(array $bad) use($validator,$method):void {try {$method->invoke($validator,json_encode($bad,JSON_THROW_ON_ERROR));} catch (ApiException) {return;} throw new RuntimeException('Invalid checkpoint accepted');};
$bad=json_decode($raw,true,flags:JSON_THROW_ON_ERROR);$bad['civic']['homes']['house']['residents']=101;$fail($bad);
$bad=json_decode($raw,true,flags:JSON_THROW_ON_ERROR);$bad['civic']['trades']['water_buy']=-1;$fail($bad);
$bad=json_decode($raw,true,flags:JSON_THROW_ON_ERROR);unset($bad['civic']);$fail($bad);
echo "Civic MCP example, schemas, old and new save shape, malformed definition/save rejected\n";
