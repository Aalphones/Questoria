<?php

declare(strict_types=1);

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = __DIR__ . '/../../backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($file)) { require $file; }
    }
});

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\MissionFlow;
use App\Authoring\VariantRules;

function ensure(bool $condition, string $message): void {
    if (!$condition) { throw new RuntimeException($message); }
}
function reject(callable $fn): void {
    try { $fn(); } catch (DraftError) { return; }
    throw new RuntimeException('Invalid grouping accepted');
}
$d = json_decode(file_get_contents(__DIR__ . '/hearing-candidate.json'), true, flags: JSON_THROW_ON_ERROR);
$c = $d['content'];
$id = $c['id']; unset($c['id']); $c['event_id'] = $id;
DefinitionSchema::check('multiple_choice', $c, '/multiple_choice/fixture', 2);
foreach ($c['variants'] as $tier => $variant) {
    VariantRules::check('multiple_choice', $variant, '/multiple_choice/fixture/' . $tier, 2);
}
$invalid = $c;
$invalid['variants']['start']['pool'][0]['repeat_group'] = ['zahl_0'];
reject(static fn () => DefinitionSchema::check('multiple_choice', $invalid, '/bad-group', 2));
$invalid = $c;
$invalid['variants']['start']['pool'][1]['id'] = $invalid['variants']['start']['pool'][0]['id'];
reject(static fn () => VariantRules::check('multiple_choice', $invalid['variants']['start'], '/duplicate-id', 2));
// Full MissionFlow must consume the optional repeat metadata before validating
// the playable event schema. A data output activates full branch simulation.
$pool = ['id' => 'draw_fixture', 'name' => 'Fixture', 'entries' => [['id' => 'one', 'value' => 1]]];
$mission = ['events' => [
    ['type' => 'generate', 'config' => ['mode' => 'shuffle', 'count' => 1, 'sources' => [['pool' => 'draw_fixture']]], 'outputs' => [['name' => 'fixture', 'scope' => 'round', 'type' => ['type' => 'list', 'items' => ['type' => 'number'], 'min_items' => 1]]]],
    ['type' => 'multiple_choice', 'config' => ['ref' => $id]],
]];
$warnings = MissionFlow::check($mission, '/repeat-group-fixture', ['data_pool' => ['draw_fixture' => $pool], 'multiple_choice' => [$id => $c]], ['start', 'weiter', 'knifflig'], []);
ensure($warnings === [], json_encode($warnings));
echo 'Repeat groups PHP: actual schema, 252 variant configs and full MissionFlow, invalid/group/id cases rejected.' . PHP_EOL;
