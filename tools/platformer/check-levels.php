<?php

declare(strict_types=1);

// Prüft die Prüflevel aus levels/ mit den Regeln des Servers, das Gegenstück zu `node tools/platformer/probe.cjs`.
// Aufruf: php tools/platformer/check-levels.php [datei.json ...]. Ohne Angabe alle mit „expected“. Exit 1 bei Abweichung.
use App\Authoring\ClimbRules;
use App\Authoring\DraftError;
use App\Authoring\LevelRoutes;

require __DIR__ . '/../../backend/vendor/autoload.php';

/** Aus dem kurzen Prüflevel eine Konfiguration, wie sie ein Entwurf enthält. */
function configOf(array $level): array
{
    $resources = ['thread' => 'garn', 'button' => 'knopf', 'treasure' => 'zahnrad'];

    return [
        'level' => $level['rows'],
        'loot' => array_intersect_key($resources, array_flip($level['loot'])),
        'gates' => array_map(static fn (array $gate): array => [
            'question' => '?',
            'answers' => array_fill(0, $gate['answers'], ['label' => '?']),
            'correct_index' => $gate['correct'],
        ], $level['gates']),
    ];
}

$files = array_slice($argv, 1) ?: glob(__DIR__ . '/levels/*.json');
$failures = 0;
foreach ($files as $file) {
    $level = json_decode(file_get_contents($file), true, flags: JSON_THROW_ON_ERROR);
    if (!array_key_exists('expected', $level)) {
        continue;
    }
    $found = null;
    $text = 'schaffbar';
    $startedAt = microtime(true);
    try {
        $config = configOf($level);
        ClimbRules::config($config, '');
        foreach (LevelRoutes::check($config, $level['powers'], $level['others'] ?? [], '') as $warning) {
            $text .= "\n       Warnung {$warning['code']} {$warning['path']}: {$warning['hint']}";
        }
    } catch (DraftError $error) {
        $text = "{$error->getMessage()} {$error->path}: {$error->hint}";
        preg_match('/^Zeile (\d+), Spalte (\d+)/', (string) $error->hint, $place);
        $found = ['code' => $error->getMessage(), 'row' => (int) ($place[1] ?? 0), 'column' => (int) ($place[2] ?? 0)];
    }
    $isOk = $found === $level['expected'];
    $failures += $isOk ? 0 : 1;
    printf("%s %s, %d ms: %s\n", $isOk ? 'ok    ' : 'FEHLER', $level['title'], (microtime(true) - $startedAt) * 1000, $text);
}
exit($failures === 0 ? 0 : 1);
