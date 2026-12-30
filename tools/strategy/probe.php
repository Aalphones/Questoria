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
$config = json_decode(file_get_contents(__DIR__ . '/fixture.json'), true, flags: JSON_THROW_ON_ERROR);
$schema = ContentSchemaCatalog::guide('strategy_simulation', 2);
if (!($schema['ok'] ?? false) || !isset($schema['mechanic']['fields'])) {
    throw new RuntimeException('Strategy schema not discoverable');
}
$defs = $schema['schema']->{'$defs'};
$check = static function (array $c) use ($defs): void {
    DefinitionSchema::validate($defs, 'event', ['type' => 'strategy_simulation', 'config' => $c], '/event');
    VariantRules::check('strategy_simulation', $c, '/event/config', 2);
};
$check($config);
$bad = $config;
$bad['starting_buildings'][1]['x'] = 1;
$bad['starting_buildings'][1]['y'] = 2;
try {
    $check($bad);
    throw new RuntimeException('Overlapping placement accepted');
} catch (DraftError $error) {
    if ($error->path !== '/event/config/starting_buildings/1/x') {
        throw $error;
    }
}
$bad = $config;
$bad['buildings'][0]['costs'][0]['resource_id'] = 'missing';
try {
    $check($bad);
    throw new RuntimeException('Wrong material accepted');
} catch (DraftError $error) {
    if ($error->path !== '/event/config/buildings/0/costs/0/resource_id') {
        throw $error;
    }
}
$bad = $config;
$bad['protect'] = 'missing';
try {
    $check($bad);
    throw new RuntimeException('Unknown main target accepted');
} catch (DraftError $error) {
    if ($error->path !== '/event/config/protect') {
        throw $error;
    }
}
echo "Strategy MCP schema, placement, resources and known targets OK\n";
