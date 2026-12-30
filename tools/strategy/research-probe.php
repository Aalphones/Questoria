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
$c = json_decode(file_get_contents(__DIR__ . '/research-fixture.json'), true, flags: JSON_THROW_ON_ERROR);
$schema = ContentSchemaCatalog::guide('strategy_simulation', 2);
if (!($schema['ok'] ?? false) || !isset($schema['mechanic']['examples']->research_lab) || count($schema['examples']) < 2) {
    throw new RuntimeException('Research guide example missing');
}
$defs = $schema['schema']->{'$defs'};
$check = static function (array $config) use ($defs): void {
    DefinitionSchema::validate($defs, 'event', ['type' => 'strategy_simulation', 'config' => $config], '/event');
    VariantRules::check('strategy_simulation', $config, '/event/config', 2);
};
$check($c);
$check(json_decode(file_get_contents(__DIR__ . '/fixture.json'), true, flags: JSON_THROW_ON_ERROR));
$reject = static function (array $bad) use ($check): void {
    try {
        $check($bad);
    } catch (DraftError) {
        return;
    }
    throw new RuntimeException('Invalid research accepted');
};
$bad = $c;
$bad['research'][0]['requires'] = ['guardian'];
$reject($bad);
$bad = $c;
$bad['units'][0]['requires_research'] = ['unknown'];
$reject($bad);
$bad = $c;
$bad['research'][0]['facility'] = 'unknown';
$reject($bad);
$bad = $c;
$bad['research'][0]['costs'][0]['resource_id'] = 'unknown';
$reject($bad);
$bad = $c;
$bad['units'][0]['damage'] = 999;
$reject($bad);
$bad = $c;
$bad['buildings'][1]['requires_research'] = ['guardian'];
$bad['research'][1]['facility'] = 'workshop';
$reject($bad);
$bad = $c;
$bad['research'][0]['requires'] = ['tools', 'tools'];
$reject($bad);
$validator = (new ReflectionClass(SavegameValidator::class))->newInstanceWithoutConstructor();
$method = new ReflectionMethod(SavegameValidator::class, 'strategyCheckpoint');
$raw = file_get_contents(sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'questoria-research-checkpoint.json');
$method->invoke($validator, $raw);
$legacy = '{"version":1,"definition":"old","tick":0,"sequence":0,"nextId":1,"phase":"active","view":null,"resources":{"supply":1},"structures":[],"troops":[],"bolts":[],"history":[]}';
$method->invoke($validator, $legacy);
$bad = json_decode($raw, true, flags: JSON_THROW_ON_ERROR);
$bad['research']['queue'] = [['id' => 'guardian', 'remaining' => 99999]];
try {
    $method->invoke($validator, json_encode($bad, JSON_THROW_ON_ERROR));
    throw new RuntimeException('Invalid research checkpoint accepted');
} catch (ApiException) {
}
echo "Research MCP schema, cycles, gates, costs, unit bonus and new/legacy save structure passed\n";
