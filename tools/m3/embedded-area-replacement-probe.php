<?php

declare(strict_types=1);

use App\Authoring\DraftError;
use App\Authoring\EmbeddedAreaReplacement;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($file)) {
            require $file;
        }
    }
});

// Synthetic IDs and media only: a never-published world with an obsolete embedded starter.
$old = ['id' => 'starter', 'name' => 'First area', 'tiles' => [['id' => 'map', 'background' => 'pending.webp']],
    'nodes' => [['id' => 'waiting', 'kind' => 'special']], 'routes' => []];
$other = ['id' => 'second', 'name' => 'Second area', 'nodes' => [['id' => 'real', 'episode_ref' => 'later']], 'routes' => []];
$target = ['id' => 'canonical', 'name' => 'First area', 'tiles' => [['id' => 'map', 'background' => 'actual.webp']],
    'nodes' => [['id' => 'task1', 'kind' => 'level', 'episode_ref' => 'lesson1'], ['id' => 'task2', 'kind' => 'level', 'episode_ref' => 'lesson2']], 'routes' => [['task1', 'task2']]];
$root = ['title' => 'Original', 'subject' => 'Adventure', 'maps' => [$old, $other],
    'arc_overview' => ['title' => 'Original', 'stages' => [['map_id' => 'starter'], ['map_id' => 'second']], 'routes' => [['starter', 'second']]],
    'look' => ['unrelated' => 'unchanged']];
$arc = ['title' => 'Original', 'stages' => [['map_id' => 'canonical'], ['map_id' => 'second']], 'routes' => [['canonical', 'second']]];
$definitions = ['area' => ['canonical' => $target], 'arc_overview' => ['world' => $arc], 'mission' => [
    'lesson1' => ['active_map_id' => 'canonical', 'node_id' => 'task1'],
    'lesson2' => ['active_map_id' => 'canonical', 'node_id' => 'task2'],
    'later' => ['active_map_id' => 'second', 'node_id' => 'real'],
], 'progression' => ['world' => ['areas' => [['area_id' => 'canonical'], ['area_id' => 'second']]]]];
$request = ['from' => 'starter', 'to' => 'canonical'];
$path = '/repair';
$result = EmbeddedAreaReplacement::replace($root, $request, $definitions, $path);
$expected = $root;
$expected['maps'][0] = $target;
$expected['arc_overview'] = $arc;
if ($result !== $expected) {
    throw new RuntimeException('Canonical replacement did not preserve unrelated root/map data');
}
$reject = static function (array $candidate, mixed $request, array $objects, string $reason) use ($path): void {
    try {
        EmbeddedAreaReplacement::replace($candidate, $request, $objects, $path);
    } catch (DraftError $error) {
        if ($error->getMessage() !== $reason) {
            throw $error;
        }
        return;
    }
    throw new RuntimeException('Unexpected accepted repair: ' . $reason);
};
// Referenced real maps, arbitrary deletion, a duplicate embedded target, and unknown destinations are rejected.
$reject($root, ['from' => 'second', 'to' => 'canonical'], $definitions, 'embedded_area_not_placeholder');
$reject($root, ['from' => 'starter', 'to' => 'missing'], $definitions, 'invalid_replacement');
$reject($root, ['from' => 'starter', 'to' => 'starter'], $definitions, 'invalid_definition');
$bad = $root;
$bad['maps'][] = $target;
$reject($bad, $request, $definitions, 'invalid_replacement');
$bad = $definitions;
$bad['area']['starter'] = $old;
$reject($root, $request, $bad, 'invalid_replacement');
$bad = $definitions;
$bad['mission']['lesson1']['active_map_id'] = 'starter';
$reject($root, $request, $bad, 'invalid_replacement');
$bad = $definitions;
$bad['mission']['later']['active_map_id'] = 'starter';
$reject($root, $request, $bad, 'embedded_area_referenced');
$bad = $definitions;
$bad['progression']['world']['areas'][] = ['area_id' => 'starter'];
$reject($root, $request, $bad, 'embedded_area_referenced');
$bad = $definitions;
unset($bad['arc_overview']);
$reject($root, $request, $bad, 'embedded_area_referenced');
$bad = $definitions;
$bad['arc_overview']['world']['stages'] = [['map_id' => 'canonical']];
$reject($root, $request, $bad, 'embedded_area_referenced');
$bad = $definitions;
$bad['arc_overview']['world']['routes'][] = ['canonical', 'starter'];
$reject($root, $request, $bad, 'embedded_area_referenced');
$bad = $definitions;
$bad['area']['canonical']['name'] = 'Unrelated';
$reject($root, $request, $bad, 'embedded_area_not_placeholder');
$bad = $root;
$bad['maps'][0]['nodes'][0]['episode_ref'] = 'lesson1';
$reject($bad, $request, $definitions, 'embedded_area_not_placeholder');
$bad = $root;
$bad['maps'][0]['routes'] = [['waiting', 'waiting']];
$reject($bad, $request, $definitions, 'embedded_area_not_placeholder');
echo "PASS embedded placeholder repair preserves authoritative destination and all other maps; unsafe removals/references rejected\n";
