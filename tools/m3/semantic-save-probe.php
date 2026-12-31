<?php

declare(strict_types=1);

use App\Exceptions\ApiException;
use App\Validators\SavegameValidator;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($file)) {
            require $file;
        }
    }
});
// Exercise the real release-bound validator (the public endpoint calls this after its envelope rules).
$validator = new SavegameValidator();
$release = new ReflectionMethod($validator, 'release');
$call = static function (array $interaction) use ($release, $validator): string {
    return $release->invoke($validator, ['worldProgress' => ['version' => 5, 'releaseId' => 'lab-release'],
        'run' => ['cursor' => ['interaction' => $interaction]]], 5);
};
$first = ['path' => ['crystal'], 'found' => [], 'attempts' => 0, 'done' => false];
$complete = ['path' => ['crystal', 'mod2', 'lamp'], 'found' => [['id' => 'energy', 'path' => ['crystal', 'mod2', 'lamp']]], 'attempts' => 1, 'done' => true];
$flags = ['phonemeAssisted' => false, 'phonemeAudioFailed' => false, 'phonemeResultHeard' => true];
foreach ([$first, $complete, null] as $checkpoint) {
    if ($call(['semanticChain' => $checkpoint] + $flags) !== 'lab-release') {
        throw new RuntimeException('Semantic checkpoint rejected');
    }
}
$invalid = [
    ['semanticChain' => array_replace($first, ['path' => array_fill(0, 13, 'crystal')])],
    ['semanticChain' => array_replace($first, ['path' => ['__proto__']])],
    ['semanticChain' => array_replace($complete, ['found' => [$complete['found'][0], $complete['found'][0]]])],
    ['semanticChain' => array_replace($first, ['attempts' => 1_000_001])],
    ['semanticChain' => array_replace($first, ['done' => 'yes'])],
    ['semanticChain' => $first + ['extra' => true]],
    ['semanticChain' => $first, 'phonemeAssisted' => 'false'],
    ['phonemeResultHeard' => true],
];
foreach ($invalid as $state) {
    try {
        $call($state);
    } catch (ApiException $error) {
        if ($error->statusCode() === 422) {
            continue;
        }
        throw $error;
    }
    throw new RuntimeException('Invalid semantic checkpoint accepted');
}
if ($call(['mistakes' => 1]) !== 'lab-release') {
    throw new RuntimeException('Legacy interaction rejected');
}
echo "PASS release-bound PHP semantic checkpoint shape, phoneme flags, old saves and malformed rejection\n";
