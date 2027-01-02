<?php

declare(strict_types=1);

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Authoring\VariantRules;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = dirname(__DIR__, 2).'/backend/src/'.str_replace('\\', '/', substr($class, 4)).'.php';
        if (is_file($file)) {
            require $file;
        }
    }
});

function valid(string $type, array $config): array
{
    $mission = ['episode_id' => 'probe', 'active_map_id' => 'map', 'node_id' => 'start', 'background' => 'map.png', 'events' => [['type' => $type, 'config' => $config]]];
    DefinitionSchema::check('mission', $mission, '/mission', 2);
    VariantRules::config($type, $config, '/config');
    $roles = [];
    foreach (DraftValidator::media($mission, '/mission', 'mission') as [$pointer, $id, $role]) {
        $roles[$id] = $role;
    }
    return $roles;
}

function reject(string $type, array $config): void
{
    try {
        valid($type, $config);
    } catch (DraftError) {
        return;
    }
    throw new RuntimeException("Invalid Multiplan $type accepted.");
}

$f = json_decode(file_get_contents(__DIR__.'/multiplane-fixture.json'), true, flags: JSON_THROW_ON_ERROR);
$search = $f['search'];
$search['wimmel']['layers'] = $f['scenery'];
$dialog = ['background' => 'sky.webp', 'lines' => [['name' => 'Nox', 'position' => 'left', 'text' => 'Hallo!', 'sprite' => 'hero.png']], 'scene' => ['viewport' => true, 'camera' => $f['camera'], 'layers' => $f['scenery']]];
$stage = ['viewport' => true, 'background_asset_id' => 'sky.webp', 'objects' => array_map(static fn ($l) => $l + ['keys' => [['at_ms' => 0, 'x' => $l['x'], 'y' => $l['y']]]], $f['scenery'])];
$film = ['title' => 'Bühne', 'presentation' => 'cinematic', 'playback' => 'cutscene', 'pages' => [['id' => 'a', 'illustration' => 'sky.webp', 'duration_ms' => 6000, 'camera' => $f['camera'], 'stage' => $stage, 'segments' => [['text' => 'Hallo!']]]]];
foreach (['image_search' => $search, 'dialog' => $dialog, 'storybook' => $film] as $type => $config) {
    $roles = valid($type, $config);
    foreach (['ridge.webp', 'ground.webp'] as $art) {
        if (($roles[$art] ?? null) !== 'sprite') {
            throw new RuntimeException("$type missing sprite reference $art");
        }
    }
}
$bad = $search;
$bad['wimmel']['viewport'] = false;
reject('image_search', $bad);
$bad = $search;
$bad['wimmel']['layers'][0]['z'] = 1;
reject('image_search', $bad);
$plain = $dialog;
unset($plain['scene']);
$plain['scene_preset'] = 'illustrated';
valid('dialog', $plain);
$plain['scene_preset'] = 'dialogue';
valid('dialog', $plain);
$bad = $dialog;
$bad['scene_preset'] = 'illustrated';
reject('dialog', $bad);
$bad = $dialog;
$bad['scene']['layers'][0]['depth'] = 2;
reject('dialog', $bad);
$bad = $film;
$bad['pages'][0]['stage']['viewport'] = false;
reject('storybook', $bad);
$bad = $film;
$bad['pages'][0]['stage']['objects'][0]['z'] = 1;
reject('storybook', $bad);
echo "PASS multiplane inline schema and media permission for film, search, dialog; reject legacy/interactive cropping.\n";
