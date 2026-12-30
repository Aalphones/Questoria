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
        if (is_file($path)) {
            require $path;
        }
    }
});
$c = json_decode(file_get_contents(__DIR__ . '/logistics-fixture.json'), true, flags: JSON_THROW_ON_ERROR);
$schema = ContentSchemaCatalog::guide('strategy_simulation', 2);
if (!($schema['ok'] ?? false) || !isset($schema['mechanic']['examples']->logistics_lab)) {
    throw new RuntimeException('Logistics guide example missing');
}
$defs = $schema['schema']->{'$defs'};
$check = static function (array $config) use ($defs): void {
    DefinitionSchema::validate($defs, 'event', ['type' => 'strategy_simulation', 'config' => $config], '/event');
    VariantRules::check('strategy_simulation', $config, '/event/config', 2);
};
$check($c);
$check(json_decode(file_get_contents(__DIR__ . '/fixture.json'), true, flags: JSON_THROW_ON_ERROR));
$check(json_decode(file_get_contents(__DIR__ . '/research-fixture.json'), true, flags: JSON_THROW_ON_ERROR));
$reject = static function (array $bad) use ($check): void {
    try {
        $check($bad);
    } catch (DraftError) {
        return;
    }
    throw new RuntimeException('Invalid logistics accepted');
};
$bad = $c;
$bad['starting_buildings'][2]['stock'][0]['amount'] = 7;
$reject($bad);
$bad = $c;
$bad['buildings'][2]['recipe']['outputs'][0]['amount'] = 7;
$reject($bad);
$bad = $c;
$bad['buildings'][2]['recipe']['inputs'][0]['resource_id'] = 'missing';
$reject($bad);
$bad = $c;
$bad['logistics']['starting_routes'][0]['target'] = 'home';
$reject($bad);
$bad = $c;
$bad['goal']['destination'] = 'missing';
$reject($bad);
$validator = (new ReflectionClass(SavegameValidator::class))->newInstanceWithoutConstructor();
$method = new ReflectionMethod(SavegameValidator::class, 'strategyCheckpoint');
$raw = file_get_contents(sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'questoria-logistics-checkpoint.json');
$method->invoke($validator, $raw);
$legacy = '{"version":1,"definition":"old","tick":0,"sequence":0,"nextId":1,"phase":"active","view":null,"resources":{"supply":1},"structures":[],"troops":[],"bolts":[],"history":[]}';
$method->invoke($validator, $legacy);
$bad = json_decode($raw, true, flags: JSON_THROW_ON_ERROR);
$bad['logistics']['sites']['home']['stock']['bread'] = 100001;
try {
    $method->invoke($validator, json_encode($bad, JSON_THROW_ON_ERROR));
    throw new RuntimeException('Invalid local cargo checkpoint accepted');
} catch (ApiException) {
}
echo "Logistics MCP schema, local capacity/costs, route references, delivery target, new and legacy checkpoint structure passed\n";
