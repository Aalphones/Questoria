<?php
declare(strict_types=1);

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($path)) {
            require $path;
        }
    }
});

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Authoring\RallyRules;
use App\Validators\SavegameValidator;

function expect(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

$base = dirname(__DIR__, 2);
$configs = json_decode(file_get_contents(__DIR__ . '/actual-course-fixtures.json'), true, 512, JSON_THROW_ON_ERROR);
$catalog = json_decode(file_get_contents($base . '/data/_authoring/schemas/v2/mechanics.json'), true, 512, JSON_THROW_ON_ERROR);
$mission = $catalog['mechanics']['micro_rally']['examples']['diorama_materialien']['operations'][0]['definition'];

foreach ($configs as $config) {
    $mission['events'][0]['config'] = $config;
    DefinitionSchema::check('mission', $mission, '/mission', 2);
    RallyRules::check($config, '/config');
    $config['physics_profile'] = 'rc-rigid-v1';
    $mission['events'][0]['config'] = $config;
    DefinitionSchema::check('mission', $mission, '/mission', 2);
    RallyRules::check($config, '/config');
}
$config['vehicles'][0]['rally_body_sprite'] = 'body.webp';
$config['vehicles'][0]['rally_tire_sprite'] = 'tire.webp';
$config['vehicles'][0]['rally_suspension_sprite'] = 'sprung.webp';
$mission['events'][0]['config'] = $config;
DefinitionSchema::check('mission', $mission, '/mission', 2);
RallyRules::check($config, '/config');
$media = iterator_to_array(DraftValidator::media($mission, '/mission', 'mission'), false);
foreach (['rally_body_sprite' => 'body.webp', 'rally_tire_sprite' => 'tire.webp', 'rally_suspension_sprite' => 'sprung.webp'] as $field => $asset) {
    expect(in_array(['/mission/events/0/config/vehicles/0/' . $field, $asset, 'sprite'], $media, true), "$field role missing");
}
$invalid = $config;
unset($invalid['vehicles'][0]['rally_tire_sprite']);
try {
    RallyRules::check($invalid, '/config');
    throw new RuntimeException('Partial tire set accepted');
} catch (DraftError) {
}
$invalid = $config;
$invalid['time_limit'] = 541;
try {
    RallyRules::check($invalid, '/config');
    throw new RuntimeException('Unbounded replay accepted');
} catch (DraftError) {
}
$valid = new ReflectionMethod(SavegameValidator::class, 'validRallySnapshot');
$checkpoint = json_decode(file_get_contents($argv[1] ?? __DIR__ . '/replay-fixture.json'), true, 512, JSON_THROW_ON_ERROR);
expect($valid->invoke(null, $checkpoint), 'Actual JS RC replay rejected');
$legacy = $checkpoint;
unset($legacy['rigid']);
expect($valid->invoke(null, $legacy), 'Compatible legacy shape rejected');
$bad = $checkpoint;
$bad['rigid']['inputs'] = base64_encode(str_repeat("\x1f\xff", $checkpoint['ticks']));
expect(!$valid->invoke(null, $bad), 'Malformed packed input accepted');
$bad = $checkpoint;
$bad['rigid']['hash'] = 'foreign';
expect(!$valid->invoke(null, $bad), 'Malformed identity accepted');
$bad = $checkpoint;
$bad['rigid']['inputs'] .= '=';
expect(!$valid->invoke(null, $bad), 'Noncanonical data accepted');
$bad = $checkpoint;
$bad['ticks'] = 32401;
expect(!$valid->invoke(null, $bad), 'Oversized replay accepted');
echo "RC all 20 real authoring fixtures, opt-in, modular sprite roles, strict PHP replay shape PASS\n";
