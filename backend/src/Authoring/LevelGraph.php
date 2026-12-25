<?php

declare(strict_types=1);

namespace App\Authoring;

/**
 * Wohin die Figur in einem Kletterlevel kommt. Knoten sind Plätze, an denen sie stehen, federn oder im Aufwind
 * schweben kann, Kanten sind Schritte, Sprünge und Stürze. Rechnet nur auf Kacheln, die Weiten kommen aus
 * `LevelReach`. Rechnet vorsichtig: Ein Sprung braucht freie Kacheln bis zum Scheitel.
 */
final class LevelGraph
{
    /** Ziel einer Kante, die aus dem Level oder in eine Dachrinne führt. Danach geht es am Haltepunkt weiter. */
    public const FALL = -1;

    private const SOLID = '#';
    private const BOARD = '=';
    private const AWNING = '~';
    private const GUTTER = '^';
    private const UPDRAFT = 'u';
    private const AIR = '.';
    /** Was ein Zeichen für die Bewegung ist. Alles andere ist Luft. */
    private const TILES = [
        '#' => self::SOLID, '?' => self::SOLID, 'M' => self::SOLID, 'F' => self::SOLID, 'G' => self::SOLID, 'x' => self::SOLID,
        '=' => self::BOARD, '1' => self::BOARD, '2' => self::BOARD, '3' => self::BOARD,
        '~' => self::AWNING, '^' => self::GUTTER,
        'u' => self::UPDRAFT, 'a' => self::UPDRAFT, 'b' => self::UPDRAFT,
    ];
    /** Stücke, hinter denen der Aufwind weiterweht. */
    private const THINGS = 'STCo*$!';
    /** Lichtradius eines Schnittlings mit einer halben Kachel Reserve, er läuft hin und her. */
    private const CRITTER_LIGHT = 4.5;
    /** So viele Zeilen über den Füßen erreicht der offene Schirm einen Aufwind. */
    private const UPDRAFT_GRAB = 3;
    /** Eine Dachrinne auf Laufhöhe kostet beim Überspringen so viele Kacheln Weite. */
    private const GUTTER_COST = 2;

    private readonly int $columns;
    private readonly int $rows;
    /** @var list<string> */
    private readonly array $tiles;
    /** @var array<int, int> Freie Zeilen von hier nach oben, diese mitgezählt */
    private array $free = [];
    /** @var array<int, list<array{int, int, int, int, array, array}>> Ziel, Spalten von bis, Klasse, Flug, Fall */
    private array $edges = [];
    /** @var array<int, list<array{int, int, int}>> */
    private array $drops = [];

    /**
     * @param list<string> $rows
     * @param list<string> $powers
     * @param bool $areCratesOpen Kisten sind aufgebrochen, dafür braucht es den Riesenknopf
     */
    public function __construct(array $rows, private readonly array $powers, bool $areCratesOpen = false)
    {
        $this->rows = count($rows);
        $this->columns = strlen($rows[0]);
        $this->tiles = $this->tilesOf($rows, $areCratesOpen);
        for ($column = 0; $column < $this->columns; ++$column) {
            $free = LevelReach::MAX_FREE;
            for ($row = 0; $row < $this->rows; ++$row) {
                $isOpen = !in_array($this->tiles[$row][$column], [self::SOLID, self::GUTTER], true);
                $free = $isOpen ? min($free + 1, LevelReach::MAX_FREE) : 0;
                $this->free[$row * $this->columns + $column] = $free;
            }
        }
        for ($row = 0; $row < $this->rows; ++$row) {
            for ($column = 0; $column < $this->columns; ++$column) {
                $this->connect($column, $row);
            }
        }
    }

    /** @return array{int, int} Spalte und Zeile */
    public function place(int $node): array
    {
        $cell = $node % ($this->columns * $this->rows);

        return [$cell % $this->columns, intdiv($cell, $this->columns)];
    }

    /** Der Standplatz an dieser Stelle. */
    public function standing(int $column, int $row): ?int
    {
        return $this->isInside($column, $row) && in_array($this->ground($column, $row), [self::SOLID, self::BOARD], true) && $this->freeAt($column, $row) > 1
            ? $row * $this->columns + $column
            : null;
    }

    /** Wo die Figur steht, die hier wieder einsteigt, oder `FALL`. */
    public function landing(array $cell): int
    {
        [$column, $row] = $cell;

        return $this->freeAt($column, $row) > 0 ? $this->drop($column, $row)[0][0] : self::FALL;
    }

