<?php

declare(strict_types=1);

namespace App\Authoring;

/**
 * Was ein Kletterlevel (`platformer`) für Bewertung und Lager bedeutet. Der Browser bucht nur, was `rule`
 * nennt, siehe `frontend/src/app/services/climb.rules.ts`.
 */
final class ClimbRules
{
    public const TYPE = 'platformer';
    /** Fäden zählen bei jedem Lauf, ein Kästchen „?“ enthält drei. */
    private const THREADS = ['o' => 1, '?' => 3];
    /** Zählen je Mission einmal. */
    private const FINDS = ['*' => 'button', '$' => 'treasure'];

    public static function config(array $config, string $path): void
    {
        $gates = $config['gates'] ?? [];
        LevelRules::check(
            $config['level'],
            array_map(static fn (array $gate): int => count($gate['answers']), $gates),
            "$path/level",
        );
        foreach ($gates as $index => $gate) {
            if (is_int($gate['correct_index']) && $gate['correct_index'] >= count($gate['answers'])) {
                throw new DraftError('out_of_bounds', "$path/gates/$index/correct_index", hint: 'Antworten ab 0 zählen.');
            }
        }
        $columns = mb_strlen($config['level'][0]);
        foreach ($config['lines'] ?? [] as $index => $line) {
            if ($line['at'] >= $columns) {
                throw new DraftError('out_of_bounds', "$path/lines/$index/at", hint: "Das Level hat $columns Spalten, gezählt ab 0.");
            }
        }
        $segments = $config['look']['segments'] ?? [];
        $next = 0;
        foreach ($segments as $index => $segment) {
            if ($segment['from'] !== $next || $segment['to'] < $segment['from'] || $segment['to'] >= $columns) {
                throw new DraftError('invalid_segments', "$path/look/segments/$index", hint: 'Abschnitte lückenlos von Spalte 0 bis Spalte ' . ($columns - 1) . " angeben. Hier beginnt er bei $next.");
            }
            $next = $segment['to'] + 1;
        }
        if ($segments && $next !== $columns) {
            throw new DraftError('invalid_segments', "$path/look/segments", hint: 'Der letzte Abschnitt endet vor Spalte ' . ($columns - 1) . '.');
        }
    }

    /** Regeln über alle Level einer Mission. */
    public static function mission(array $mission, array $objects, string $path): void
    {
        $holder = null;
        foreach ($mission['events'] as $step => $event) {
            if ($event['type'] !== self::TYPE) {
                continue;
            }
            $hasGates = self::hasGates($event, $objects);
            $finds = [];
            foreach (DataFlow::configs($event, $objects, "$path/events/$step") as $base => $config) {
                if ($hasGates !== !empty($config['gates'])) {
                    throw new DraftError('mixed_gates', "$base/gates", hint: 'Alle Fassungen eines Levels mit Toren bauen oder keine.');
                }
                foreach (self::finds($config) as $cell => $resource) {
                    if (($finds[$cell] ?? $resource) !== $resource) {
                        throw new DraftError('conflicting_find', "$base/level", hint: "Stelle $cell gibt je nach Fassung verschiedene Rohstoffe. Überall denselben setzen.");
                    }
                    $finds[$cell] = $resource;
                }
            }
            if (!$finds) {
                continue;
            }
            // Der Spielstand merkt sich die Stellen je Mission, nicht je Schritt.
            if ($holder !== null) {
                throw new DraftError('duplicate_finds', "$path/events/$step/config", hint: "Knöpfe und Fundstücke stehen schon in Schritt $holder. Je Mission nur ein Level damit.");
            }
            $holder = $step;
        }
    }

    public static function hasGates(array $event, array $objects): bool
    {
        foreach (DataFlow::configs($event, $objects, '') as $config) {
            if (!empty($config['gates'])) {
                return true;
            }
        }

        return false;
    }

    /** @return array{hasGates: bool, loot: array<string, int>, finds: array<string, string>} Höchstwerte über alle Fassungen */
    public static function rule(array $event, array $objects): array
    {
        $loot = $finds = [];
        foreach (DataFlow::configs($event, $objects, '') as $config) {
            $amounts = self::threads($config);
            foreach (self::finds($config) as $cell => $resource) {
                $amounts[$resource] = ($amounts[$resource] ?? 0) + 1;
                $finds[$cell] ??= $resource;
            }
            foreach (array_filter($amounts) as $resource => $amount) {
                $loot[$resource] = max($loot[$resource] ?? 0, $amount);
            }
        }

        return ['hasGates' => self::hasGates($event, $objects), 'loot' => $loot, 'finds' => $finds];
    }

    /**
     * Was jede Fassung eines Levels hergibt. Ob alles davon erreichbar ist, weiß diese Zählung nicht.
     *
     * @return array<string, int> Menge je Rohstoff, Knöpfe und Fundstücke nur im ersten Lauf
     */
    public static function guaranteed(array $event, array $objects, bool $isFirst): array
    {
        $least = null;
        foreach (DataFlow::configs($event, $objects, '') as $config) {
            $amounts = self::threads($config);
            foreach ($isFirst ? self::finds($config) : [] as $resource) {
                $amounts[$resource] = ($amounts[$resource] ?? 0) + 1;
            }
            $least ??= $amounts;
            foreach ($least as $resource => $amount) {
                $least[$resource] = min($amount, $amounts[$resource] ?? 0);
            }
        }

        return array_filter($least ?? []);
    }

    /** @return array<string, int> Fäden, die jeder Lauf bringt, je Rohstoff */
    private static function threads(array $config): array
    {
        $resource = $config['loot']['thread'] ?? null;
        if ($resource === null) {
            return [];
        }
        $signs = count_chars(implode('', $config['level']), 1);
        $total = 0;
        foreach (self::THREADS as $sign => $amount) {
            $total += $amount * ($signs[ord($sign)] ?? 0);
        }

        return [$resource => $total];
    }

    /** @return array<string, string> Rohstoff je Stelle „spalte,zeile“ */
    private static function finds(array $config): array
    {
        $finds = [];
        foreach ($config['level'] as $row => $line) {
            foreach (str_split($line) as $column => $sign) {
                $resource = $config['loot'][self::FINDS[$sign] ?? ''] ?? null;
                if ($resource !== null) {
                    $finds["$column,$row"] = $resource;
                }
            }
        }

        return $finds;
    }
}
