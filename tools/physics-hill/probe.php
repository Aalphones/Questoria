<?php

declare(strict_types=1);

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Authoring\HillRules;
use App\Authoring\PhysicsCoreRules;
use App\Mcp\ContentSchemaCatalog;
use App\Exceptions\ApiException;
use App\Validators\SavegameValidator;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($path)) {
            require $path;
        }
    }
});

$legacy = json_decode(file_get_contents(__DIR__ . '/lab-tractor.json'), true, 512, JSON_THROW_ON_ERROR);
$valid = array_replace($legacy, [
    'physics_profile' => 'hill-rigid-v1',
    'brake_control' => true,
    'rigid_vehicle_art' => ['body_asset_id' => 'fixture-body.png', 'rear_tire_asset_id' => 'fixture-rear.png', 'front_tire_asset_id' => 'fixture-front.png', 'suspension_asset_id' => 'fixture-suspension.png', 'body_width' => 3.35, 'body_pivot' => ['x' => .5, 'y' => .65]],
]);
$schema = ContentSchemaCatalog::describe('mission', 2)['schema']->{'$defs'};
$check = static function (array $c) use ($schema): void {
    DefinitionSchema::validate($schema, 'hill_climb_config', $c, '/hill');
    HillRules::check($c, '/hill');
};
$check($legacy);
$check($valid);
$trailer = array_replace($valid, [
    'rigid_trailer' => ['body_asset_id' => 'trailer-body.png', 'tire_asset_id' => 'trailer-wheel.png', 'suspension_asset_id' => 'fixture-suspension.png', 'body_width' => 3, 'body_pivot' => ['x' => .5, 'y' => .5], 'mount_extension' => .2],
    'rigid_rider' => ['sprite' => 'sam-rider.png', 'anchor' => ['x' => -.67, 'y' => .95], 'pivot' => ['x' => .5, 'y' => .8], 'width' => .72],
]);
$check($trailer);
$roller = array_replace($valid, [
    'rigid_tuning' => ['wheel_halfbase' => .802, 'wheel_radius' => .22, 'wheel_attach_y' => -.42, 'idle_brake' => 120, 'max_speed' => 7],
    'sound_profile' => ['mode' => 'rolling', 'landing_asset_id' => 'plastic.wav'],
]);
$check($roller);
$mount = $legacy;
$mount['physics_profile'] = 'hill-mount-v1';
$mount['vehicle_kind'] = 'mount';
$mount['allow_upgrades'] = false;
$mount['brake_control'] = true;
$mount['max_ticks'] = 10800;
foreach (['body', 'head', 'tail', 'rider'] as $name) {
    $mount['rigid_mount_art'][$name] = ['sprite' => "mount-$name.png", 'width' => 1.2, 'pivot' => ['x' => .5, 'y' => .5]];
}
foreach (['fore_upper', 'fore_lower', 'fore_hoof', 'hind_upper', 'hind_lower', 'hind_hoof'] as $name) {
    $mount['rigid_mount_art'][$name] = ['sprite' => "mount-$name.png", 'top' => ['x' => .5, 'y' => .15], 'bottom' => ['x' => .5, 'y' => .85]];
}
$mount['rigid_mount_art']['rider']['anchor'] = ['x' => .12, 'y' => .5];
$check($mount);
$mountRefs = [];
foreach (DraftValidator::media($mount, '/events/0/config', 'mission') as [$path, $id, $role]) {
    if (str_contains($path, '/rigid_mount_art/')) {
        $mountRefs[$id] = $role;
    }
}
if (count($mountRefs) !== 10 || array_unique(array_values($mountRefs)) !== ['sprite']) {
    throw new RuntimeException('Mount separate protected part refs missing');
}

$parts = [];
foreach (DraftValidator::media($trailer, '/events/0/config', 'mission') as [$path, $id, $role]) {
    if (str_contains($path, '/rigid_trailer/') || str_contains($path, '/rigid_rider/')) {
        $parts[$id] = $role;
    }
}
if (count($parts) !== 4 || array_unique(array_values($parts)) !== ['sprite']) {
    throw new RuntimeException('Independent trailer and rider sprite roles not recognized');
}