    /**
     * @param list<int> $starts
     * @param array{int, ?int}|null $barrier Spalte einer geschlossenen Schranke und ihre letzte Zeile, ohne Zeile ist die ganze Spalte zu
     * @return array<int, true>
     */
    public function reach(array $starts, int $class, ?array $barrier = null): array
    {
        $reached = array_fill_keys(array_filter($starts, static fn (int $node): bool => $node !== self::FALL), true);
        $open = array_keys($reached);
        while ($open) {
            $node = array_pop($open);
            foreach ($this->edges[$node] ?? [] as $edge) {
                if ($edge[0] !== self::FALL && !isset($reached[$edge[0]]) && $this->isUsable($node, $edge, $class, $barrier)) {
                    $reached[$edge[0]] = true;
                    $open[] = $edge[0];
                }
            }
        }

        return $reached;
    }

    /**
     * Kacheln, die die Figur von diesen Plätzen aus berührt.
     *
     * @param array<int, true> $nodes
     * @return array<string, true> Schlüssel „spalte,zeile“
     */
    public function touched(array $nodes, int $class, ?array $barrier = null): array
    {
        $cells = [];
        foreach ($nodes as $node => $_) {
            $cells += $this->around($node);
            foreach ($this->edges[$node] ?? [] as $edge) {
                if ($this->isUsable($node, $edge, $class, $barrier)) {
                    $cells += $this->along($node, $edge);
                }
            }
        }

        return $cells;
    }

    /**
     * Plätze, die eine dieser Kacheln berühren, im Stehen oder auf einem Weg, der hier beginnt.
     *
     * @param list<array{int, int}> $cells
     * @return array<int, true>
     */
    public function touching(array $cells, int $class, ?array $barrier = null): array
    {
        $keys = array_map(static fn (array $cell): string => implode(',', $cell), $cells);
        $columns = array_column($cells, 0);
        [$left, $right] = [min($columns) - 1, max($columns) + 1];
        $found = [];
        foreach ($this->edges as $node => $edges) {
            $column = $this->place($node)[0];
            $isTouching = $column >= $left && $column <= $right && $this->hasAny($this->around($node), $keys);
            if ($isTouching || array_any($edges, fn (array $edge): bool => $edge[1] <= $right && $edge[2] >= $left
                && $this->isUsable($node, $edge, $class, $barrier) && $this->hasAny($this->along($node, $edge), $keys))) {
                $found[$node] = true;
            }
        }

        return $found;
    }

    /**
     * Plätze, von denen aus ein Weg zu einem dieser Ziele führt, mit `FALL` als Ziel auch die vor einem Sturz.
     *
     * @param array<int, true> $targets
     * @return array<int, true>
     */
    public function leadingTo(array $targets, int $class, ?array $barrier = null): array
    {
        $sources = [];
        foreach ($this->edges as $node => $edges) {
            foreach ($edges as $edge) {
                if ($this->isUsable($node, $edge, $class, $barrier)) {
                    $sources[$edge[0]][] = $node;
                }
            }
        }
        $open = array_keys($targets);
        while ($open) {
            foreach ($sources[array_pop($open)] ?? [] as $source) {
                if (!isset($targets[$source])) {
                    $targets[$source] = true;
                    $open[] = $source;
                }
            }
        }

        return $targets;
    }

    /** Freie Zeilen von hier nach oben, diese mitgezählt. Seitlich vom Level ist es fest, darüber offen. */
    public function freeAt(int $column, int $row): int
    {
        if ($column < 0 || $column >= $this->columns || $row >= $this->rows) {
            return 0;
        }

        return $row < 0 ? LevelReach::MAX_FREE : $this->free[$row * $this->columns + $column];
    }

    private function hasAny(array $cells, array $keys): bool
    {
        return array_any($keys, static fn (string $key): bool => isset($cells[$key]));
    }

    private function isInside(int $column, int $row): bool
    {
        return $column >= 0 && $column < $this->columns && $row >= 0 && $row < $this->rows;
    }

    private function tileAt(int $column, int $row): string
    {
        return $this->isInside($column, $row) ? $this->tiles[$row][$column] : self::AIR;
    }

    private function ground(int $column, int $row): string
    {
        return $this->tileAt($column, $row + 1);
    }

    /** Stehen oder Federn an dieser Stelle. */
    private function footing(int $column, int $row): ?int
    {
        return $this->standing($column, $row)
            ?? ($this->isInside($column, $row) && $this->ground($column, $row) === self::AWNING && $this->freeAt($column, $row) > 1 ? $row * $this->columns + $column : null);
    }

