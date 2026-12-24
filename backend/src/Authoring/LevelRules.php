<?php

declare(strict_types=1);

namespace App\Authoring;

/**
 * Form eines Kletterlevels, ein Zeichen je Kachel. Urteilt wie `level.ts` und `gates.ts` im Browser, beide
 * Seiten nur gemeinsam ändern. Größe und Anzahl der Tore prüft schon das Schema.
 */
final class LevelRules
{
    private const SIGNS = '.#=~^xuab|lLwW?MFGSTCo*$!123';
    private const MIN_BLOCK = 2;
    private const MAX_BLOCK = 4;

    /**
     * @param list<string> $rows
     * @param list<int> $answers Zahl der Antworten je Tor von links nach rechts
     */
    public static function check(array $rows, array $answers, string $path): void
    {
        $cells = self::cells($rows, $path);
        $start = self::one($cells, 'S', 'Start', $rows, $path);
        $door = self::one($cells, 'T', 'Tür', $rows, $path);
        $triggers = $cells['!'] ?? [];
        usort($triggers, static fn (array $first, array $second): int => $first[0] <=> $second[0]);
        if (count($triggers) !== count($answers)) {
            $place = $triggers[count($answers)] ?? end($triggers) ?: $start;
            throw self::error($place, $path, count($triggers) . ' Tore „!“ im Level, aber ' . count($answers) . ' Fragen in gates. Beide Zahlen angleichen.');
        }
        $spans = [];
        foreach ($triggers as $index => $trigger) {
            $barrier = self::barrier($cells['|'] ?? [], $trigger, $triggers[$index + 1][0] ?? PHP_INT_MAX, $path);
            self::blocks($cells, $trigger, $barrier, $answers[$index], $path);
            self::barrierEnd($rows, $cells['|'], $barrier, $path);
            $spans[] = [$trigger[0], $barrier];
        }
        self::nothingOutside($cells, $spans, $path);
        if ($spans && $start[0] > $spans[0][0]) {
            throw self::error($start, $path, 'Der Start „S“ liegt hinter einem Tor. Weiter nach links setzen.');
        }
        if ($spans && $door[0] <= end($spans)[1]) {
            throw self::error($door, $path, 'Die Tür „T“ liegt vor der letzten Schranke. Weiter nach rechts setzen.');
        }
    }

    /** @return array<int|string, list<array{int, int}>> Spalte und Zeile je Zeichen, Zeile für Zeile */
    private static function cells(array $rows, string $path): array
    {
        $columns = mb_strlen($rows[0]);
        $cells = [];
        foreach ($rows as $row => $line) {
            $signs = mb_str_split($line);
            if (count($signs) !== $columns) {
                throw self::error([min(count($signs), $columns), $row], $path, 'Die Zeile hat ' . count($signs) . " Spalten statt $columns. Alle Zeilen gleich lang schreiben.");
            }
            foreach ($signs as $column => $sign) {
                if (!str_contains(self::SIGNS, $sign)) {
                    throw self::error([$column, $row], $path, "Unbekanntes Zeichen „{$sign}“. Zeichentabelle in get_schema(platformer, 2) beachten.");
                }
                $cells[$sign][] = [$column, $row];
            }
        }

        return $cells;
    }

    private static function one(array $cells, string $sign, string $name, array $rows, string $path): array
    {
        $found = $cells[$sign] ?? [];
        if (!$found) {
            throw self::error([0, count($rows) - 1], $path, "Im Level fehlt „{$sign}“ ($name). Genau einmal setzen.");
        }
        if (isset($found[1])) {
            throw self::error($found[1], $path, "Zweites „{$sign}“ ($name). Genau einmal setzen.");
        }

        return $found[0];
    }

    private static function barrier(array $barriers, array $trigger, int $next, string $path): int
    {
        $columns = array_unique(array_filter(
            array_column($barriers, 0),
            static fn (int $column): bool => $column > $trigger[0] && $column < $next,
        ));
        if (count($columns) !== 1) {
            throw self::error($trigger, $path, 'Das Tor braucht rechts von sich genau eine Spalte mit der Schranke „|“, noch vor dem nächsten Tor.');
        }

        return (int) reset($columns);
    }

    private static function blocks(array $cells, array $trigger, int $barrier, int $count, string $path): void
    {
        for ($answer = 1; $answer <= 3; ++$answer) {
            $block = array_values(array_filter(
                $cells[$answer] ?? [],
                static fn (array $cell): bool => $cell[0] > $trigger[0] && $cell[0] < $barrier,
            ));
            if ($answer > $count) {
                if ($block) {
                    throw self::error($block[0], $path, "Antwortblock „{$answer}“, die Frage hat nur $count Antworten. Entfernen oder Antwort ergänzen.");
                }
                continue;
            }
            if (!$block) {
                throw self::error($trigger, $path, "Dem Tor fehlt Antwortblock „{$answer}“ zwischen „!“ und „|“.");
            }
            foreach ($block as $offset => $cell) {
                if ($cell !== [$block[0][0] + $offset, $block[0][1]] || count($block) < self::MIN_BLOCK || count($block) > self::MAX_BLOCK) {
                    throw self::error($block[0], $path, "Antwortblock „{$answer}“ als ein waagerechtes Stück aus " . self::MIN_BLOCK . ' bis ' . self::MAX_BLOCK . ' Kacheln setzen.');
                }
            }
        }
    }

    private static function barrierEnd(array $rows, array $barriers, int $column, string $path): void
    {
        $used = array_column(array_filter($barriers, static fn (array $cell): bool => $cell[0] === $column), 1);
        foreach ($used as $index => $row) {
            if ($row !== $index) {
                throw self::error([$column, $index], $path, 'Die Schranke „|“ muss lückenlos am oberen Rand beginnen.');
            }
        }
        $end = count($used);
        if (($rows[$end][$column] ?? '') !== '#') {
            throw self::error([$column, $end - 1], $path, 'Die Schranke „|“ muss auf festem Boden „#“ enden.');
        }
    }

    /** @param list<array{int, int}> $spans Auslöser und Schranke je Tor */
    private static function nothingOutside(array $cells, array $spans, string $path): void
    {
        foreach ($cells['|'] ?? [] as $cell) {
            if (!in_array($cell[0], array_column($spans, 1), true)) {
                throw self::stray($cell, $path);
            }
        }
        foreach ([1, 2, 3] as $answer) {
            foreach ($cells[$answer] ?? [] as $cell) {
                if (!array_any($spans, static fn (array $span): bool => $cell[0] >= $span[0] && $cell[0] < $span[1])) {
                    throw self::stray($cell, $path);
                }
            }
        }
    }

    private static function stray(array $cell, string $path): DraftError
    {
        return self::error($cell, $path, 'Antwortblock oder Schranke gehört zu keinem Tor. Zwischen „!“ und „|“ setzen oder entfernen.');
    }

    private static function error(array $cell, string $path, string $hint): DraftError
    {
        [$column, $row] = $cell;

        return new DraftError('invalid_tiles', "$path/$row", hint: 'Zeile ' . ($row + 1) . ', Spalte ' . ($column + 1) . ': ' . $hint);
    }
}
