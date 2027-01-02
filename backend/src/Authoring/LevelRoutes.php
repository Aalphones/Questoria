<?php

declare(strict_types=1);

namespace App\Authoring;

/**
 * Ist ein Kletterlevel zu schaffen? Setzt die Form voraus, die `LevelRules` prüft. Die erste verletzte Regel
 * wird gemeldet, mit Zeile und Spalte ab 1 und dem, was zu tun ist.
 */
final class LevelRoutes
{
    /** Alle Kräfte, die im Klettern Wege öffnen, mit dem Namen aus dem Spiel. */
    private const POWERS = ['glide' => 'Schirm', 'light' => 'Laterne'];
    private const GOALS = ['C' => 'Haltepunkt', '!' => 'Tor', 'T' => 'Tür'];
    /** Was `loot` je Eintrag im Level erwartet. */
    private const LOOT = ['thread' => ['o', '?'], 'button' => ['*'], 'treasure' => ['$']];
    /** Weiter soll ein Sturz nicht zurückwerfen. */
    private const MAX_SECTION = 40;
    /** So viele weitere Stellen nennt ein Hinweis. */
    private const MAX_LISTED = 5;

    /** @var array<string, array<string, true>> */
    private static array $touched = [];

    /** @var array<string, list<array{int, int}>> */
    private readonly array $cells;
    /** @var list<array{trigger: array{int, int}, column: int, end: int, blocks: array<int, list<array{int, int}>>}> */
    private readonly array $gates;

    private function __construct(private readonly array $config, private readonly string $path)
    {
        $cells = [];
        foreach ($config['level'] as $row => $line) {
            foreach (str_split($line) as $column => $sign) {
                $cells[$sign][] = [$column, $row];
            }
        }
        $this->cells = $cells;
        $this->gates = $this->gates();
    }

    /**
     * @param list<string> $powers Kräfte, die die Mission verlangt
     * @param list<string> $others Kräfte, die ein Spieler außerdem schon haben kann
     * @return list<array{code: string, path: string, hint: string}> Warnungen
     */
    public static function check(array $config, array $powers, array $others, string $path): array
    {
        $level = new self($config, $path);
        if (!isset($level->cells['l']) && !isset($level->cells['L'])) {
            // Ohne Leuchtflächen ändert die Laterne keinen Weg.
            $others = array_diff($others, ['light']);
        }
        $surfaces = PhysicalRouteWitness::surfaces($config);
        $physical = ($config['physics_profile']['version'] ?? null) === 2;
        $manual = [];
        $graphs = $opened = [];
        foreach (self::variants($powers, $others) as $variant) {
            $graphs[] = [new LevelGraph($config['level'], $variant), $variant];
            if (isset($level->cells['G'], $level->cells['x'])) {
                $opened[] = [new LevelGraph($config['level'], $variant, true), $variant];
            }
        }
        foreach ($graphs as [$graph, $variant]) {
            $level->answers($graph, $variant);
        }
        foreach ($graphs as [$graph, $variant]) {
            if ($physical) {
                // A restart must not depend on a carrier that has already left.
                foreach (['S', 'C'] as $sign) {
                    foreach ($level->cells[$sign] ?? [] as $cell) {
                        if ($graph->landing($cell) === LevelGraph::FALL) {
                            throw $level->floorless($sign, $cell);
                        }
                    }
                }
            }
            try {
                $level->goals($graph, $variant);
            } catch (DraftError $error) {
                if (!$physical || !$surfaces || $error->getMessage() !== 'unreachable_goal_tile') {
                    throw $error;
                }
                $witness = PhysicalRouteWitness::from($graph, $graph->landing($level->cells['S'][0]), $surfaces);
                if (!$witness['claimed'] || !array_all($level->cells['C'] ?? [], static fn (array $cell): bool => isset($witness['touched'][implode(',', $cell)]))
                    || !array_any($level->doorway(), static fn (array $cell): bool => isset($witness['touched'][implode(',', $cell)]))) {
                    throw $error;
                }
                $manual[] = ['code' => 'physical_route_manual', 'path' => $error->path, 'hint' => 'Physische Route benötigt praktische Spielprüfung. Das Raster allein reicht nicht; eine geometrisch mögliche Verbindung über deklarierte Kollisionskörper wurde gefunden, aber nicht simuliert. Rasterhinweis: ' . $error->hint];
            }
        }
        foreach ([...$graphs, ...$opened] as [$graph]) {
            try {
                $level->deadEnds($graph);
            } catch (DraftError $error) {
                if (!$physical || !$surfaces || $error->getMessage() !== 'level_dead_end' || !preg_match('/Zeile (\d+), Spalte (\d+)/', $error->hint ?? '', $matches)) {
                    throw $error;
                }
                $trap = [(int) $matches[2] - 1, (int) $matches[1] - 1];
                $witness = PhysicalRouteWitness::from($graph, $graph->landing($trap), $surfaces);
                if (!$witness['claimed'] || !array_any($level->doorway(), static fn (array $cell): bool => isset($witness['touched'][implode(',', $cell)]))) {
                    throw $error;
                }
                $manual[] = ['code' => 'physical_route_manual', 'path' => $error->path, 'hint' => 'Physische Flucht aus dem Raster-Sackgassenhinweis ist geometrisch möglich, aber nicht simuliert; tatsächliche Route und Wiederherstellung im Spiel prüfen. Rasterhinweis: ' . $error->hint];
            }
        }
        foreach ($graphs as [$graph]) {
            $level->bypasses($graph);
        }
        $level->loot();

        if ($physical && !$manual) {
            $manual[] = $level->warning('physical_route_manual', '/level', 'Rasterprüfung erfasst bewegte Kollisionskörper und Schaltbedingungen nicht. Tatsächliche Physikroute, Rätsel und sichere Wiederherstellung im Spiel prüfen.');
        }
        return [...$manual, ...$level->lostItems([...$graphs, ...$opened]), ...$level->sections(), ...$level->lines()];
    }

