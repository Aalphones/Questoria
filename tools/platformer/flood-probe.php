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

function floodCheck(bool $valid, string $label): void
{
    if (!$valid) {
        throw new RuntimeException($label);
    }
}

function floodRejects(callable $run, string $label): void
{
    try {
        $run();
    } catch (DraftError) {
        return;
    }
    throw new RuntimeException('Invalid profile accepted: ' . $label);
}

$fixtures = ['flood-switch', 'flood-momentary'];
foreach ($fixtures as $name) {
    $fixture = json_decode(file_get_contents(__DIR__ . "/v3/$name.json"), true, 512, JSON_THROW_ON_ERROR);
    ClimbRules::config($fixture, '/platformer');
    floodCheck($fixture['physics_profile']['version'] === 2, "fixture $name is v2");
}
$defs = ContentSchemaCatalog::describe('mission', 2)['schema']->{'$defs'};
floodCheck(isset($defs->water_definition), 'shared water definition present in schema');
$base = json_decode(file_get_contents(__DIR__ . '/v3/flood-switch.json'), true, 512, JSON_THROW_ON_ERROR);
$mutate = static function (callable $change) use ($base): array {
    $case = $base;
    $change($case);

    return $case;
};
$cases = [
    'Ausgangsalternative nennt unbekannten Schalter' => static function (array &$c): void {
        $c['physics_profile']['exits'][0]['alternatives'][0]['switches'] = ['missing'];
    },
    'Ausgangsalternative nennt unbekanntes Ziel' => static function (array &$c): void {
        $c['physics_profile']['exits'][0]['alternatives'][1]['targets'] = ['missing'];
    },
    'Platte auf nicht-sensorischem Körper' => static function (array &$c): void {
        $c['physics_profile']['plates'][0]['sensor'] = 'post';
    },
    'doppelte Platten-ID mit Schalter' => static function (array &$c): void {
        $c['physics_profile']['switches'][] = ['id' => 'plate_latch', 'anchor' => 'missing', 'hold' => 'toggle'];
    },
    'Bruch an unbekanntem Gelenk' => static function (array &$c): void {
        $c['physics_profile']['breaks'][0]['joint'] = 'missing';
    },
    'Bruch mit Tick außerhalb der Grenze' => static function (array &$c): void {
        $c['physics_profile']['breaks'][0]['at_tick'] = 60000;
    },
    'Wasser ohne physischen Wellenzug' => static function (array &$c): void {
        foreach ($c['physics_profile']['fluid']['water']['waves'] as &$wave) {
            $wave['physical'] = false;
        }
        unset($wave);
    },
    'Pegelkurve nicht aufsteigend' => static function (array &$c): void {
        $c['physics_profile']['fluid']['water']['level'][1]['tick'] = 0;
    },
    'Strömungsabschnitte überlappend' => static function (array &$c): void {
        $c['physics_profile']['fluid']['water']['flows'][] = ['id' => 'zwei', 'from_x' => 7, 'to_x' => 9, 'vx' => 1];
    },
    'Schwimmendes Objekt kein dynamischer Körper' => static function (array &$c): void {
        $c['physics_profile']['fluid']['floaters'][0]['body'] = 'post';
    },
    'unbekanntes Feld in Platte' => static function (array &$c): void {
        $c['physics_profile']['plates'][0]['extra'] = true;
    },
];
foreach ($cases as $label => $change) {
    floodRejects(static fn () => ClimbRules::config($mutate($change), '/platformer'), $label);
}

$hash = str_repeat('cd', 32);
$swimReplay = json_encode(['version' => 2, 'hash' => $hash, 'ticks' => 2, 'start' => [2, 2], 'inputs' => [[1, 0, 0, 8, 1], [2, 1, -1, 0, 0]]], JSON_THROW_ON_ERROR);
floodCheck(PlatformerPhysicsRules::validReplay($swimReplay), 'valid swim replay mode accepted');
$badMode = json_encode(['version' => 2, 'hash' => $hash, 'ticks' => 2, 'start' => [2, 2], 'inputs' => [[1, 0, 0, 9, 0]]], JSON_THROW_ON_ERROR);
floodCheck(!PlatformerPhysicsRules::validReplay($badMode), 'invalid mode 9 rejected');
echo 'PASS ' . count($fixtures) . ' v3 fixtures, ' . count($cases) . " rejected schema cases, swim replay mode\n";