    private function floating(int $column, int $row): int
    {
        return ($this->rows + $row) * $this->columns + $column;
    }

    private function isUsable(int $node, array $edge, int $class, ?array $barrier): bool
    {
        if ($edge[3] > $class) {
            return false;
        }
        if ($barrier === null || $edge[1] > $barrier[0] || $edge[2] < $barrier[0]) {
            return true;
        }
        if ($barrier[1] === null) {
            return false;
        }
        // Unter einer gezeichneten Schranke liegt Boden: Wer darunter beginnt und endet, geht unten durch.
        return $this->place($node)[1] > $barrier[1] && ($edge[0] === self::FALL || $this->place($edge[0])[1] > $barrier[1]);
    }

    /** @return list<string> */
    private function tilesOf(array $rows, bool $areCratesOpen): array
    {
        $lights = in_array('light', $this->powers, true) ? $this->critterLights($rows) : null;
        $tiles = [];
        foreach ($rows as $row => $line) {
            $tiles[$row] = '';
            foreach (str_split($line) as $column => $sign) {
                if (str_contains(self::THINGS, $sign)) {
                    $above = self::TILES[$rows[$row - 1][$column] ?? ''] ?? null;
                    $isBetween = $above === self::UPDRAFT && $rows[$row - 1][$column] === ($rows[$row + 1][$column] ?? '');
                    $sign = $isBetween ? self::UPDRAFT : self::AIR;
                }
                $tile = match (true) {
                    $sign === 'x' && $areCratesOpen => self::AIR,
                    $sign === 'l' => $lights === null ? self::AIR : self::BOARD,
                    $sign === 'L' => $lights !== null && $this->isLit($lights, $column, $row) ? self::BOARD : self::AIR,
                    default => self::TILES[$sign] ?? self::AIR,
                };
                $tiles[$row] .= $tile === self::UPDRAFT && !in_array('glide', $this->powers, true) ? self::AIR : $tile;
            }
        }

        return $tiles;
    }

    /** @return list<array{int, int, int}> Zeile und Spalten von bis, zwischen denen ein Schnittling sein Licht trägt */
    private function critterLights(array $rows): array
    {
        $carries = static fn (int $column, int $row): bool => isset($rows[$row][$column], $rows[$row + 1][$column])
            && (self::TILES[$rows[$row][$column]] ?? '') !== self::SOLID
            && in_array(self::TILES[$rows[$row + 1][$column]] ?? '', [self::SOLID, self::BOARD, self::AWNING], true);
        $lights = [];
        foreach ($rows as $row => $line) {
            foreach (str_split($line) as $column => $sign) {
                if ($sign !== 'W') {
                    continue;
                }
                $left = $right = $column;
                while ($carries($left - 1, $row)) {
                    --$left;
                }
                while ($carries($right + 1, $row)) {
                    ++$right;
                }
                $lights[] = [$row, $left, $right];
            }
        }

        return $lights;
    }

    private function isLit(array $lights, int $column, int $row): bool
    {
        return array_any($lights, static fn (array $light): bool => hypot(max($light[1] - $column, $column - $light[2], 0), $light[0] - $row) <= self::CRITTER_LIGHT);
    }

    private function connect(int $column, int $row): void
    {
        $isUpdraft = $this->tileAt($column, $row) === self::UPDRAFT;
        if ($isUpdraft) {
            $this->drift($column, $row);
        }
        $node = $this->footing($column, $row);
        if ($node === null) {
            return;
        }
        $this->edges[$node] ??= [];
        $lift = ($this->ground($column, $row) === self::AWNING ? LevelReach::SPRING : LevelReach::JUMP)
            + (in_array('glide', $this->powers, true) ? 1 : 0);
        $free = $this->freeAt($column, $row);
        for ($rise = 1; $rise <= LevelReach::MAX_RISE[$lift]; ++$rise) {
            $target = $free >= $rise + 2 ? $this->footing($column, $row - $rise) : null;
            foreach ([LevelReach::SAFE, LevelReach::FAIR, LevelReach::POSSIBLE] as $class) {
                if ($target !== null && LevelReach::gap($lift, $free, $rise, $class) >= 0) {
                    $this->link($node, $target, [$column, $column], $class, [$lift, $free, $rise, 0]);
                    break;
                }
            }
        }
        $this->grab($node, $column, $row, $free, [$column, $column], LevelReach::SAFE);
        $this->leave($node, $column, $row, $lift, $free);
    }

