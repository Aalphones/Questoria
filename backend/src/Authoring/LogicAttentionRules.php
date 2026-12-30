<?php

declare(strict_types=1);

namespace App\Authoring;

/** Verifiziert Lösungszeugen und Reizregeln beim Bauen. Keine Spielersimulation im Backend. */
final class LogicAttentionRules
{
    private const DX = [0, 1, 0, -1];
    private const DY = [-1, 0, 1, 0];
    private const MODIFIERS = ['twice', 'if_blocked'];

    public static function logic(array $config, string $path): void
    {
        if ($config['mode'] === 'network') {
            self::network($config, $path);
            return;
        }
        $columns = strlen($config['board'][0]);
        $board = implode('', $config['board']);
        foreach ($config['board'] as $index => $row) {
            if (strlen($row) !== $columns) {
                throw new DraftError('invalid_grid', "$path/board/$index");
            }
        }
        if (substr_count($board, 'S') !== 1 || !str_contains($board, 'G')) {
            throw new DraftError('invalid_grid', "$path/board", hint: 'Genau ein S und mindestens ein G setzen.');
        }
        if (count(array_unique($config['commands'])) !== count($config['commands'])) {
            throw new DraftError('duplicate', "$path/commands");
        }
        $solution = $config['solution'];
        if (count($solution) > $config['max_commands'] || array_diff($solution, $config['commands']) !== []) {
            throw new DraftError('invalid_solution', "$path/solution", hint: 'Nur angebotene Befehle innerhalb des Limits nennen.');
        }
        foreach ($solution as $i => $cmd) {
            if (in_array($cmd, self::MODIFIERS, true) && (!isset($solution[$i + 1]) || in_array($solution[$i + 1], self::MODIFIERS, true))) {
                throw new DraftError('invalid_solution', "$path/solution/$i");
            }
        }
        $position = strpos($board, 'S');
        $heading = $config['direction'] ?? 1;
        $keys = false;
        $blocked = false;
        $goals = [];
        $switches = [];
        $steps = 0;
        for ($i = 0; $i < count($solution) && $steps < $config['max_steps']; $i++) {
            $cmd = $solution[$i];
            $repeat = 1;
            if (in_array($cmd, self::MODIFIERS, true)) {
                $next = $solution[++$i] ?? '';
                if ($next === '' || in_array($next, self::MODIFIERS, true)) {
                    throw new DraftError('invalid_solution', "$path/solution/$i", hint: 'Wiederholung und Bedingung brauchen einen einzelnen Folgebefehl.');
                }
                if ($cmd === 'if_blocked' && !$blocked) {
                    continue;
                }
                $repeat = $cmd === 'twice' ? 2 : 1;
                $cmd = $next;
            }
            for ($n = 0; $n < $repeat && $steps < $config['max_steps']; $n++, $steps++) {
                if ($cmd === 'left' || $cmd === 'right') {
                    $heading = ($heading + ($cmd === 'left' ? 3 : 1)) % 4;
                    $blocked = false;
                    continue;
                }
                if ($cmd === 'act') {
                    if ($board[$position] === 'X') {
                        $switches[$position] = true;
                    }
                    $blocked = false;
                    continue;
                }
                $dir = match ($cmd) {
                    'forward' => $heading,
                    'back' => ($heading + 2) % 4,
                    'north' => 0,
                    'east' => 1,
                    'south' => 2,
                    'west' => 3,
                };
                $pos = self::neighbor($position, $dir, $columns, strlen($board));
                $blocked = $pos < 0 || $board[$pos] === '#' || ($board[$pos] === 'D' && !$keys);
                if ($blocked) {
                    continue;
                }
                $position = $pos;
                $keys = $keys || $board[$pos] === 'K';
                if ($cmd !== 'back') {
                    $heading = $dir;
                }
                if ($board[$pos] === 'G') {
                    $goals[$pos] = true;
                }
            }
        }
        if (count($goals) !== substr_count($board, 'G') || count($switches) !== substr_count($board, 'X') || $board[$position] !== 'G') {
            throw new DraftError('unreachable_logic', "$path/solution", hint: 'Der Lösungszeuge muss alle Ziele besuchen, alle X schalten und auf einem G enden.');
        }
    }

