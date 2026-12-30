<?php

declare(strict_types=1);

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\VariantRules;
use App\Mcp\ContentSchemaCatalog;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($path)) { require $path; }
    }
});
$config = json_decode(file_get_contents(__DIR__ . '/fixture.json'), true, flags: JSON_THROW_ON_ERROR);
$config['scenario'] = [
    'win' => 'time',
    'goals' => [['id' => 'time', 'kind' => 'time', 'label' => 'Zeit', 'amount' => 80]],
    'triggers' => [['id' => 'rain', 'at' => 1, 'max' => 1, 'action' => [
        'kind' => 'hazard', 'hazard' => 'weather', 'area' => ['x' => 1, 'y' => 1, 'width' => 3, 'height' => 2],
        'warning_ticks' => 4, 'duration' => 15, 'power' => 50,
        'label' => 'Regen naht', 'active_label' => 'Regen', 'clear_label' => 'Trocken',
    ]]],
];
$defs = ContentSchemaCatalog::guide('strategy_simulation', 2)['schema']->{'$defs'};
$check = static function (array $c) use ($defs): void {
    DefinitionSchema::validate($defs, 'event', ['type' => 'strategy_simulation', 'config' => $c], '/event');
    VariantRules::check('strategy_simulation', $c, '/event/config', 2);
};
$check($config);
$fire = $config;
$fire['scenario']['triggers'][0]['action']['hazard'] = 'fire';
$fire['scenario']['triggers'][0]['action']['interval_ticks'] = 5;
$check($fire);
$reject = static function (array $bad) use ($check): void {
    try { $check($bad); } catch (DraftError) { return; }
    throw new RuntimeException('Invalid hazard accepted');
};
$bad = $config; $bad['scenario']['triggers'][0]['action']['power'] = 91; $reject($bad);
$bad = $config; $bad['scenario']['triggers'][0]['action']['area']['width'] = 40; $reject($bad);
$bad = $config; $bad['scenario']['triggers'][0]['max'] = 2; $bad['scenario']['triggers'][0]['repeat'] = 8; $reject($bad);
$bad = $fire; unset($bad['scenario']['triggers'][0]['action']['interval_ticks']); $reject($bad);
echo "PASS hazard MCP schema, PHP cross-field validation and malformed events rejected\n";
