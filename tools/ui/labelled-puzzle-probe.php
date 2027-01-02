<?php

declare(strict_types=1);

use App\Authoring\AssemblyRules;
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Mcp\ContentSchemaCatalog;

require_once __DIR__.'/../../backend/vendor/autoload.php';

$cfg = [
    'mode' => 'contour', 'labelled_pieces' => true, 'question' => 'Rechne und finde die passende Zahl.',
    'illustration' => 'example.png', 'ratio' => 1, 'assistance' => 'outline', 'change_assistance' => false,
    'snap' => .025, 'parts' => [], 'slots' => [],
];
foreach ([[2, 3], [1, 2], [4, 4], [2, 4], [5, 5]] as $i => [$a, $b]) {
    $id = 'part_'.$i;
    $cfg['parts'][] = ['id' => $id, 'label' => (string) ($a + $b), 'image' => 'strip_'.$i.'.png', 'w' => 1, 'h' => .2];
    $cfg['slots'][] = ['id' => 'row_'.$i, 'label' => "$a + $b", 'x' => .5, 'y' => ($i + .5) / 5,
        'w' => 1, 'h' => .2, 'accept' => [$id], 'polygon' => [[0, 0], [1, 0], [1, 1], [0, 1]]];
}
$schema = ContentSchemaCatalog::guide('puzzle', 2)['schema']->{'$defs'};
DefinitionSchema::validate($schema, 'puzzle_config', $cfg, '/config');
AssemblyRules::check('puzzle', $cfg, '/config');
$media = iterator_to_array(DraftValidator::media(['events'=>[['type'=>'puzzle','config'=>$cfg]]], '/mission/p', 'mission'), false);
if (count(array_filter($media, static fn ($row) => $row[2] === 'answer')) !== 5
    || count(array_filter($media, static fn ($row) => $row[2] === 'illustration')) !== 1) {
    throw new RuntimeException('Strip or illustration references lost.');
}
// Each replay alternative is a complete illustration, not extra puzzle pieces.
$sets = $cfg;
$sets['image_sets'] = [['illustration' => 'example.png'], ['illustration' => 'second.webp']];
DefinitionSchema::validate($schema, 'puzzle_config', $sets, '/config');
AssemblyRules::check('puzzle', $sets, '/config');
$refs = iterator_to_array(DraftValidator::media(['events'=>[['type'=>'puzzle','config'=>$sets]]], '/mission/p', 'mission'), false);
foreach (['example.png', 'second.webp'] as $image) {
    if (!array_filter($refs, static fn(array $ref): bool => $ref[1] === $image && $ref[2] === 'illustration')) {
        throw new RuntimeException('Missing registered full image alternative '.$image);
    }
}
foreach ([
    array_replace($sets, ['image_sets'=>[['illustration'=>'example.png'],['illustration'=>'example.png']]]),
    array_replace($sets, ['image_sets'=>[['illustration'=>'example.png']]]),
    array_replace($sets, ['illustration'=>'missing.png']),
    array_replace($sets, ['labelled_pieces'=>false]),
] as $broken) {
    try {
        DefinitionSchema::validate($schema, 'puzzle_config', $broken, '/config');
        AssemblyRules::check('puzzle', $broken, '/config');
    } catch (DraftError) {
        continue;
    }
    throw new RuntimeException('Invalid image-set alternative accepted.');
}
$bad = $cfg; $bad['mode'] = 'grid'; $invalid = [$bad];
$bad = $cfg; $bad['slots'][1]['y'] = .5; $invalid[] = $bad;
$bad = $cfg; $bad['parts'][1]['label'] = '5'; $invalid[] = $bad;
$bad = $cfg; $bad['slots'][1]['accept'] = ['part_0']; $invalid[] = $bad;
$bad = $cfg; $bad['slots'][1]['polygon'] = [[0, 0], [1, 0], [0, 1]]; $invalid[] = $bad;
$bad = $cfg; $bad['assistance'] = 'full'; $invalid[] = $bad;
foreach ($invalid as $broken) {
    try {
        DefinitionSchema::validate($schema, 'puzzle_config', $broken, '/config');
        AssemblyRules::check('puzzle', $broken, '/config');
    } catch (DraftError) {
        continue;
    }
    throw new RuntimeException('Invalid labelled geometry accepted.');
}
$legacy = ['mode'=>'grid','question'=>'Bild','illustration'=>'example.png','grid'=>['rows'=>2,'columns'=>2]];
DefinitionSchema::validate($schema, 'puzzle_config', $legacy, '/config');
AssemblyRules::check('puzzle', $legacy, '/config');
if (isset($argv[1])) {
    $decoded = json_decode(file_get_contents($argv[1]), true, 512, JSON_THROW_ON_ERROR);
    $operations = $decoded['operations'] ?? $decoded;
    $missions = array_values(array_filter($operations, static fn (array $op): bool => $op['op'] === 'upsert_mission'));
    $actual = $missions[0]['definition']['events'][0]['config'];
    DefinitionSchema::validate($schema, 'puzzle_config', $actual, '/config');
    AssemblyRules::check('puzzle', $actual, '/config');
}
echo "PASS labelled puzzle schema, fixed independent row geometry, exact media roles, rejected invalid labels/registration/mode and unchanged grid.\n";

require __DIR__."/../m3/illustrated-sequence-probe.php";