    private static function neighbor(int $pos, int $direction, int $columns, int $size): int
    {
        $x = ($pos % $columns) + self::DX[$direction];
        $y = intdiv($pos, $columns) + self::DY[$direction];
        return $x < 0 || $x >= $columns || $y < 0 || $y * $columns + $x >= $size ? -1 : $y * $columns + $x;
    }

    private static function network(array $config, string $path): void
    {
        $cells = $config['cells'];
        $size = count($cells);
        $columns = $config['columns'];
        if ($size % $columns !== 0 || $size > 8 * $columns || count($config['solution']) !== $size) {
            throw new DraftError('invalid_grid', "$path/cells");
        }
        $seen = [];
        $queue = [];
        $masks = [];
        $goals = [];
        foreach ($cells as $index => $cell) {
            $turn = $config['solution'][$index];
            if (($cell['fixed'] ?? false) && $turn !== ($cell['rotation'] ?? 0)) {
                throw new DraftError('invalid_solution', "$path/solution/$index", hint: 'Feste Kachel kann nicht gedreht werden.');
            }
            // Schalter werden über gerade (ein) und ungerade (aus) bewertet.
            $ports = $cell['ports'];
            $masks[$index] = ($cell['switch'] ?? false)
                ? ($turn % 2 === 0 ? $ports : 0)
                : (($ports << $turn) | ($ports >> (4 - $turn))) & 15;
            if ($cell['source'] ?? false) {
                $seen[$index] = true;
                $queue[] = $index;
            }
            if ($cell['goal'] ?? false) {
                $goals[] = $index;
            }
        }
        if ($queue === [] || $goals === []) {
            throw new DraftError('invalid_grid', "$path/cells", hint: 'Quelle und Ziel angeben.');
        }
        for ($i = 0; $i < count($queue); $i++) {
            $pos = $queue[$i];
            for ($direction = 0; $direction < 4; $direction++) {
                if (($masks[$pos] & (1 << $direction)) === 0) {
                    continue;
                }
                $next = self::neighbor($pos, $direction, $columns, $size);
                if ($next >= 0 && !isset($seen[$next]) && ($masks[$next] & (1 << (($direction + 2) % 4))) !== 0) {
                    $seen[$next] = true;
                    $queue[] = $next;
                }
            }
        }
        if (array_diff($goals, array_keys($seen)) !== []) {
            throw new DraftError('unreachable_logic', "$path/solution", hint: 'Der Lösungszeuge verbindet alle Ziele durch passende Anschlüsse.');
        }
    }

    private static function targets(array $round): array
    {
        return array_values(array_column(array_filter($round['items'], static fn (array $item): bool =>
            array_diff($round['tags'], $item['tags']) === [] &&
            array_intersect($round['exclude_tags'] ?? [], $item['tags']) === []), 'id'));
    }

    public static function attention(array $config, string $path): void
    {
        foreach ($config['rounds'] as $index => $round) {
            $base = "$path/rounds/$index";
            $items = VariantRules::unique($round['items'], 'id', "$base/items");
            if ($config['mode'] === 'sequence') {
                if (!isset($round['sequence']) || array_diff($round['sequence'], array_keys($items)) !== []) {
                    throw new DraftError('missing_reference', "$base/sequence", hint: 'Nur ID vorhandener Reize verwenden.');
                }
            } elseif (isset($round['sequence'])) {
                throw new DraftError('invalid_value', "$base/sequence", hint: 'sequence ist nur im Reihenfolge-Modus zulässig.');
            } elseif ($config['mode'] === 'filter' && self::targets($round) === []) {
                throw new DraftError('unreachable_attention', "$base/tags", hint: 'Mindestens ein passender Reiz nötig.');
            } elseif ($config['mode'] === 'go_no_go' && count($items) !== 1) {
                throw new DraftError('invalid_count', "$base/items", hint: 'Go/No-Go braucht genau einen Reiz.');
            }
        }
    }

    public static function answer(array $config): array
    {
        $answers = [];
        foreach ($config['rounds'] as $round) {
            $targets = $config['mode'] === 'sequence' ? $round['sequence'] : self::targets($round);
            array_push($answers, ...($targets === [] ? ['wait'] : $targets));
        }
        return $answers;
    }
}