    /** Wege im Aufwind und aus ihm heraus. */
    private function drift(int $column, int $row): void
    {
        $node = $this->floating($column, $row);
        $this->edges[$node] = [];
        foreach ([[0, -1], [0, 1], [-1, 0], [1, 0]] as [$aside, $down]) {
            if ($this->tileAt($column + $aside, $row + $down) === self::UPDRAFT) {
                $span = [min($column, $column + $aside), max($column, $column + $aside)];
                $this->link($node, $this->floating($column + $aside, $row + $down), $span, LevelReach::SAFE);
            }
        }
        $this->fall($node, $column, $row, [$column, $column], LevelReach::SAFE, []);
        if ($this->freeAt($column, $row) > 1) {
            $this->leave($node, $column, $row, LevelReach::UPDRAFT, min($this->freeAt($column, $row), 3));
        }
    }

    /** Alle Wege nach links und rechts. */
    private function leave(int $node, int $column, int $row, int $lift, int $free): void
    {
        foreach ([-1, 1] as $direction) {
            foreach ([LevelReach::SAFE, LevelReach::FAIR, LevelReach::POSSIBLE] as $class) {
                $this->cross($node, [$column, $row], $direction, $lift, $free, $class);
            }
        }
    }

    /** Fliegt Spalte für Spalte weiter, bis die Weite aufgebraucht oder der Weg versperrt ist. */
    private function cross(int $node, array $from, int $direction, int $lift, int $free, int $class): void
    {
        [$column, $row] = $from;
        $cost = 0;
        for ($distance = 1; ; ++$distance) {
            $here = $column + $direction * $distance;
            $gap = $distance - 1;
            if ($here < 0 || $here >= $this->columns) {
                return;
            }
            $span = [min($column, $here), max($column, $here)];
            $sink = $this->sink($lift, $free, $gap + $cost, $class);
            if ($sink === null) {
                return;
            }
            for ($rise = 1; $rise <= LevelReach::MAX_RISE[$lift]; ++$rise) {
                $target = $this->footing($here, $row - $rise);
                // In eine niedrige Öffnung trifft nur, wer genauer springt.
                $tight = $class !== LevelReach::POSSIBLE && $gap > 0 && $free > $rise + 2 && $this->freeAt($here, $row - $rise) === 2 ? 1 : 0;
                if ($target !== null && LevelReach::gap($lift, $free, $rise, $class) >= $gap + $cost + $tight) {
                    $this->link($node, $target, $span, $class, [$lift, $free, $rise, $direction * $distance]);
                }
            }
            $this->grab($node, $here, $row, min($free, $this->freeAt($here, $row)), $span, $class);
            $open = $this->freeAt($here, $row + $sink);
            if ($class !== LevelReach::POSSIBLE && $gap > 0 && $open < min(3, $free)) {
                $sink = $this->sink($lift, $free, $gap + $cost + 1, $class);
                $open = $sink === null ? 0 : $this->freeAt($here, $row + $sink);
            }
            if ($open > 1) {
                $this->fall($node, $here, $row + $sink, $span, $class, [$lift, $free, -$sink, $direction * $distance]);
            } elseif ($sink !== null && $this->tileAt($here, $row + $sink) === self::GUTTER) {
                $this->link($node, self::FALL, $span, $class, [$lift, $free, -$sink, $direction * $distance]);
            }
            // Vom nächsten Standplatz auf gleicher Höhe kommt sie mindestens so weit.
            if ($lift < LevelReach::SPRING && $this->standing($here, $row) !== null) {
                return;
            }
            $above = $this->freeAt($here, $row);
            if ($this->tileAt($here, $row) === self::GUTTER) {
                $above = $this->freeAt($here, $row - 1) + 1;
                $cost = self::GUTTER_COST;
            }
            $free = min($free, $above);
            $sink = $free > 1 ? $this->sink($lift, $free, $distance + $cost, $class) : null;
            if ($sink === null || ($sink > 0 && $this->freeAt($here, $row + $sink) < min($sink + 1, LevelReach::MAX_FREE))) {
                return;
            }
        }
    }

    /** So viele Zeilen geht es bei dieser Lücke mindestens hinab. */
    private function sink(int $lift, int $free, int $gap, int $class): ?int
    {
        for ($sink = 0; $sink < $this->rows; ++$sink) {
            if (LevelReach::gap($lift, $free, -$sink, $class) >= $gap) {
                return $sink;
            }
        }

        return null;
    }

    /** Mit dem offenen Schirm in einen Aufwind hinein. */
    private function grab(int $node, int $column, int $row, int $free, array $span, int $class): void
    {
        for ($up = 0; $up <= self::UPDRAFT_GRAB && $up < $free; ++$up) {
            if ($this->tileAt($column, $row - $up) === self::UPDRAFT) {
                $this->link($node, $this->floating($column, $row - $up), $span, $class);
            }
        }
    }