    /**
     * Was mit diesen Kräften zu holen ist, ohne Items aus Kästchen.
     *
     * @param list<string> $powers
     * @return array<string, true> Schlüssel „spalte,zeile“
     */
    public static function touched(array $rows, array $powers): array
    {
        return self::$touched[implode(',', $powers) . '|' . implode('/', $rows)] ??= self::touchedBy(new LevelGraph($rows, $powers), $rows);
    }

    /** @return list<list<string>> Zuerst nur die verlangten Kräfte, dann jede Menge, die ein Spieler außerdem haben kann */
    private static function variants(array $powers, array $others): array
    {
        $variants = [$powers];
        foreach (array_diff($others, $powers) as $power) {
            foreach ($variants as $variant) {
                $variants[] = [...$variant, $power];
            }
        }

        return $variants;
    }

    private static function touchedBy(LevelGraph $graph, array $rows): array
    {
        $starts = [];
        foreach ($rows as $row => $line) {
            foreach (str_split($line) as $column => $sign) {
                if (in_array($sign, ['S', 'C', '!'], true)) {
                    $starts[] = $graph->landing([$column, $row]);
                }
            }
        }

        return $graph->touched($graph->reach($starts, LevelReach::FAIR), LevelReach::FAIR);
    }

    private function gates(): array
    {
        $triggers = $this->sorted('!');
        $gates = [];
        foreach ($triggers as $index => $trigger) {
            $next = $triggers[$index + 1][0] ?? PHP_INT_MAX;
            $barrier = array_values(array_filter($this->cells['|'], static fn (array $cell): bool => $cell[0] > $trigger[0] && $cell[0] < $next));
            $blocks = [];
            foreach ([1, 2, 3] as $answer) {
                $block = array_filter($this->cells[$answer] ?? [], static fn (array $cell): bool => $cell[0] > $trigger[0] && $cell[0] < $barrier[0][0]);
                if ($block) {
                    $blocks[$answer] = array_values($block);
                }
            }
            $gates[] = ['trigger' => $trigger, 'column' => $barrier[0][0], 'end' => count($barrier) - 1, 'blocks' => $blocks];
        }

        return $gates;
    }

    /** @return list<array{int, int}> Von links nach rechts */
    private function sorted(string $sign): array
    {
        $cells = $this->cells[$sign] ?? [];
        usort($cells, static fn (array $first, array $second): int => $first[0] <=> $second[0]);

        return $cells;
    }

    /** Vom Tor aus ist bei geschlossener Schranke jeder Antwortblock zu betreten. */
    private function answers(LevelGraph $graph, array $powers): void
    {
        foreach ($this->gates as $gate) {
            $barrier = [$gate['column'], null];
            $start = $graph->landing($gate['trigger']);
            if ($start === LevelGraph::FALL) {
                throw $this->floorless('!', $gate['trigger']);
            }
            $reached = $graph->reach([$start], LevelReach::SAFE, $barrier);
            foreach ($gate['blocks'] as $answer => $block) {
                $targets = $this->standsOn($graph, $block);
                if (!array_intersect_key($targets, $reached)) {
                    $label = "Antwortblock „{$answer}“";
                    throw $this->blocked('unreachable_answer', $graph, $powers, $reached, $targets, $block[0], $label, $barrier);
                }
            }
        }
    }

