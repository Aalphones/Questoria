<?php

declare(strict_types=1);

// Prüft die gemeinsamen Fälle aus cases/ mit den Regeln des Servers, das Gegenstück zu `node tools/city/probe.cjs`.
// Aufruf: php tools/city/check-cases.php [datei.json ...]. Ohne Angabe alle Dateien. Exit 1 bei Abweichung.
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftBatch;
use App\Authoring\DraftError;
use App\Authoring\DraftGraph;

require __DIR__ . '/../../backend/vendor/autoload.php';

const WORLD = 'station';
const MAX_MS = 3000;

function readJson(string $file): array
{
    return json_decode(file_get_contents($file), true, flags: JSON_THROW_ON_ERROR);
}

/** Beispiele nennen neue Objekte mit @. In der Prüfwelt ist der Name ohne @ die ID. */
function plain(mixed $value): mixed
{
    if (is_array($value)) {
        return array_map(plain(...), $value);
    }
    if (!is_string($value) || !str_starts_with($value, '@')) {
        return $value;
    }

    return $value === '@welt' ? WORLD : substr($value, 1);
}

/** Kompassstation aus dem Schema plus die Operationen des Stadtbeispiels, gleich aufgebaut wie in cases.cjs. */
function townObjects(string $example): array
{
    $schemas = __DIR__ . '/../../data/_authoring/schemas/v2';
    $objects = ['world' => [WORLD => array_find(readJson("$schemas/content.schema.json")['$defs']['world']['examples'], static fn (array $example): bool => $example['title'] === 'Kompassstation' && isset($example['base_id']))]];
    foreach (readJson("$schemas/mechanics.json")['mechanics']['base']['examples'][$example]['operations'] as $operation) {
        $definition = plain($operation['definition']);
        $kind = match ($operation['op']) {
            'upsert_area' => 'area',
            'upsert_mission' => 'mission',
            'upgrade_world' => 'world',
            default => $operation['kind'],
        };
        if ($kind === 'world') {
            $objects['world'][WORLD] = array_replace($objects['world'][WORLD], $definition);
            continue;
        }
        $field = $kind === 'mission' ? 'episode_id' : 'id';
        $id = in_array($kind, DraftBatch::SINGLETONS, true)
            ? WORLD
            : (isset($operation['local_id']) ? plain($operation['local_id']) : $definition[$field]);
        $objects[$kind][$id] = $kind === 'reward' ? $definition : [$field => $id] + $definition;
    }

    return $objects;
}

/** Setzt den Wert an der Stelle. Ohne `value` fällt sie weg. */
function change(array &$objects, array $change): void
{
    $keys = explode('/', substr($change['at'], 1));
    $last = array_pop($keys);
    $target = &$objects;
    foreach ($keys as $key) {
        if (!isset($target[$key])) {
            throw new RuntimeException("{$change['at']} gibt es nicht");
        }
        $target = &$target[$key];
    }
    if (array_key_exists('value', $change)) {
        $target[$last] = $change['value'];

        return;
    }
    $isList = array_is_list($target);
    unset($target[$last]);
    if ($isList) {
        $target = array_values($target);
    }
}

$files = array_slice($argv, 1) ?: glob(__DIR__ . '/cases/*.json');
$failures = 0;
foreach ($files as $file) {
    foreach (readJson($file) as $case) {
        $objects = townObjects($case['example']);
        foreach ($case['changes'] ?? [] as $change) {
            change($objects, $change);
        }
        $found = null;
        $text = 'geht auf';
        $warnings = [];
        $startedAt = microtime(true);
        try {
            foreach ($objects as $kind => $rows) {
                foreach ($rows as $id => $row) {
                    DefinitionSchema::check($kind, $row, "/$kind/$id", 2);
                }
            }
            foreach (DraftGraph::check($objects, WORLD, true) as $warning) {
                $warnings[] = $warning['code'];
                $text .= "\n       Warnung {$warning['code']} {$warning['path']}: " . ($warning['hint'] ?? '');
            }
        } catch (DraftError $error) {
            $text = "{$error->getMessage()} {$error->path}: {$error->hint}";
            $found = ['code' => $error->getMessage(), 'path' => $error->path];
        }
        $ms = (microtime(true) - $startedAt) * 1000;
        $isOk = $found === ($case['expected'] ?? null)
            && ($found !== null || $warnings === ($case['warnings'] ?? []))
            && $ms < MAX_MS;
        $failures += $isOk ? 0 : 1;
        printf("%s %s, %d ms: %s\n", $isOk ? 'ok    ' : 'FEHLER', $case['title'], $ms, $text);
    }
}
echo $failures === 0 ? "Alle Fälle wie erwartet.\n" : "$failures Abweichungen.\n";
exit($failures === 0 ? 0 : 1);
