<?php

declare(strict_types=1);

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\VariantRules;
use App\Mcp\ContentSchemaCatalog;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($path)) {
            require $path;
        }
    }
});
$config = json_decode(file_get_contents('/tmp/questoria-construction-fixture.json'), true, flags: JSON_THROW_ON_ERROR);
$schema = ContentSchemaCatalog::guide('strategy_simulation', 2);
if (!($schema['ok'] ?? false) || !isset($schema['mechanic']['fields'])) {
    throw new RuntimeException('Strategy schema not discoverable');
}
$defs = $schema['schema']->{'$defs'};
$check = static function (array $c) use ($defs): void {
    DefinitionSchema::validate($defs, 'event', ['type' => 'strategy_simulation', 'config' => $c], '/event');
    VariantRules::check('strategy_simulation', $c, '/event/config', 2);
};

unset($config['sandbox']);
$check($config);
$bad = $config;
$bad['buildings'][1]['construction']['orientations'][0]['angle'] = 45;
try { $check($bad); throw new RuntimeException('Invalid orientation accepted'); } catch (DraftError $e) {}
$bad = $config;
$bad['buildings'][1]['construction']['upgrades'][0]['to'] = 'farm';
try { $check($bad); throw new RuntimeException('Upgrade cycle accepted'); } catch (DraftError $e) {}
$save = file_get_contents('/tmp/questoria-construction-save.json');
$validator = (new ReflectionClass(App\Validators\SavegameValidator::class))->newInstanceWithoutConstructor();
$method = new ReflectionMethod($validator, 'strategyCheckpoint');
$method->invoke($validator,$save);
$forged = json_decode($save,true); $forged['history'][0]['rotation']=45;
try { $method->invoke($validator,json_encode($forged)); throw new RuntimeException('Bad checkpoint accepted'); } catch (Throwable $e) { if ($e instanceof RuntimeException && $e->getMessage() === 'Bad checkpoint accepted') { throw $e; } }
echo "Construction schema, semantic graph and checkpoint validation passed\n";
