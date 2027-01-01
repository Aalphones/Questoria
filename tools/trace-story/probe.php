<?php

declare(strict_types=1);

use App\Authoring\CreativeRules;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Authoring\RoundRules;
use App\Authoring\TraceStoryRules;
use App\Authoring\VariantRules;
use App\Exceptions\ApiException;
use App\Validators\SavegameValidator;

require_once __DIR__ . '/../../backend/vendor/autoload.php';

$cfg = json_decode(file_get_contents(__DIR__ . '/pilot.json'), true, 512, JSON_THROW_ON_ERROR);
CreativeRules::trace($cfg, '/trace_story');
VariantRules::check('trace_path', $cfg, '/trace_story', 2);
$legacy = ['id' => 'legacy', 'question' => 'Spur', 'mode' => 'trace', 'strokes' => [[[.2, .2], [.8, .8]]]];
CreativeRules::trace($legacy, '/trace_legacy');
if (RoundRules::isScored(['type' => 'trace_path','config' => $cfg], []) || !RoundRules::isScored(['type' => 'trace_path','config' => $legacy], [])) {
    throw new RuntimeException('Story/legacy scoring distinction broken');
}
$media = iterator_to_array(DraftValidator::media($cfg, '/events/0/config', 'mission'), false);
$paths = [];
foreach ($media as [$pointer,$id,$role]) {
    $paths[$id] = $role;
}
if (($paths['trace-story-paper.webp'] ?? null) !== 'sprite' || ($paths['trace-story-mama.wav'] ?? null) !== 'voice' || ($paths['trace-story-result.webp'] ?? null) !== 'sprite') {
    throw new RuntimeException('Story asset roles missing');
}
if (iterator_to_array(DraftValidator::media(['paper' => '#fffaaa'], '/look/colors', 'world')) !== []) {
    throw new RuntimeException('Legacy paper color incorrectly treated as asset');
}
$cases = [];
$case = $cfg;
$case['story']['pages'][0]['rows'][0]['words'][0]['letters'][0]['char'] = 'B';
$cases[] = $case;
$case = $cfg;
$case['story']['pages'][0]['sentence']['text'] = 'Oma malt Mama.';
$cases[] = $case;
$case = $cfg;
$case['story']['pages'][0]['rows'][0]['words'][0]['letters'][0]['strokes'][0] = [[.2,.2],[.2,.2]];
$cases[] = $case;
$case = $cfg;
$case['mode'] = 'free';
$cases[] = $case;
$case = $cfg;
$case['strokes'] = $legacy['strokes'];
$cases[] = $case;
$case = $cfg;
$case['time_limit_ms'] = 5000;
$cases[] = $case;
$case = $cfg;
$case['story']['pages'][0]['rows'][0]['words'][0]['audio_path'] = '';
$cases[] = $case;
foreach ($cases as $i => $case) {
    try {
        CreativeRules::trace($case, '/trace_story');
        throw new RuntimeException("Invalid story case $i accepted");
    } catch (DraftError) {
    }
}
$raw = trim(file_get_contents(__DIR__.'/pilot-replay.json'));
$validator = new SavegameValidator();
$release = new ReflectionMethod($validator, 'release');
$validate = static fn (array $interaction) => $release->invoke($validator, ['worldProgress' => ['version' => 5,'releaseId' => 'lab-release'],'run' => ['cursor' => ['interaction' => $interaction]]], 5);
if (!TraceStoryRules::validReplay($raw) || $validate(['traceStory' => $raw]) !== 'lab-release' || $validate(['matched' => [0],'retries' => 1]) !== 'lab-release') {
    throw new RuntimeException('valid actual/legacy trace save rejected');
}
$r = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
$partial = ['version' => 1, 'id' => 'mama-malt-oma', 'page' => 0, 'ink' => [], 'spoken' => 0, 'retries' => 0, 'partial' => [[[.16,.79],[.16,.13]]]];
$completed = array_replace($partial, ['ink' => [[[.16,.79],[.16,.13]]], 'pieces' => (object) [0 => [[[.16,.79],[.16,.13]],[[.16,.13],[.5,.51]],[[.5,.51],[.84,.13]],[[.84,.13],[.84,.79]]]]]);
unset($completed['partial']);
foreach ([$partial, $completed] as $partialSave) {
    $data = json_encode($partialSave, JSON_THROW_ON_ERROR);
    if (!TraceStoryRules::validReplay($data) || $validate(['traceStory' => $data]) !== 'lab-release') {
        throw new RuntimeException('actual lifted ink save rejected');
    }
}
$invalid = [
    $r + ['unknown' => 'bad'],
    array_replace($r, ['spoken' => 100]),
    array_replace($r, ['page' => -1]),
    array_replace($r, ['ink' => [[[0,0],[2,1]]]]),
    array_replace($r, ['ink' => array_fill(0, 97, [[0,0],[.5,.5]])]),
    array_replace($completed, ['pieces' => [0 => [[[.16,.79],[.16,.13]],[[.16,.13],[.5,.51]]]]]),
    array_replace($partial, ['partial' => array_fill(0, 9, [[0,0],[.5,.5]])]),
    array_replace($completed, ['pieces' => (object) [99 => [[[.16,.79],[.16,.13]],[[.16,.13],[.5,.51]]]]]),
];
foreach ($invalid as $i => $case) {
    $bad = json_encode($case, JSON_THROW_ON_ERROR);
    if (TraceStoryRules::validReplay($bad)) {
        throw new RuntimeException("invalid save $i accepted");
    }
    try {
        $validate(['traceStory' => $bad]);
        throw new RuntimeException("invalid state $i accepted");
    } catch (ApiException) {
    }
}
echo 'PASS actual PHP story authoring, media roles (legacy color retained), scoring classification, '.count($cases).' invalid configs, real save and '.count($invalid)." invalid saves.\n";
