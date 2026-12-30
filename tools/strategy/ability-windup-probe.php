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
$config = json_decode(file_get_contents('/tmp/questoria-windup-config.json'), true, flags: JSON_THROW_ON_ERROR);
$defs = ContentSchemaCatalog::guide('strategy_simulation', 2)['schema']->{'$defs'};
$check = static function (array $c) use ($defs): void {
    DefinitionSchema::validate($defs, 'event', ['type' => 'strategy_simulation', 'config' => $c], '/event');
    VariantRules::check('strategy_simulation', $c, '/event/config', 2);
};
$check($config);
$bad = $config; $index = count($bad['development']['abilities']) - 1; $bad['development']['abilities'][$index]['area_radius'] = 1;
try { $check($bad); throw new RuntimeException('Invalid windup accepted'); } catch (DraftError) {}
$validator = (new ReflectionClass(SavegameValidator::class))->newInstanceWithoutConstructor();
$method = new ReflectionMethod(SavegameValidator::class, 'strategyCheckpoint');
$raw = file_get_contents('/tmp/questoria-windup-save.json'); $method->invoke($validator, $raw);
$bad = json_decode($raw, true, flags: JSON_THROW_ON_ERROR); $bad['development']['casts'][0]['due'] = 99999;
try { $method->invoke($validator, json_encode($bad, JSON_THROW_ON_ERROR)); }
catch (ApiException) { echo "PASS windup schema, semantic checks, pending save shape and malformed cast rejected\n"; exit(0); }
throw new RuntimeException('Invalid windup checkpoint accepted');