    /** Vom Start aus sind bei offenen Schranken alle Haltepunkte, Tore und die Tür zu erreichen. */
    private function goals(LevelGraph $graph, array $powers): void
    {
        $start = $graph->landing($this->cells['S'][0]);
        if ($start === LevelGraph::FALL) {
            throw $this->floorless('S', $this->cells['S'][0]);
        }
        $reached = $graph->reach([$start], LevelReach::SAFE);
        $touched = $graph->touched($reached, LevelReach::SAFE);
        $goals = [];
        foreach (self::GOALS as $sign => $name) {
            foreach ($this->cells[$sign] ?? [] as $cell) {
                $goals[] = [$cell, $sign, "$name „{$sign}“"];
            }
        }
        usort($goals, static fn (array $first, array $second): int => $first[0][0] <=> $second[0][0]);
        foreach ($goals as [$cell, $sign, $label]) {
            if ($sign !== 'T' && $graph->landing($cell) === LevelGraph::FALL) {
                throw $this->floorless($sign, $cell);
            }
            $area = $sign === 'T' ? $this->doorway() : [$cell];
            if (!array_any($area, static fn (array $part): bool => isset($touched[implode(',', $part)]))) {
                throw $this->blocked('unreachable_goal_tile', $graph, $powers, $reached, $graph->touching($area, LevelReach::SAFE), $cell, $label);
            }
        }
    }

    /** Von jedem Platz geht es weiter. Wer abstürzt, steht wieder am Haltepunkt. */
    private function deadEnds(LevelGraph $graph): void
    {
        $stops = [...$this->cells['S'], ...$this->sorted('C'), ...$this->sorted('!')];
        $exits = $graph->touching($this->doorway(), LevelReach::FAIR) + [LevelGraph::FALL => true];
        $starts = array_map($graph->landing(...), $stops);
        $this->noTrap($graph, $graph->reach($starts, LevelReach::POSSIBLE), $graph->leadingTo($exits, LevelReach::FAIR), 'zur Tür');
        foreach ($this->gates as $gate) {
            $barrier = [$gate['column'], null];
            $before = array_filter($stops, static fn (array $cell): bool => $cell[0] < $gate['column']);
            $reached = $graph->reach(array_map($graph->landing(...), $before), LevelReach::POSSIBLE, $barrier);
            foreach ($gate['blocks'] as $answer => $block) {
                $exits = $this->standsOn($graph, $block) + [LevelGraph::FALL => true];
                $this->noTrap($graph, $reached, $graph->leadingTo($exits, LevelReach::FAIR, $barrier), "zum Antwortblock „{$answer}“, solange das Tor zu ist");
            }
        }
    }

    private function noTrap(LevelGraph $graph, array $reached, array $leading, string $goal): void
    {
        $trapped = array_map($graph->place(...), array_keys(array_diff_key($reached, $leading)));
        if ($trapped) {
            throw $this->error('level_dead_end', min($trapped), "Von hier führt kein Weg mehr $goal. Eine Stufe von höchstens 3 Kacheln oder einen Ausgang bauen.");
        }
    }

    /**
     * Im Spiel sperrt ein geschlossenes Tor die ganze Spalte. Ein Gang unter der gezeichneten Schranke endete dort
     * an einer unsichtbaren Wand.
     */
    private function bypasses(LevelGraph $graph): void
    {
        foreach ($this->gates as $gate) {
            $reached = $graph->reach([$graph->landing($gate['trigger'])], LevelReach::POSSIBLE, [$gate['column'], $gate['end']]);
            $isPassed = array_any(array_keys($reached), static fn (int $node): bool => $graph->place($node)[0] > $gate['column']);
            if (!$isPassed) {
                continue;
            }
            $row = $gate['end'] + 1;
            while ($graph->freeAt($gate['column'], $row) === 0) {
                ++$row;
            }
            throw $this->error('gate_bypass', [$gate['column'], $row], 'Hier führt ein Weg unter der Schranke hindurch. Die Spalte unter „|“ bis zum unteren Rand mit „#“ schließen.');
        }
    }

