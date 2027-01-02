<?php

declare(strict_types=1);

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Authoring\MotionRules;
use App\Authoring\SearchSceneRules;
use App\Authoring\VariantRules;
use App\Exceptions\ApiException;
use App\Validators\SavegameValidator;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = dirname(__DIR__, 2).'/backend/src/'.str_replace('\\', '/', substr($class, 4)).'.php';
        if (is_file($file)) {
            require $file;
        }
    }
});
function check(bool $valid, string $label): void
{
    if (!$valid) {
        throw new RuntimeException($label);
    }
}
function reject(callable $fn, string $label): void
{
    try {
        $fn();
    } catch (DraftError) {
        return;
    }
    throw new RuntimeException('Invalid Wimmel scene accepted: '.$label);
}
function mission(array $c): array
{
    return ['episode_id' => 'probe', 'active_map_id' => 'map', 'node_id' => 'start', 'background' => 'map.png', 'events' => [['type' => 'image_search', 'config' => $c]]];
}
function valid(array $c): void
{
    DefinitionSchema::check('mission', mission($c), '/mission', 2);
    VariantRules::config('image_search', $c, '/config');
}
$fixtures = json_decode(file_get_contents(__DIR__.'/stage-interactive-fixtures.json'), true, flags: JSON_THROW_ON_ERROR);
$legacy = json_decode(file_get_contents(__DIR__.'/active-stage-fixtures.json'), true, flags: JSON_THROW_ON_ERROR);
foreach ($legacy as $fixture) {
    valid($fixture['config']);
}
foreach ($fixtures as $i => $fixture) {
    $c = $fixture['config'];
    valid($c);
    $pool = ['pool' => [array_merge(['id' => 'actual_'.$i], $c)]];
    $definition = ['event_id' => 'probe', 'type' => 'image_search', 'variants' => ['basis' => $pool]];
    DefinitionSchema::check('image_search', $definition, '/data/image_search', 2);
    VariantRules::check('image_search', $pool, '/variants/basis', 2);
    $roles = [];
    foreach (DraftValidator::media(mission($c), '/mission', 'mission') as [$pointer, $id, $role]) {
        $roles[$id] = $role;
    }
    foreach ($c['targets'] as $target) {
        check(($roles[$target['layer']['sprite']] ?? null) === 'sprite', 'protected target sprite role');
    }
    foreach ($c['wimmel']['layers'] ?? [] as $layer) {
        check(($roles[$layer['sprite']] ?? null) === 'sprite', 'protected decoration sprite role');
    }
}
$portal = $fixtures[0]['config'];
$animated = $portal;
$animated['targets'][0]['layer']['motion_id'] = 'builtin_wobble';
valid($animated);
$objects = ['world' => ['w' => ['theme_id' => 'w']], 'mission' => ['m' => mission($animated)]];
MotionRules::catalog($objects, 'w');
$objects['image_search']['p'] = ['event_id' => 'p', 'type' => 'image_search', 'variants' => ['basis' => ['pool' => [array_merge(['id' => 'a'], $animated)]]]];
MotionRules::catalog($objects, 'w');
$badMotion = 'motion_'.str_repeat('f', 32);
$invalidMotion = $objects;
$invalidMotion['mission']['m']['events'][0]['config']['targets'][0]['layer']['motion_id'] = $badMotion;
reject(static fn () => MotionRules::catalog($invalidMotion, 'w'), 'missing target reaction reference');
$invalidMotion = $objects;
$invalidMotion['image_search']['p']['variants']['basis']['pool'][0]['targets'][0]['layer']['motion_id'] = $badMotion;
reject(static fn () => MotionRules::catalog($invalidMotion, 'w'), 'missing pooled target reaction reference');
$flags = $fixtures[1]['config'];
$withFrame = $portal;
$withFrame['wimmel']['layers'][0]['frames'] = [['sprite' => 'cover-frame.webp', 'duration_ms' => 500]];
valid($withFrame);
$roles = [];
foreach (DraftValidator::media(mission($withFrame), '/mission', 'mission') as [$pointer, $id, $role]) {
    $roles[$id] = $role;
}
check(($roles['cover-frame.webp'] ?? null) === 'sprite', 'nested decoration frame role');
$m = $portal;
$m['wimmel']['layouts'][1]['placements'] = $m['wimmel']['layouts'][0]['placements'];
reject(static fn () => valid($m), 'duplicate actual layout positions');
$m = $portal;
$m['wimmel']['layouts'][0]['placements'][1]['target_id'] = 'unknown';
reject(static fn () => valid($m), 'missing target reference');
$m = $portal;
$m['targets'][0]['shape'] = 'polygon';
$m['targets'][0]['polygon'] = [[0, 0], [1, 0], [1, 1]];
reject(static fn () => valid($m), 'legacy polygon cannot move on a Wimmel scene');
$m = $portal;
$m['targets'][0]['motion'] = ['waypoints' => [['x' => 10, 'y' => 10, 'duration_ms' => 100]]];
reject(static fn () => valid($m), 'ambiguous old motion');
$m = $portal;
$m['targets'][0]['x'] += 2;
reject(static fn () => valid($m), 'unregistered hit center');
$m = $portal;
$m['targets'][0]['width'] = .5;
reject(static fn () => valid($m), 'unusable tiny hit');
$m = $portal;
$m['wimmel']['layers'][0]['z'] = 0;
reject(static fn () => valid($m), 'undefined layer order');
$m = $portal;
$m['wimmel']['layers'][0]['motion_id'] = 'builtin_wobble';
reject(static fn () => valid($m), 'moving foreground cover');
$m = $portal;
$m['wimmel']['layouts'][0]['placements'][1]['cycle'][1]['cover_id'] = 'missing';
reject(static fn () => valid($m), 'false cover');
$m = $portal;
$m['wimmel']['layouts'][0]['placements'][1]['cycle'][1]['x'] = 80;
reject(static fn () => valid($m), 'same-side hidden endpoints');
$m = $portal;
$m['wimmel']['layouts'][0]['placements'][1]['cycle'][0] += ['hidden' => true, 'cover_id' => 'portal'];
reject(static fn () => valid($m), 'hidden first phase');
$m = $portal;
$m['wimmel']['layouts'][0]['placements'][1]['cycle'][1]['duration_ms'] = 4000;
reject(static fn () => valid($m), 'hidden too long');
$m = $portal;
$m['wimmel']['layouts'][0]['placements'][1]['cycle'][0]['duration_ms'] = 1399;
reject(static fn () => valid($m), 'too-short phase');
$m = $portal;
$m['wimmel']['layouts'][0]['placements'][1]['cycle'][0]['y'] = 95;
reject(static fn () => valid($m), 'fast or offscreen path');
$m = $portal;
$m['wimmel']['layouts'][0]['placements'][1]['cycle'][5]['x'] = 81;
reject(static fn () => valid($m), 'open loop');
$m = $portal;
$m['wimmel']['layouts'][0]['placements'][0]['x'] = 55;
$m['wimmel']['layouts'][0]['placements'][0]['y'] = 45;
reject(static fn () => valid($m), 'foreground overlap');
$m = $portal;
$m['wimmel']['layouts'][0]['placements'][0]['x'] = 80;
$m['wimmel']['layouts'][0]['placements'][0]['y'] = 40;
reject(static fn () => valid($m), 'other visible target path overlap');
$m = $flags;
$m['find_count'] = 5;
reject(static fn () => valid($m), 'not enough required targets in a selected layout');
$m = $portal;
foreach ($m['targets'] as &$target) {
    $target['layer']['frames'] = array_fill(0, 80, ['sprite' => 'frame.webp', 'duration_ms' => 100]);
}
unset($target);
reject(static fn () => valid($m), 'global sprite media budget');
$saveValidator = new SavegameValidator();
$release = new ReflectionMethod($saveValidator, 'release');
$call = static fn (array $interaction) => $release->invoke($saveValidator, ['worldProgress' => ['version' => 5, 'releaseId' => 'lab-release'], 'run' => ['cursor' => ['interaction' => $interaction]]], 5);
$save = ['clock_ms' => 17342, 'calm' => false, 'caught' => [1 => ['x' => 68.5, 'y' => 40]]];
foreach ([$save, ['clock_ms' => 0, 'calm' => true, 'caught' => []], ['clock_ms' => 86400000, 'calm' => false, 'caught' => [31 => ['x' => 0, 'y' => 100]]]] as $checkpoint) {
    check(SearchSceneRules::validReplay($checkpoint) && $call(['searchSceneState' => $checkpoint]) === 'lab-release', 'valid Wimmel checkpoint');
}
foreach ([array_replace($save, ['clock_ms' => -1]), array_replace($save, ['clock_ms' => 86400001]), array_replace($save, ['clock_ms' => 1.5]), array_replace($save, ['calm' => 1]), array_replace($save, ['caught' => [32 => ['x' => 0, 'y' => 0]]]), array_replace($save, ['caught' => ['foo' => ['x' => 0, 'y' => 0]]]), array_replace($save, ['caught' => [1 => ['x' => -1, 'y' => 0]]]), array_replace($save, ['caught' => [1 => ['x' => 1, 'y' => 1, 'extra' => 1]]]), $save + ['extra' => 1]] as $checkpoint) {
    check(!SearchSceneRules::validReplay($checkpoint), 'invalid Wimmel cursor shape');
    try {
        $call(['searchSceneState' => $checkpoint]);
        throw new RuntimeException('Invalid Wimmel cursor accepted');
    } catch (ApiException $error) {
        check($error->statusCode() === 422, 'invalid cursor HTTP status');
    }
}
// ImageSearch.checkpoint() and savegame-codec.ts send the checkpoint as a JSON
// string, not a decoded array. Use the actual Malsfeld schoolyard placements.
$schoolWire = '{"clock_ms":3720,"calm":false,"caught":{"0":{"x":9.2,"y":71.9},"1":{"x":33.5,"y":61.1},"2":{"x":92,"y":69.3},"3":{"x":34,"y":85.5}}}';
foreach ([$schoolWire, '{"clock_ms":0,"calm":true,"caught":{}}', '{"clock_ms":86400000,"calm":false,"caught":{"31":{"x":0,"y":100}}}'] as $wire) {
    check(SearchSceneRules::validReplay($wire) && $call(['searchSceneState' => $wire]) === 'lab-release', 'valid browser wire Wimmel checkpoint');
}
foreach (['', '{', 'null', '[]', '{"clock_ms":0,"calm":false,"caught":[]}', '{"clock_ms":-1,"calm":false,"caught":{}}', '{"clock_ms":0,"calm":false,"caught":{"32":{"x":1,"y":2}}}', '{"clock_ms":0,"calm":false,"caught":{"0":{"x":101,"y":2}}}', '{"clock_ms":0,"calm":false,"caught":{"0":{"x":1,"y":2,"extra":1}}}', str_repeat(' ', 8193).$schoolWire] as $wire) {
    check(!SearchSceneRules::validReplay($wire), 'invalid browser wire Wimmel checkpoint');
    try {
        $call(['searchSceneState' => $wire]);
        throw new RuntimeException('Invalid browser wire Wimmel cursor accepted');
    } catch (ApiException $error) {
        check($error->statusCode() === 422, 'invalid browser wire cursor HTTP status');
    }
}
check($call(['pickedIndexes' => [0, 2], 'matchedPairs' => [0, 1], 'foundIndexes' => [0, 2], 'mathValues' => [1], 'firstPick' => 0, 'multiSolved' => false]) === 'lab-release', 'ordinary event state arrays are not Wimmel checkpoints');
check($call(['mistakes' => 1]) === 'lab-release', 'legacy search cursor unchanged');
echo 'PASS actual seven released legacy image searches, both real-art Wimmel fixtures inline/pool, protected media/frames, bounded real cover geometry, unique layouts, exact new save shape and legacy saves.'.PHP_EOL;
