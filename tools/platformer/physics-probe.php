<?php

declare(strict_types=1);

use App\Authoring\ClimbRules;
use App\Authoring\DraftError;
use App\Authoring\PlatformerPhysicsRules;
use App\Exceptions\ApiException;
use App\Validators\SavegameValidator;

require_once __DIR__ . '/../../backend/vendor/autoload.php';

$fixture = json_decode(file_get_contents(__DIR__ . '/physics-pilot.json'), true, 512, JSON_THROW_ON_ERROR);
ClimbRules::config($fixture, '/platformer');
$legacy = $fixture;
unset($legacy['physics_profile']);
ClimbRules::config($legacy, '/platformer');

$cases = [];
$case = $fixture;
$case['physics_profile']['exit_sensors'] = ['ball'];
$cases[] = $case;
$case = $fixture;
$case['physics_profile']['world']['gravity']['y'] = 5;
$cases[] = $case;
$case = $fixture;
array_pop($case['physics_profile']['art']);
$cases[] = $case;
$case = $fixture;
$case['physics_profile']['world']['bodies'][0]['kind'] = 'kinematic';
$cases[] = $case;
$case = $fixture;
$case['level'][6][4] = '=';
$cases[] = $case;
$case = $fixture;
$case['physics_profile']['world']['bodies'][0]['position']['x'] = 100;
$cases[] = $case;
$case = $fixture;
$case['physics_profile']['world']['bodies'][0]['id'] = 'terrain_4_8';
$cases[] = $case;
foreach ($cases as $i => $case) {
    try {
        ClimbRules::config($case, '/platformer');
        throw new RuntimeException("Invalid Platformer case $i was accepted.");
    } catch (DraftError) {
    }
}

$save = json_decode(file_get_contents(__DIR__ . '/physics-pilot-replay.json'), true, 512, JSON_THROW_ON_ERROR);
$replay = json_decode($save['platformerPhysics'], true, 512, JSON_THROW_ON_ERROR);
$validator = new SavegameValidator();
$release = new ReflectionMethod($validator, 'release');
$validate = static fn (array $interaction) => $release->invoke(
    $validator,
    ['worldProgress' => ['version' => 5, 'releaseId' => 'lab-release'], 'run' => ['cursor' => ['interaction' => $interaction]]],
    5
);
if (!PlatformerPhysicsRules::validReplay($save['platformerPhysics']) || $validate(['climb' => $save]) !== 'lab-release') {
    throw new RuntimeException('actual Platformer checkpoint rejected');
}
$legacy = $save;
unset($legacy['platformerPhysics']);
if ($validate(['climb' => $legacy]) !== 'lab-release') {
    throw new RuntimeException('legacy checkpoint rejected');
}
$invalid = [
    array_replace($replay, ['ticks' => 54001]),
    array_replace($replay, ['pushes' => [$replay['pushes'][0], $replay['pushes'][0]]]),
    array_replace($replay, ['pushes' => [[1, 'ball', 1, 25, 0, 0]]]),
    array_replace($replay, ['pushes' => [[0, 'ball', 1, 999, 0, 0]]]),
    $replay + ['untrustedSnapshot' => 'bad'],
];
foreach ($invalid as $i => $value) {
    $raw = json_encode($value, JSON_THROW_ON_ERROR);
    if (PlatformerPhysicsRules::validReplay($raw)) {
        throw new RuntimeException("invalid physics replay $i accepted");
    }
    try {
        $validate(['climb' => array_replace($save, ['platformerPhysics' => $raw])]);
        throw new RuntimeException("invalid physics save $i accepted");
    } catch (\Exception $error) {
        if (!$error instanceof ApiException) {
            throw $error;
        }
    }
}
echo 'PASS backend authoring and actual save validator: valid pilot, legacy, ' . count($cases) . ' invalid configurations, ' . count($invalid) . " invalid saves.\n";

// Optional authored landing art: real platformer schema and standard release-owned sprite reference.
$look = ['hero' => ['idle' => ['sprite' => 'nox-idle.webp'], 'landing' => ['sprite' => 'nox-land.webp']]];
$schema = \App\Mcp\ContentSchemaCatalog::describe('mission', 2)['schema']->{'$defs'};
\App\Authoring\DefinitionSchema::validate($schema, 'platformer_look', $look, '/look');
\App\Authoring\DefinitionSchema::validate($schema, 'platformer_look', ['hero' => ['idle' => ['sprite' => 'nox-idle.webp']]], '/look');
$refs = iterator_to_array(\App\Authoring\DraftValidator::media(['look' => $look], '/events/0/config', 'mission'), false);
if (!in_array(['/events/0/config/look/hero/landing/sprite', 'nox-land.webp', 'sprite'], $refs, true)) {
    throw new RuntimeException('Landing art is not a protected sprite');
}
foreach ([[], ['prop' => 'nox-land.webp'], ['sprite' => 'https://external.example/nox.webp']] as $bad) {
    try {
        \App\Authoring\DefinitionSchema::validate($schema, 'platformer_look', ['hero' => ['landing' => $bad]], '/look');
        throw new RuntimeException('Invalid landing art accepted');
    } catch (DraftError) {
    }
}
echo "Optional landing frame schema, protected sprite role and legacy compatibility PASS.\n";