    private function loot(): void
    {
        foreach (self::LOOT as $entry => $signs) {
            $first = null;
            foreach ($signs as $sign) {
                $first ??= $this->cells[$sign][0] ?? null;
            }
            $label = '„' . implode('“ oder „', $signs) . '“';
            if ($first !== null && !isset($this->config['loot'][$entry])) {
                $sign = $this->config['level'][$first[1]][$first[0]];
                throw $this->error('loot_mismatch', $first, "„{$sign}“ gibt keinen Rohstoff her. loot.$entry eintragen oder das Zeichen entfernen.");
            }
            if ($first === null && isset($this->config['loot'][$entry])) {
                throw new DraftError('loot_mismatch', "$this->path/loot/$entry", hint: "Im Level steht kein $label. Zeichen setzen oder den Eintrag entfernen.");
            }
        }
    }

    private function lostItems(array $graphs): array
    {
        $touched = [];
        foreach ($graphs as [$graph]) {
            $touched += self::touchedBy($graph, $this->config['level']);
        }
        $lost = [];
        foreach (array_merge(...array_values(self::LOOT)) as $sign) {
            foreach ($this->cells[$sign] ?? [] as [$column, $row]) {
                if (!isset($touched["$column,$row"])) {
                    $lost[] = [[$column, $row], $sign];
                }
            }
        }
        if (!$lost) {
            return [];
        }
        [$cell, $sign] = $lost[0];
        $more = array_map(static fn (array $item): string => 'Zeile ' . ($item[0][1] + 1) . ', Spalte ' . ($item[0][0] + 1), array_slice($lost, 1, self::MAX_LISTED));
        $rest = count($lost) - 1 - count($more);
        $hint = "An „{$sign}“ kommt die Figur nicht heran. Höchstens 4 Zeilen über einen erreichbaren Boden setzen."
            . ($more ? ' Ebenso ' . implode('; ', $more) . ($rest ? " und $rest weitere" : '') . '.' : '');

        return [$this->warning('unreachable_item', "/level/$cell[1]", self::at($cell) . $hint)];
    }

    private function sections(): array
    {
        $stops = array_column([...$this->cells['S'], ...$this->cells['C'] ?? [], ...$this->cells['!'] ?? [], ...$this->cells['T']], 0);
        sort($stops);
        $long = [];
        foreach (array_slice($stops, 1) as $index => $column) {
            if ($column - $stops[$index] > self::MAX_SECTION) {
                $long[] = $this->warning('long_section', '/level', 'Zwischen Spalte ' . ($stops[$index] + 1) . ' und ' . ($column + 1) . ' liegt kein Haltepunkt. Dazwischen „C“ setzen, höchstens ' . self::MAX_SECTION . ' Spalten auseinander.');
            }
        }

        return $long;
    }

    private function lines(): array
    {
        $door = $this->cells['T'][0][0];
        $unused = [];
        foreach ($this->config['lines'] ?? [] as $index => $line) {
            if (($this->config['physics_profile']['version'] ?? null) !== 2 && $line['at'] > $door) {
                $unused[] = $this->warning('unused_line', "/lines/$index/at", "Die Tür steht in Spalte $door, gezählt ab 0. Dahinter spricht niemand mehr, die Zeile weiter nach links setzen.");
            }
        }

        return $unused;
    }

    /** Die Tür ist zwei Kacheln hoch. */
    private function doorway(): array
    {
        [$column, $row] = $this->cells['T'][0];

        return [[$column, $row], [$column, $row - 1]];
    }

    /** @return array<int, true> */
    private function standsOn(LevelGraph $graph, array $block): array
    {
        $nodes = array_map(static fn (array $cell): ?int => $graph->standing($cell[0], $cell[1] - 1), $block);

        return array_fill_keys(array_filter($nodes, static fn (?int $node): bool => $node !== null), true);
    }