    private function fall(int $node, int $column, int $row, array $span, int $class, array $flight): void
    {
        foreach ($this->drop($column, $row) as [$target, $aside, $end, $least]) {
            $wide = [min($span[0], $column + $aside), max($span[1], $column + $aside)];
            $this->link($node, $target, $wide, max($class, $least), $flight, [$column, $row, $end]);
        }
    }

    /**
     * Wo ein Fall endet: zuerst der Boden, dann Öffnungen in den Wänden, an denen die Figur vorbeikommt.
     *
     * @return list<array{int, int, int, int}> Ziel, Spalten daneben, letzte Zeile, Klasse
     */
    private function drop(int $column, int $row): array
    {
        return $this->drops[$row * $this->columns + $column] ??= $this->dropFrom($column, $row);
    }

    private function dropFrom(int $column, int $row): array
    {
        $aside = [];
        for ($y = $row; $y < $this->rows && $this->tileAt($column, $y) !== self::GUTTER; ++$y) {
            if ($this->tileAt($column, $y) === self::UPDRAFT) {
                $aside[] = [$this->floating($column, $y), 0, $y, LevelReach::SAFE];
            }
            if (in_array($this->ground($column, $y), [self::SOLID, self::BOARD, self::AWNING], true)) {
                return [[$this->footing($column, $y) ?? self::FALL, 0, $y, LevelReach::SAFE], ...$aside];
            }
            foreach ($y > $row ? [-1, 1] : [] as $side) {
                $target = $this->standing($column + $side, $y);
                if ($target !== null) {
                    $aside[] = [$target, $side, $y, $this->freeAt($column + $side, $y) > 2 ? LevelReach::FAIR : LevelReach::POSSIBLE];
                }
            }
        }

        return [[self::FALL, 0, min($y, $this->rows - 1), LevelReach::SAFE], ...$aside];
    }

    private function link(int $node, int $target, array $span, int $class, array $flight = [], array $fall = []): void
    {
        $key = $target === self::FALL ? "fall $span[0] $span[1]" : $target;
        if ($target !== $node && $class < ($this->edges[$node][$key][3] ?? PHP_INT_MAX)) {
            $this->edges[$node][$key] = [$target, $span[0], $span[1], $class, $flight, $fall];
        }
    }

    /** @return array<string, true> Was ein Platz selbst berührt, auch im Sprung auf der Stelle */
    private function around(int $node): array
    {
        [$column, $row] = $this->place($node);
        $isFloating = $node >= $this->columns * $this->rows;
        $isSpring = $this->ground($column, $row) === self::AWNING;
        $lift = $isSpring ? LevelReach::SPRING : LevelReach::JUMP;
        $top = $isFloating ? 1 : LevelReach::overhead($lift, $this->freeAt($column, $row));
        $cells = [];
        for ($aside = -1; $aside <= 1; ++$aside) {
            // Mit dem Kopf öffnet sie Kästchen.
            $ceiling = $this->freeAt($column + $aside, $row);
            if (!$isFloating && $ceiling > 1 && $ceiling <= LevelReach::overhead($lift, LevelReach::MAX_FREE)) {
                $cells[($column + $aside) . ',' . ($row - $ceiling)] = true;
            }
            for ($up = $isFloating ? -1 : 0; $up < $top; ++$up) {
                // An eine Wand gedrückt reicht sie nicht in eine Nische, in die der Körper nicht passt.
                if ($aside === 0 || $this->freeAt($column + $aside, $row - $up) > 1) {
                    $cells[($column + $aside) . ',' . ($row - $up)] = true;
                    $cells[($column + $aside) . ',' . ($row - $up - 1)] = true;
                }
            }
        }

        return $cells;
    }

    private function along(int $node, array $edge): array
    {
        [$column, $row] = $this->place($node);
        $cells = [];
        if ($edge[4]) {
            [$lift, $free, $rise, $distance] = $edge[4];
            foreach (LevelReach::touched($lift, $free, $rise, abs($distance)) as [$aside, $up]) {
                $cells[($column + ($distance < 0 ? -$aside : $aside)) . ',' . ($row - $up)] = true;
            }
        }
        if ($edge[5]) {
            [$at, $from, $to] = $edge[5];
            for ($y = $from - 1; $y <= $to; ++$y) {
                $cells["$at,$y"] = true;
            }
        }

        return $cells;
    }
}
