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

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\HillRules;
use App\Mcp\ContentSchemaCatalog;

function sailCheck(bool $valid, string $label): void
{
    if (!$valid) {
        throw new RuntimeException($label);
    }
}

function sailRejects(callable $run, string $label): void
{
    try {
        $run();
    } catch (DraftError) {
        return;
    }
    throw new RuntimeException('Invalid sailing profile accepted: ' . $label);
}

$defs = ContentSchemaCatalog::describe('mission', 2)['schema']->{'$defs'};
sailCheck(isset($defs->hill_climb_config->properties->sailing), 'sailing schema present');
sailCheck(isset($defs->water_definition), 'shared water definition present');
$capabilities = ContentSchemaCatalog::capabilities();
sailCheck(str_contains(json_encode($capabilities['event_types']['hill_climb']), 'hill-sailing-v1'), 'capabilities expose sailing profile');
sailCheck(str_contains(json_encode($capabilities['event_types']['platformer']), 'plates') && str_contains(json_encode($capabilities['event_types']['platformer']), 'fluid'), 'capabilities expose platformer phase-4 extensions');
$fixtures = ['sailing-pursuit', 'sailing-projectiles'];
foreach ($fixtures as $name) {
    $config = json_decode(file_get_contents(__DIR__ . "/$name.json"), true, 512, JSON_THROW_ON_ERROR);
    DefinitionSchema::validate($defs, 'hill_climb_config', $config, '/hill');
    HillRules::check($config, '/hill');
    sailCheck($config['physics_profile'] === 'hill-sailing-v1' && isset($config['sailing']['water']['waves']), "fixture $name valid");
}
$base = json_decode(file_get_contents(__DIR__ . '/sailing-pursuit.json'), true, 512, JSON_THROW_ON_ERROR);
$projectiles = json_decode(file_get_contents(__DIR__ . '/sailing-projectiles.json'), true, 512, JSON_THROW_ON_ERROR);
$mutate = static function (array $source, callable $change): array {
    $case = $source;
    $change($case);

    return $case;
};
$accept = static function (array $case): void {
    global $defs;
    DefinitionSchema::validate($defs, 'hill_climb_config', $case, '/hill');
    HillRules::check($case, '/hill');
};
$cases = [
    'Aufrüstung erlaubt' => [$base, static function (array &$c): void { $c['allow_upgrades'] = true; }],
    'Münzpflicht' => [$base, static function (array &$c): void { $c['coins'] = [['x' => 5, 'y' => 1, 'value' => 1]]; }],
    'kein physischer Wellenzug' => [$base, static function (array &$c): void {
        foreach ($c['sailing']['water']['waves'] as &$wave) { $wave['physical'] = false; }
        unset($wave);
    }],
    'doppelter Auflagepunkt' => [$base, static function (array &$c): void { $c['sailing']['support_points'][1] = $c['sailing']['support_points'][0]; }],
    'Bug nicht vor Heck' => [$base, static function (array &$c): void {
        $c['sailing']['support_points'] = [['id' => 'bow', 'x' => -1, 'y' => -0.3], ['id' => 'stern', 'x' => 1, 'y' => -0.3]];
    }],
    'erste sichere Marke nach Start' => [$base, static function (array &$c): void { $c['sailing']['safe_marks'][0]['x'] = 5; }],
    'Verfolgung und Projektile zugleich' => [$base, static function (array &$c): void {
        $c['sailing']['projectiles'] = [['id' => 'v', 'at_x' => 14, 'warn_ticks' => 60, 'flight_ticks' => 30, 'from' => ['x' => 28, 'y' => 8], 'to' => ['x' => 18, 'y' => 1.4], 'radius' => 1]];
    }],
    'Durchbruch ohne Grenze' => [$projectiles, static function (array &$c): void { unset($c['sailing']['breakthrough']); }],
    'Durchbruch vor dem Ziel' => [$projectiles, static function (array &$c): void { $c['sailing']['breakthrough']['x'] = 20; }],
    'Salve vor dem Start' => [$projectiles, static function (array &$c): void { $c['sailing']['projectiles'][0]['at_x'] = 0; }],
    'Paddel außerhalb der Grenzen' => [$base, static function (array &$c): void { $c['sailing']['paddle'] = ['boost_ticks' => 90, 'charge_ticks' => 300, 'thrust_factor' => 0.5]; }],
    'Strömung nicht aufsteigend' => [$base, static function (array &$c): void {
        $c['sailing']['water']['flows'] = [['id' => 'b', 'from_x' => 4, 'to_x' => 6, 'vx' => 1], ['id' => 'a', 'from_x' => 2, 'to_x' => 5, 'vx' => 1]];
    }],
    'Hindernisse überlappend' => [$base, static function (array &$c): void {
        $c['sailing']['obstacles'] = [['id' => 'a', 'from_x' => 2, 'to_x' => 4, 'slow' => 0.5], ['id' => 'b', 'from_x' => 3, 'to_x' => 5, 'slow' => 0.5]];
    }],
    'doppelte Routen-Kennung' => [$base, static function (array &$c): void { $c['sailing']['routes'] = ['a', 'a']; }],
    'unbekanntes Feld in sailing' => [$base, static function (array &$c): void { $c['sailing']['extra'] = true; }],
    'gemischtes Radprofil' => [$base, static function (array &$c): void { $c['rigid_vehicle_art'] = ['body_asset_id' => 'a.png', 'rear_tire_asset_id' => 'b.png', 'front_tire_asset_id' => 'b.png', 'suspension_asset_id' => 'c.png']; }],
];
foreach ($cases as $label => [$source, $change]) {
    sailRejects(static fn () => $accept($mutate($source, $change)), $label);
}
echo 'PASS ' . count($fixtures) . ' sailing fixtures, ' . count($cases) . " rejected schema and rule cases\n";