    /**
     * Sucht die Stelle, an der es hakt: den erreichbaren Platz, der dem ersten unerreichbaren vor dem Ziel am nächsten ist.
     *
     * @param array<int, true> $reached
     * @param array<int, true> $targets Plätze, mit denen das Ziel erreicht wäre
     */
    private function blocked(string $code, LevelGraph $graph, array $powers, array $reached, array $targets, array $goal, string $label, ?array $barrier = null): DraftError
    {
        $power = $this->missingPower($powers, $goal, $barrier);
        if ($targets === []) {
            return $this->error($code, $goal, "$label ist von keinem Platz aus zu erreichen. 2 Zeilen darüber frei lassen und höchstens 3 Zeilen darunter Boden setzen.$power");
        }
        $end = $label . ' in ' . rtrim(self::at($goal), ': ') . " ist sonst nicht zu erreichen.$power";
        [$from, $to] = $this->nearest($graph, $reached, $graph->leadingTo($targets, LevelReach::SAFE, $barrier));
        $rise = $from[1] - $to[1];
        $direction = $to[0] <=> $from[0];
        $lift = in_array('glide', $powers, true) ? LevelReach::GLIDE : LevelReach::JUMP;
        $highest = LevelReach::MAX_RISE[$lift];
        if ($rise > $highest) {
            return $this->error($code, [$to[0], $to[1] + 1], "Die Stufe ist zu hoch, $rise Kacheln über dem nächsten Boden. Höchstens $highest höher bauen oder eine Stufe dazwischensetzen. $end");
        }
        $widest = LevelReach::gap($lift, LevelReach::MAX_FREE, $rise, LevelReach::SAFE);
        if (abs($to[0] - $from[0]) - 1 > $widest) {
            return $this->error($code, [$from[0] + $direction, $from[1] + 1], "Die Lücke ist zu breit. Höchstens $widest freie Kacheln lassen oder eine Plattform einsetzen.{$this->unlit($powers, $from[0], $to[0])} $end");
        }

        return $this->error($code, [$from[0] + $direction, $from[1]], "Hier ist der Weg versperrt. Zum Gehen 2, für einen Sprung 5 Zeilen über dem Boden frei lassen. $end");
    }

    /** Leuchtflächen in der Lücke, die für den Autor wie Plattformen aussehen und keine sind. */
    private function unlit(array $powers, int $from, int $to): string
    {
        $isInGap = static fn (array $cell): bool => $cell[0] > min($from, $to) && $cell[0] < max($from, $to);

        return in_array('light', $powers, true) && array_any($this->cells['L'] ?? [], $isInGap)
            ? ' Eine Leuchtfläche „L“ trägt nur, wenn sie höchstens 4 Kacheln neben dem Laufweg eines Schnittlings „W“ liegt.'
            : '';
    }

    /** @return array{array{int, int}, array{int, int}} */
    private function nearest(LevelGraph $graph, array $reached, array $leading): array
    {
        $froms = array_map($graph->place(...), array_keys($reached));
        $best = [];
        $least = INF;
        foreach (array_keys($leading) as $node) {
            $to = $graph->place($node);
            foreach ($froms as $from) {
                $rise = $from[1] - $to[1];
                $cost = abs($to[0] - $from[0]) + ($rise > 0 ? 2 * $rise : -$rise / 4);
                if ($cost < $least) {
                    $least = $cost;
                    $best = [$from, $to];
                }
            }
        }

        return $best;
    }

    /** Ginge es mit einer Kraft, die die Mission nicht verlangt? */
    private function missingPower(array $powers, array $goal, ?array $barrier): string
    {
        $start = $barrier === null ? $this->cells['S'][0] : array_find($this->gates, static fn (array $gate): bool => $gate['column'] === $barrier[0])['trigger'];
        foreach (array_diff_key(self::POWERS, array_flip($powers)) as $power => $name) {
            $stronger = new LevelGraph($this->config['level'], [...$powers, $power]);
            $reached = $stronger->reach([$stronger->landing($start)], LevelReach::SAFE, $barrier);
            // Auf einem Antwortblock muss die Figur stehen, alles andere berührt sie.
            $isReached = $barrier === null
                ? isset($stronger->touched($reached, LevelReach::SAFE)["$goal[0],$goal[1]"])
                : isset($reached[$stronger->standing($goal[0], $goal[1] - 1) ?? LevelGraph::FALL]);
            if ($isReached) {
                return " Mit $name geht es: dafür in der Bedingung der Mission item_owned mit einem Ding verlangen, dessen power „{$power}“ ist.";
            }
        }

        return '';
    }

    private function floorless(string $sign, array $cell): DraftError
    {
        return $this->error('unreachable_goal_tile', $cell, "Unter „{$sign}“ fehlt der Boden. Nach einem Sturz geht es hier weiter, die Figur fiele sofort wieder. Boden darunter und 2 freie Zeilen lassen.");
    }

    private function warning(string $code, string $path, string $hint): array
    {
        return ['code' => $code, 'path' => $this->path . $path, 'hint' => $hint];
    }

    private function error(string $code, array $cell, string $hint): DraftError
    {
        return new DraftError($code, "$this->path/level/$cell[1]", hint: self::at($cell) . $hint);
    }

    private static function at(array $cell): string
    {
        return 'Zeile ' . ($cell[1] + 1) . ', Spalte ' . ($cell[0] + 1) . ': ';
    }
}
