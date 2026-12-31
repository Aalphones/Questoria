<?php
declare(strict_types=1);

use App\Authoring\DraftBatch;
use App\Authoring\DraftError;
use App\Authoring\StrategyRules;
use App\Mcp\Registry;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($path)) {
            require $path;
        }
    }
});

$mapPaths = new ReflectionMethod(Registry::class, 'typedPaths');
$guard = new ReflectionMethod(Registry::class, 'checkSource');
$allow = static function (string $tool, array $args) use ($mapPaths, $guard): void {
    $guard->invoke(null, $args, '', $mapPaths->invoke(null, $tool, $args));
};
$deny = static function (string $tool, array $args, string $where) use ($allow): void {
    try {
        $allow($tool, $args);
    } catch (DraftError $e) {
        if ($e->getMessage() !== 'invalid_source' || $e->path !== $where) {
            throw new RuntimeException("Unexpected guard failure: {$e->getMessage()} at {$e->path}", 0, $e);
        }
        return;
    }
    throw new RuntimeException("Source guard accepted prohibited input: $where");
};

$config = json_decode(file_get_contents(__DIR__ . '/sphaerenbruch-config.json'), true, flags: JSON_THROW_ON_ERROR);
$game = ['kind' => 'strategy_simulation', 'config' => $config, 'rewards' => ['win' => ['win'], 'loss' => ['loss'], 'draw' => ['draw']]];
$world = [
    'theme_id' => 'sphaerenbruch', 'title' => 'Sphärenbruch', 'subject' => 'Fantasy-MOBA',
    'art_style' => 'Original painted fantasy arena art.', 'schema_version' => 2,
    'world_type' => 'single_game', 'single_game' => $game,
];
$upgrade = ['op' => 'upgrade_world', 'definition' => ['single_game' => $game]];
$create = ['op' => 'create_world', 'definition' => $world];
$mission = ['events' => [['type' => 'strategy_simulation', 'config' => $config]]];
$allow('create_world', ['definition' => $world]);
$allow('apply_changes', ['operations' => [$create]]);
$allow('apply_changes', ['operations' => [$upgrade]]);
$allow('upsert_mission', ['definition' => $mission]);
$allow('apply_changes', ['operations' => [['op' => 'upsert_mission', 'definition' => $mission]]]);
// The source guard remains followed by the real draft/schema/semantic check.
$entries = iterator_to_array((new DraftBatch('sphaerenbruch', [$upgrade], $world))->entries());
if (count($entries) !== 1 || $entries[0][2]['single_game']['config'] !== $config) {
    throw new RuntimeException('DraftBatch changed the valid MOBA config');
}
StrategyRules::check($entries[0][2]['single_game']['config'], '/world/single_game/config');

$lane = '/definition/single_game/config/moba/lanes/0/path';
foreach ([
    '/etc/passwd', 'C:\\private\\file.json', 'file:///secret', ['../private.json'],
    [['x' => 1, 'y' => 2]],
    array_fill(0, 33, ['x' => 1, 'y' => 2]),
    [['x' => 1, 'y' => 2], ['x' => '3', 'y' => 4]],
    [['x' => 1, 'y' => 2], ['x' => 3, 'y' => 128]],
    [['x' => 1, 'y' => 2], ['x' => -1, 'y' => 4]],
    [['x' => 1, 'y' => 2], ['x' => 1.5, 'y' => 4]],
    [[1, 2], [3, 4]],
    [['x' => 1, 'y' => 2, 'file_path' => 'x'], ['x' => 3, 'y' => 4]],
] as $malformed) {
    $bad = $world;
    $bad['single_game']['config']['moba']['lanes'][0]['path'] = $malformed;
    $deny('create_world', ['definition' => $bad], $lane);
}
$bad = $world;
$bad['single_game']['kind'] = 'micro_rally';
$deny('create_world', ['definition' => $bad], $lane);
$bad = $world;
$bad['single_game']['config']['moba']['lanes'][] = $config['moba']['lanes'][0];
$deny('create_world', ['definition' => $bad], $lane);
$bad = $world;
$bad['single_game']['config']['path'] = [['x' => 1, 'y' => 2], ['x' => 3, 'y' => 4]];
$deny('create_world', ['definition' => $bad], '/definition/single_game/config/path');
$bad = $world;
$bad['single_game']['config']['moba']['lanes'][0]['owner_id'] = 'somebody';
$deny('create_world', ['definition' => $bad], '/definition/single_game/config/moba/lanes/0/owner_id');
$bad = $world;
$bad['single_game']['config']['moba']['lanes'][0]['extra'] = '/etc/passwd';
$deny('create_world', ['definition' => $bad], '/definition/single_game/config/moba/lanes/0/extra');
$deny('apply_changes', ['operations' => [['op' => 'upsert_content', 'kind' => 'world', 'definition' => $world]]], '/operations/0/definition/single_game/config/moba/lanes/0/path');
$bad = $mission;
$bad['events'][0]['type'] = 'multiple_choice';
$deny('upsert_mission', ['definition' => $bad], '/definition/events/0/config/moba/lanes/0/path');

$gesture = ['events' => [['type' => 'gesture', 'config' => ['path' => [[0, 0.1], [1, 0.9]]]]]];
$spell = ['events' => [['type' => 'platformer', 'config' => ['spells' => [['path' => [[0, 0.1], [1, 0.9]]]]]]]];
$allow('upsert_mission', ['definition' => $gesture]);
$allow('upsert_mission', ['definition' => $spell]);
$gesture['events'][0]['config']['path'] = [['x' => 0, 'y' => 1], ['x' => 1, 'y' => 0]];
$deny('upsert_mission', ['definition' => $gesture], '/definition/events/0/config/path');
$spell['events'][0]['config']['spells'][0]['path'] = 'file:///secret';
$deny('upsert_mission', ['definition' => $spell], '/definition/events/0/config/spells/0/path');

echo "MOBA source guard: named world create/upgrade and strategy mission pass; malformed, unrelated, file and owner paths rejected; original gesture/spell guard unchanged.\n";
