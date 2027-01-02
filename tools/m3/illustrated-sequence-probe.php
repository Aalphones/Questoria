<?php

declare(strict_types=1);

use App\Authoring\AssemblyRules;
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Mcp\ContentSchemaCatalog;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($path)) {
            require $path;
        }
    }
});
$defs = ContentSchemaCatalog::guide('arrangement', 2)['schema']->{'$defs'};
$config = [
    'mode' => 'sequence', 'question' => 'Lege die Silben.', 'shuffle_parts' => true,
    'parts' => [['id' => 'first','label'=>['$bind'=>'${round.silbenwahl.0.a}']], ['id'=>'second','label'=>['$bind'=>'${round.silbenwahl.0.b}']]],
    'slots' => [['id'=>'s1','x'=>.33,'y'=>.5,'accept'=>['first']],['id'=>'s2','x'=>.67,'y'=>.5,'accept'=>['second']]],
    'solutions' => [['first','second']],
    'sequence_art' => ['frame_asset_id'=>'frame.png','sprite_asset_id'=>'tile.png'],
];
$check = static function (array $candidate) use ($defs): void {
    DefinitionSchema::validate($defs, 'arrangement_config', $candidate, '/config');
    AssemblyRules::check('arrangement', $candidate, '/config');
};
$check($config);
$refs=iterator_to_array(DraftValidator::media(['events'=>[['type'=>'arrangement','config'=>$config]]],'/mission/test','mission'),false);
foreach (['frame.png','tile.png'] as $asset) {
    if (!array_filter($refs, static fn(array $ref): bool => $ref[1] === $asset && $ref[2] === 'sprite')) {
        throw new RuntimeException('Missing sprite ref '.$asset);
    }
}
foreach ([
    array_replace($config,['background'=>'forest.webp']),
    array_replace($config,['mode'=>'slots']),
    array_replace($config,['sequence_art'=>['frame_asset_id'=>'frame.png']]),
] as $invalid) {
    try {
        $check($invalid);
        throw new RuntimeException('Invalid skin accepted');
    } catch (DraftError) {}
}
unset($config['sequence_art']);
$check($config);
echo "PASS illustrated sequence authoring, bound labels, sprite refs, legacy and invalid skin rejects\n";
