<?php

declare(strict_types=1);

use App\Authoring\DraftError;
use App\Authoring\PhysicsCoreRules;

require_once __DIR__ . '/../../backend/vendor/autoload.php';

$fixture = json_decode(file_get_contents(__DIR__ . '/fixture.json'), true, 512, JSON_THROW_ON_ERROR);
PhysicsCoreRules::check($fixture, '/physics');
$cases = [];
$cases[] = array_replace($fixture, ['dimension' => 3]);
$cases[] = array_replace($fixture, ['unknown' => true]);
$case = $fixture;
$case['bodies'][] = $case['bodies'][0];
$cases[] = $case;
$case = $fixture;
$case['bodies'][0]['material'] = 'missing';
$cases[] = $case;
$case = $fixture;
$case['joints'][0]['a'] = 'missing';
$cases[] = $case;
$case = $fixture;
$case['joints'] = [['id' => 'bad', 'kind' => 'slider', 'a' => 'anchor', 'b' => 'pendulum', 'anchorA' => ['x' => 0, 'y' => 0], 'anchorB' => ['x' => 0, 'y' => 0], 'axis' => ['x' => .5, 'y' => .5]]];
$cases[] = $case;
$case = $fixture;
$case['bodies'] = [];
for ($i = 0; $i < 65; ++$i) {
    $case['bodies'][] = array_replace($fixture['bodies'][1], ['id' => 'b' . $i]);
}
$case['joints'] = [];
$cases[] = $case;
foreach ($cases as $i => $case) {
    try {
        PhysicsCoreRules::check($case, '/physics');
        throw new RuntimeException("Invalid physics case $i was accepted.");
    } catch (DraftError) {
    }
}
echo "Physics shared closed schema: valid fixture accepted, " . count($cases) . " invalid variants rejected.\n";

$replay = [
    'identity' => ['version' => 1, 'dimension' => 2, 'backend' => 'rapier2d-deterministic-compat', 'solverVersion' => '0.21.0', 'configHash' => str_repeat('a', 64)],
    'ticks' => 480,
    'batches' => [['tick' => 1, 'actions' => [['kind' => 'impulse', 'body' => 'ball', 'vector' => ['x' => 1, 'y' => 0]]]]],
];
$raw = json_encode($replay, JSON_THROW_ON_ERROR);
$validator = new \App\Validators\SavegameValidator();
$release = new ReflectionMethod($validator, 'release');
$validate = static fn (array $interaction) => $release->invoke($validator, ['worldProgress' => ['version' => 5, 'releaseId' => 'lab-release'], 'run' => ['cursor' => ['interaction' => $interaction]]], 5);
if (!PhysicsCoreRules::validReplay($raw) || $validate(['physicsReplay' => $raw]) !== 'lab-release' || $validate([]) !== 'lab-release') {
    throw new RuntimeException('valid / legacy physics save rejected');
}
$invalid = [
    $replay + ['snapshot' => 'arbitrary wasm'],
    array_replace($replay, ['identity' => array_replace($replay['identity'], ['dimension' => 3])]),
    array_replace($replay, ['ticks' => 54001]),
    array_replace($replay, ['batches' => [$replay['batches'][0], $replay['batches'][0]]]),
    array_replace($replay, ['batches' => [['tick' => 481, 'actions' => $replay['batches'][0]['actions']]]]),
    array_replace($replay, ['batches' => [['tick' => 1, 'actions' => [['kind' => 'impulse', 'body' => 'ball', 'vector' => ['x' => 999, 'y' => 0]]]]]]),
];
foreach ($invalid as $i => $value) {
    $raw = json_encode($value, JSON_THROW_ON_ERROR);
    if (PhysicsCoreRules::validReplay($raw)) {
        throw new RuntimeException("invalid replay $i accepted");
    }
    try {
        $validate(['physicsReplay' => $raw]);
        throw new RuntimeException("invalid save $i accepted");
    } catch (\App\Exceptions\ApiException) {
    }
}
echo "Physics actual release-bound save validator: valid, legacy, malformed replay checks PASS.\n";
