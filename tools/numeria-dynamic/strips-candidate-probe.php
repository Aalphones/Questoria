<?php

declare(strict_types=1);

require __DIR__ . '/../../backend/vendor/autoload.php';

use App\Authoring\AssemblyRules;
use App\Authoring\DataValues;
use App\Authoring\DraftError;
use App\Authoring\MissionFlow;
use App\Authoring\VariantRules;

set_error_handler(static function (int $severity, string $message, string $file, int $line): never {
    throw new ErrorException($message, 0, $severity, $file, $line);
});
function expect(bool $condition, string $message): void {
    if (!$condition) { throw new RuntimeException($message); }
}
function reject(callable $fn): void {
    try { $fn(); } catch (DraftError) { return; }
    throw new RuntimeException('Invalid label accepted');
}
$d = json_decode(file_get_contents(__DIR__ . '/strips-candidate.json'), true, flags: JSON_THROW_ON_ERROR);
$c = $d['mission']['events'][1]['config'];
VariantRules::check('puzzle', $d['original']['events'][0]['config'], '/legacy', 2);
VariantRules::check('puzzle', $c, '/authoring', 2);
reject(static fn () => VariantRules::config('puzzle', $c, '/unresolved', true));
$bad = $c;
$bad['parts'][1]['label'] = $bad['parts'][0]['label'];
reject(static fn () => AssemblyRules::check('puzzle', $bad, '/duplicate'));
$bad = $c;
$bad['slots'][0]['label'] = ['$bind' => 'not a binding'];
reject(static fn () => AssemblyRules::check('puzzle', $bad, '/bad-binding'));
$bad = $c;
$bad['slots'][0]['accept'] = ['streifen_2'];
reject(static fn () => AssemblyRules::check('puzzle', $bad, '/wrong-geometry'));
foreach ($d['pool']['entries'] as $entry) {
    $board = DataValues::resolve($c, ['round' => ['rechenbild_set' => [$entry['value']]], 'mission' => []], '/resolved');
    VariantRules::config('puzzle', $board, '/resolved', true);
    foreach ($board['slots'] as $slot) {
        $answer = array_values(array_filter($board['parts'], static fn (array $part): bool => $part['id'] === $slot['accept'][0]))[0]['label'];
        $a = explode(' + ', $slot['label']);
        expect(count($a) === 2 && (int) $a[0] + (int) $a[1] === (int) $answer, 'Arithmetic wrong');
    }
    $wrong = $board;
    $wrong['parts'][1]['label'] = $wrong['parts'][0]['label'];
    reject(static fn () => VariantRules::config('puzzle', $wrong, '/resolved-duplicate', true));
}
$objects = ['data_pool' => [$d['pool']['id'] => $d['pool']]];
$warnings = MissionFlow::check($d['mission'], '/mission/rechenbild', $objects, ['start', 'weiter', 'knifflig'], []);
expect($warnings === [], json_encode($warnings));
echo 'Dynamic labelled puzzle PHP: original + 60 genuine bound five-strip boards + full MissionFlow, duplicate/invalid bindings and geometry rejected.' . PHP_EOL;
