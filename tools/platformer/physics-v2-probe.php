<?php

declare(strict_types=1);

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($file)) {
            require $file;
        }
    }
});

use App\Authoring\ClimbRules;
use App\Authoring\DraftError;
use App\Authoring\PlatformerPhysicsRules;
use App\Mcp\ContentSchemaCatalog;

function check(bool $valid, string $label): void
{
    if (!$valid) {
        throw new RuntimeException($label);
    }
}

function rejects(callable $run, string $label): void
{
    try {
        $run();
    } catch (DraftError) {
        return;
    }
    throw new RuntimeException('Invalid profile accepted: ' . $label);
}

$fixtures = ['tower', 'roofs-figure', 'roofs-stick', 'staff-brace', 'staff-push'];
foreach ($fixtures as $name) {
    $fixture = json_decode(file_get_contents(__DIR__ . "/v2/$name.json"), true, 512, JSON_THROW_ON_ERROR);
    ClimbRules::config($fixture, '/platformer');
    check($fixture['physics_profile']['version'] === 2, "fixture $name is v2");
}

$defs = ContentSchemaCatalog::describe('mission', 2)['schema']->{'$defs'};
check(isset($defs->platformer_physics_profile_v2), 'schema v2 definition present');
$base = json_decode(file_get_contents(__DIR__ . '/v2/tower.json'), true, 512, JSON_THROW_ON_ERROR);
$mutate = static function (callable $change) use ($base): array {
    $case = $base;
    $change($case);

    return $case;
};
$cases = [
    'unbekannter Ankermodus' => static function (array &$c): void {
        $c['physics_profile']['anchors'][0]['mode'] = 'wall';
    },
    'Zuganker an festem Körper' => static function (array &$c): void {
        $c['physics_profile']['anchors'][4]['local'] = ['x' => 0, 'y' => 0];
        $c['physics_profile']['anchors'][4]['position'] = ['x' => 6, 'y' => 6.4];
        $c['physics_profile']['anchors'][4]['mode'] = 'pull';
        unset($c['physics_profile']['anchors'][4]['body'], $c['physics_profile']['anchors'][4]['local']);
    },
    'doppelte Anker-ID' => static function (array &$c): void {
        $c['physics_profile']['anchors'][1]['id'] = 'a1';
    },
    'Werkzeug ohne Seileinstellungen' => static function (array &$c): void {
        unset($c['physics_profile']['movement']['rope']);
    },
    'Pfad auf dynamischem Körper' => static function (array &$c): void {
        $c['physics_profile']['paths'][0]['body'] = 'load';
    },
    'Schalter an Pivot-Anker' => static function (array &$c): void {
        $c['physics_profile']['switches'][] = ['id' => 's1', 'anchor' => 'a1', 'hold' => 'toggle'];
    },
    'Austritt ohne Sensor' => static function (array &$c): void {
        $c['physics_profile']['exits'][0]['sensor'] = 'load';
    },
    'reservierte Körper-ID' => static function (array &$c): void {
        $c['physics_profile']['world']['bodies'][1]['id'] = 'staff_extra';
    },
    'Anker mit Position und Körper' => static function (array &$c): void {
        $c['physics_profile']['anchors'][0]['body'] = 'load';
        $c['physics_profile']['anchors'][0]['local'] = ['x' => 0, 'y' => 0];
    },
    'Aktion tool bei Werkzeug none' => static function (array &$c): void {
        $c['physics_profile']['movement']['tool'] = 'none';
        $c['physics_profile']['movement']['actions'] = ['move', 'jump', 'tool'];
        unset($c['physics_profile']['movement']['rope']);
    },
];
foreach ($cases as $label => $change) {
    rejects(static fn () => ClimbRules::config($mutate($change), '/platformer'), $label);
}

$hash = str_repeat('ab', 32);
$validReplay = json_encode(['version' => 2, 'hash' => $hash, 'ticks' => 2, 'start' => [2, 13], 'inputs' => [[1, 0, 0, 0, 0], [2, 8, -2, 4, 2]]], JSON_THROW_ON_ERROR);
check(PlatformerPhysicsRules::validReplay($validReplay), 'valid v2 replay accepted');
$badReplays = [
    json_encode(['version' => 2, 'hash' => $hash, 'ticks' => 2, 'start' => [2, 13], 'inputs' => [[0, 0, 0, 0, 0]]], JSON_THROW_ON_ERROR),
    json_encode(['version' => 2, 'hash' => $hash, 'ticks' => 2, 'start' => [2, 13], 'inputs' => [[1, 9, 0, 0, 0]]], JSON_THROW_ON_ERROR),
    json_encode(['version' => 2, 'hash' => $hash, 'ticks' => 2, 'start' => [2, 13], 'inputs' => [[1, 0, 0, 9, 0]]], JSON_THROW_ON_ERROR),
    json_encode(['version' => 2, 'hash' => $hash, 'ticks' => 2, 'start' => [2, 13], 'inputs' => [[1, 0, 0, 0, 8]]], JSON_THROW_ON_ERROR),
    json_encode(['version' => 2, 'hash' => $hash, 'ticks' => 2, 'start' => [2, 40], 'inputs' => []], JSON_THROW_ON_ERROR),
    json_encode(['version' => 2, 'hash' => $hash, 'ticks' => 2, 'start' => [2, 13], 'inputs' => [], 'extra' => 1], JSON_THROW_ON_ERROR),
    json_encode(['version' => 2, 'hash' => $hash, 'ticks' => 2, 'start' => [2, 13], 'inputs' => [[2, 0, 0, 0, 0], [2, 0, 0, 0, 0]]], JSON_THROW_ON_ERROR),
];
foreach ($badReplays as $index => $replay) {
    check(!PlatformerPhysicsRules::validReplay($replay), "invalid v2 replay $index rejected");
}
$legacy = json_decode(file_get_contents(__DIR__ . '/physics-pilot-replay.json'), true, 512, JSON_THROW_ON_ERROR);
check(PlatformerPhysicsRules::validReplay($legacy['platformerPhysics']), 'legacy v1 replay still accepted');
echo "PASS 5 v2 fixtures, " . count($cases) . " rejected schema cases, v2 replay bounds, v1 compatibility\n";