$invalid = [
    array_replace($valid, ['physics_profile' => 'fake']),
    array_replace($valid, ['vehicle_kind' => 'mount']),
    array_replace($valid, ['brake_control' => false]),
    array_replace($valid, ['mode' => 'endless']),
    array_replace($valid, ['rigid_tuning' => ['mass' => 100]]),
    array_replace($valid, ['rigid_vehicle_art' => array_replace($valid['rigid_vehicle_art'], ['body_asset_id' => $valid['rigid_vehicle_art']['rear_tire_asset_id']])]),
    array_replace($valid, ['rigid_vehicle_art' => array_replace($valid['rigid_vehicle_art'], ['body_asset_id' => 'invalid.svg'])]),
    array_replace($valid, ['track' => [['x' => 0, 'y' => 0], ['x' => 2, 'y' => 1], ['x' => 220, 'y' => 10]]]),
    array_replace($valid, ['track' => [['x' => 0, 'y' => 0], ['x' => 20, 'y' => 4], ['x' => 220, 'y' => 10]]]),
    array_replace($valid, ['track' => [['x' => 0, 'y' => 0], ['x' => 20, 'y' => 0], ['x' => 451, 'y' => 10]]]),
];
$invalid[] = array_replace($trailer, ['rigid_trailer' => array_replace($trailer['rigid_trailer'], ['body_asset_id' => $valid['rigid_vehicle_art']['body_asset_id']])]);
$invalid[] = array_replace($trailer, ['rigid_trailer' => array_replace($trailer['rigid_trailer'], ['mass' => 100])]);
$invalid[] = array_replace($trailer, ['rigid_rider' => array_replace($trailer['rigid_rider'], ['anchor' => ['x' => 5, 'y' => 0]])]);
$invalid[] = array_replace($mount, ['vehicle_kind' => 'wheeled']);
$invalid[] = array_replace($mount, ['rigid_vehicle_art' => $valid['rigid_vehicle_art']]);
$invalid[] = array_replace($mount, ['allow_upgrades' => true]);
$brokenMount = $mount;
$brokenMount['rigid_mount_art']['hind_hoof']['bottom']['y'] = .20;
$invalid[] = $brokenMount;
$invalid[] = array_replace($trailer, ['rigid_trailer' => array_replace($trailer['rigid_trailer'], ['mount_extension' => .6])]);
$mountBadAnchor = $mount;
$mountBadAnchor['rigid_mount_art']['rider']['anchor']['x'] = 3;
$invalid[] = $mountBadAnchor;
$invalid[] = array_replace($valid, ['rigid_tuning' => ['suspension_travel' => 1.3]]);
$invalid[] = array_replace($roller, ['rigid_tuning' => ['wheel_radius' => .12]]);
$invalid[] = array_replace($roller, ['rigid_tuning' => ['wheel_halfbase' => 2]]);
$invalid[] = array_replace($roller, ['rigid_tuning' => ['idle_brake' => 300]]);
$invalid[] = array_replace($roller, ['sound_profile' => ['mode' => 'rolling', 'step_asset_id' => 'hoof.wav']]);
$noArt = $valid;
unset($noArt['rigid_vehicle_art']);
$invalid[] = $noArt;
$noProfile = $valid;
unset($noProfile['physics_profile']);
$invalid[] = $noProfile;
foreach ($invalid as $i => $value) {
    try {
        $check($value);
        throw new RuntimeException("Invalid Hill config $i accepted");
    } catch (DraftError) {
    }
}
$refs = [];
foreach (DraftValidator::media($valid, '/events/0/config', 'mission') as [$path, $id, $role]) {
    if (str_contains($path, '/rigid_vehicle_art/')) {
        $refs[$id] = $role;
    }
}
if (count($refs) !== 4 || array_unique(array_values($refs)) !== ['sprite']) {
    throw new RuntimeException('Hill registered layer roles not validated');
}
echo "Actual Hill authoring accepts legacy and rigid fixture; rejects " . count($invalid) . " invalid variants and validates all four sprite references.\n";

$world = [
    'version' => 1, 'dimension' => 2, 'gravity' => ['x' => 0, 'y' => -9.81],
    'materials' => [['id' => 'soil', 'density' => 1, 'friction' => 1, 'restitution' => 0]],
    'bodies' => [['id' => 'track', 'kind' => 'static', 'position' => ['x' => 0, 'y' => 0], 'rotation' => 0, 'shape' => ['kind' => 'polyline', 'vertices' => [['x' => 2, 'y' => 0], ['x' => 0, 'y' => 0]], 'oneSided' => true], 'material' => 'soil']],
    'joints' => [],
];
PhysicsCoreRules::check($world, '/physics');
foreach (['dynamic', 'kinematic'] as $kind) {
    $bad = $world;
    $bad['bodies'][0]['kind'] = $kind;
    try {
        PhysicsCoreRules::check($bad, '/physics');
        throw new RuntimeException('Dynamic polyline accepted');
    } catch (DraftError) {
    }
}
$bad = $world;
$bad['bodies'][0]['shape']['vertices'][1] = ['x' => 2, 'y' => 0];
try {
    PhysicsCoreRules::check($bad, '/physics');
    throw new RuntimeException('Duplicate polyline point accepted');
} catch (DraftError) {
}
echo "Actual shared static polyline contract PASS.\n";

$validator = new SavegameValidator();
$checkSave = new ReflectionMethod($validator, 'hillCheckpoint');
$actions = [['type' => 'start'], ['type' => 'drive', 'ticks' => 600, 'gas' => true, 'brake' => false, 'nitro' => false]];
$rigid = json_encode(['profile' => 'hill-rigid-v1', 'actions' => $actions], JSON_THROW_ON_ERROR);
$checkSave->invoke($validator, $rigid);
$mountRaw = json_encode(['profile' => 'hill-mount-v1', 'actions' => $actions], JSON_THROW_ON_ERROR);
$checkSave->invoke($validator, $mountRaw);
$checkSave->invoke($validator, json_encode($actions, JSON_THROW_ON_ERROR), false);
$release = new ReflectionMethod($validator, 'release');
$validate = static fn (mixed $raw) => $release->invoke($validator, ['worldProgress' => ['version' => 5, 'releaseId' => 'lab-release'], 'run' => ['cursor' => ['interaction' => ['hillState' => $raw]]]], 5);
if ($validate($rigid) !== 'lab-release' || $validate($mountRaw) !== 'lab-release') {
    throw new RuntimeException('Actual release-bound save invalid');
}
try {
    $checkSave->invoke($validator, $rigid, false);
    throw new RuntimeException('Rigid log accepted by legacy single-game validator');
} catch (ApiException) {
}
foreach ([
    ['profile' => 'unknown', 'actions' => $actions],
    ['profile' => 'hill-rigid-v1', 'actions' => $actions, 'wallet' => 1e6],
    ['profile' => 'hill-rigid-v1', 'actions' => [['type' => 'drive', 'ticks' => 601, 'gas' => true, 'brake' => false, 'nitro' => false]]],
] as $bad) {
    try {
        $validate(json_encode($bad, JSON_THROW_ON_ERROR));
        throw new RuntimeException('Invalid rigid checkpoint accepted');
    } catch (ApiException) {
    }
}
echo "Actual versioned Hill replay and legacy single-game/release-bound save validation PASS.\n";
