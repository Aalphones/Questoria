<?php

declare(strict_types=1);

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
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
$defs = $schema['schema']->{'$defs'};
$check = static function (array $c) use ($defs): void {
    DefinitionSchema::validate($defs, 'event', ['type' => 'strategy_simulation', 'config' => $c], '/event');
    VariantRules::check('strategy_simulation', $c, '/event/config', 2);
};
$check($config);
$config['terrain_art'] = ['land'=>'grass.webp','water'=>'river.png','rock'=>'stone.webp','blocked'=>'barrier.webp'];
$check($config);
$expected = array_map(static fn ($surface, $asset) => ["/events/0/config/terrain_art/$surface", $asset, 'background'], array_keys($config['terrain_art']), array_values($config['terrain_art']));
$refs = iterator_to_array(DraftValidator::media(['events'=>[['type'=>'strategy_simulation','config'=>$config]]], '', 'mission'),false);
$actual = array_values(array_filter($refs, static fn ($ref) => str_contains($ref[0], '/terrain_art/')));
if ($actual !== $expected) {
    throw new RuntimeException(json_encode($actual, JSON_THROW_ON_ERROR));
}
foreach ([['land'=>'https://example.com/grass.webp'], ['land'=>'a.svg'], ['unknown'=>'grass.webp'], (object) []] as $bad) {
    $rejected = false;
    try {
        $check([...$config,'terrain_art'=>$bad]);
    } catch (DraftError) {
        $rejected = true;
    }
    if (!$rejected) {
        throw new RuntimeException('Invalid terrain art accepted');
    }
}
echo "PASS v2 strategy terrain art schema and protected background references\n";
