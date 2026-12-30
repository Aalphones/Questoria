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
$c = json_decode(file_get_contents(__DIR__ . '/scenario-fixture.json'), true, flags: JSON_THROW_ON_ERROR);
$guide = ContentSchemaCatalog::guide('strategy_simulation', 2);
if (!($guide['ok'] ?? false) || !isset($guide['mechanic']['examples']->scenario_lab)) { throw new RuntimeException('scenario_lab missing'); }
$defs = $guide['schema']->{'$defs'};
$check = static function (array $config) use ($defs): void {
    DefinitionSchema::validate($defs, 'event', ['type' => 'strategy_simulation', 'config' => $config], '/event');
    VariantRules::check('strategy_simulation', $config, '/event/config', 2);
};
$check($c);
foreach (['fixture', 'research-fixture', 'logistics-fixture', 'civic-fixture'] as $name) {
    $check(json_decode(file_get_contents(__DIR__ . '/' . $name . '.json'), true, flags: JSON_THROW_ON_ERROR));
}
$reject = static function (array $bad) use ($check): void {
    try { $check($bad); } catch (DraftError) { return; }
    throw new RuntimeException('Invalid config accepted');
};
$bad = $c; $bad['scenario']['goals'][2]['item'] = 'win'; $reject($bad);
$bad = $c; $bad['scenario']['triggers'][1]['action']['cells'][0]['x'] = 100; $reject($bad);
$bad = $c; $bad['scenario']['win'] = 'missing'; $reject($bad);
$validator = (new ReflectionClass(SavegameValidator::class))->newInstanceWithoutConstructor();
$method = new ReflectionMethod(SavegameValidator::class, 'strategyCheckpoint');
$raw = file_get_contents('/tmp/questoria-scenario-checkpoint.json');
$method->invoke($validator, $raw);
$bad = json_decode($raw, true, flags: JSON_THROW_ON_ERROR); $bad['scenario']['goals']['win']['value'] = -1;
try { $method->invoke($validator, json_encode($bad, JSON_THROW_ON_ERROR)); }
catch (ApiException) { echo "Scenario MCP example, schemas, old and new save shape, malformed definition/save rejected\n"; exit(0); }
throw new RuntimeException('Invalid scenario checkpoint accepted');
