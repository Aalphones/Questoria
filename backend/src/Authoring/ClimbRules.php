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
    private const BUTTON = '*';
    /** Zählen je Mission einmal. */
    private const FINDS = [self::BUTTON => 'button', '$' => 'treasure'];

    public static function config(array $config, string $path): void
    {
        GestureRules::platformer($config, $path);
        if (isset($config['physics_profile'])) {
            PlatformerPhysicsRules::check($config, $path);
        }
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
        PlatformerPresentationRules::marked($config, $path);
    }

    /**
     * Regeln über alle Level einer Mission.
     *
     * @return list<array{code: string, path: string, hint: string}> Warnungen
     */
    public static function mission(array $mission, array $objects, string $path): array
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
        $warnings = self::routes($mission, $objects, $path);
        self::goals($mission, $objects, $path);

        return $warnings;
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

    /**
     * @return array{hasGates: bool, loot: array<string, int>, finds: array<string, string>, buttons: list<string>}
     *     Höchstwerte über alle Fassungen, `buttons` nennt die Knöpfe unter den Fundstellen
     */
    public static function rule(array $event, array $objects): array
    {
        $loot = $finds = $buttons = [];
        foreach (DataFlow::configs($event, $objects, '') as $config) {
            $amounts = self::threads($config);
            foreach (self::finds($config) as $cell => $resource) {
                $amounts[$resource] = ($amounts[$resource] ?? 0) + 1;
                $finds[$cell] ??= $resource;
            }
            $buttons += self::cells($config, [self::BUTTON]);
            foreach (array_filter($amounts) as $resource => $amount) {
                $loot[$resource] = max($loot[$resource] ?? 0, $amount);
            }
        }

        return ['hasGates' => self::hasGates($event, $objects), 'loot' => $loot, 'finds' => $finds, 'buttons' => array_keys($buttons)];
    }

    /** Der Fundmodus gibt einen Stern für die Tür und je einen für zwei Knöpfe. In jeder Lernstufe müssen beide zu holen sein. */
    public static function findStars(array $mission, array $objects, string $path): void
    {
        $holder = null;
        $variants = [];
        foreach ($mission['events'] as $step => $event) {
            if ($event['type'] !== self::TYPE) {
                continue;
            }
            $configs = iterator_to_array(DataFlow::configs($event, $objects, "$path/events/$step"));
            $hasButtons = array_any($configs, static fn (array $config): bool => self::cells($config, [self::BUTTON]) !== []);
            $hasTreasure = array_any($configs, static fn (array $config): bool => self::cells($config, ['$']) !== []);
            if (!$hasButtons) {
                if ($hasTreasure) {
                    throw new DraftError('invalid_star_mode', "$path/events/$step/config", hint: 'Ein Fundmodus-Abschnitt ohne die zwei gewerteten Knöpfe darf keine einmaligen Fundstücke enthalten.');
                }
                continue;
            }
            if ($holder !== null) {
                throw new DraftError('invalid_star_mode', "$path/events/$step/config", hint: "Die beiden Knöpfe liegen bereits in Abschnitt $holder. Nur ein gewerteter Fundabschnitt je Mission.");
            }
            $holder = $step;
            $variants = $configs;
        }
        if ($holder === null) {
            throw new DraftError('invalid_star_mode', "$path/star_mode", hint: 'finds braucht genau einen Kletterabschnitt mit zwei Knöpfen; weitere Abschnitte ohne Knöpfe oder einmalige Fundstücke sind erlaubt.');
        }
        $first = null;
        foreach ($variants as $base => $config) {
            $buttons = self::cells($config, [self::BUTTON]);
            if (count($buttons) !== 2) {
                throw new DraftError('invalid_star_mode', "$base/level", hint: 'finds braucht genau zwei Knöpfe „*“ im gewerteten Abschnitt, hier sind es ' . count($buttons) . '.');
            }
            $first ??= $buttons;
            if (array_diff_key($buttons, $first)) {
                throw new DraftError('invalid_star_mode', "$base/level", hint: 'Die Knöpfe in jeder Lernstufe an dieselben Stellen setzen: ' . implode(' und ', array_keys($first)) . ' (Spalte,Zeile ab 0).');
            }
        }
        self::buttonsReachable($mission, $objects, $path);
    }

    /** Ist jeder Knopf dieser Mission in jeder Fassung zu holen? Ohne Knopf `false`. */
    public static function buttonsReachable(array $mission, array $objects, string $path): bool
    {
        return self::allReachable($mission, $objects, $path, [self::BUTTON], 'Sterne und Erfolge zählen jeden Knopf dieses Levels.');
    }

    /** Ist jeder Faden dieser Mission in jeder Fassung zu holen? Ohne Faden `false`. */
    public static function threadsReachable(array $mission, array $objects, string $path): bool
    {
        return self::allReachable($mission, $objects, $path, array_keys(self::THREADS), 'Ein Erfolg verlangt alle Fäden dieses Levels.');
    }

    /** Es zählt, was ein Spieler dieser Welt je können kann: Mit Laterne oder Schirm darf er zurückkommen. */
    private static function allReachable(array $mission, array $objects, string $path, array $signs, string $why): bool
    {
        $isFound = false;
        foreach ($mission['events'] as $step => $event) {
            if ($event['type'] !== self::TYPE) {
                continue;
            }
            foreach (DataFlow::configs($event, $objects, "$path/events/$step") as $base => $config) {
                $cells = self::cells($config, $signs);
                $isFound = $isFound || $cells;
                $lost = array_key_first(array_diff_key($cells, LevelRoutes::touched($config['level'], MissionPowers::possible($objects))));
                if ($lost !== null) {
                    [$column, $row] = array_map(intval(...), explode(',', $lost));
                    throw new DraftError('unreachable_find', "$base/level/$row", hint: 'Zeile ' . ($row + 1) . ', Spalte ' . ($column + 1) . ": Dort kommt die Figur nicht heran. $why Höchstens 4 Zeilen über einen erreichbaren Boden setzen.");
                }
            }
        }

        return $isFound;
    }

    /** @return array<string, true> Stellen „spalte,zeile“ mit einem dieser Zeichen */
    private static function cells(array $config, array $signs): array
    {
        $cells = [];
        foreach ($config['level'] as $row => $line) {
            foreach (str_split($line) as $column => $sign) {
                if (in_array($sign, $signs, true)) {
                    $cells["$column,$row"] = true;
                }
            }
        }

        return $cells;
    }

    /**
     * Was in jeder Fassung eines Levels mit diesen Kräften zu holen ist.
     *
     * @param list<string> $powers
     * @return array<string, int> Menge je Rohstoff, Knöpfe und Fundstücke nur im ersten Lauf
     */
    public static function guaranteed(array $event, array $objects, bool $isFirst, array $powers): array
    {
        $least = null;
        foreach (DataFlow::configs($event, $objects, '') as $config) {
            $touched = LevelRoutes::touched($config['level'], $powers);
            $amounts = self::threads($config, $touched);
            foreach ($isFirst ? array_intersect_key(self::finds($config), $touched) : [] as $resource) {
                $amounts[$resource] = ($amounts[$resource] ?? 0) + 1;
            }
            $least ??= $amounts;
            foreach ($least as $resource => $amount) {
                $least[$resource] = min($amount, $amounts[$resource] ?? 0);
            }
        }

        return array_filter($least ?? []);
    }

    /**
     * Ist jede Fassung zu schaffen, mit den verlangten Kräften und mit allen, die ein Spieler außerdem haben kann?
     *
     * @return list<array{code: string, path: string, hint: string}> Warnungen
     */
    private static function routes(array $mission, array $objects, string $path): array
    {
        $powers = MissionPowers::required($mission, $objects);
        $possible = MissionPowers::possible($objects);
        $warnings = [];
        foreach ($mission['events'] as $step => $event) {
            if ($event['type'] !== self::TYPE) {
                continue;
            }
            foreach (DataFlow::configs($event, $objects, "$path/events/$step") as $base => $config) {
                self::config($config, $base);
                array_push($warnings, ...LevelRoutes::check($config, $powers, $possible, $base));
            }
        }

        return $warnings;
    }

    /** Ein Sammelziel darf nicht mehr verlangen, als sich in einem Lauf holen lässt. */
    private static function goals(array $mission, array $objects, string $path): void
    {
        foreach ($mission['objectives'] ?? [] as $index => $goal) {
            $most = $goal['type'] === 'collected_at_least' ? self::yield($mission, $objects, $goal['id']) : null;
            if ($most !== null && $goal['amount'] > $most) {
                throw new DraftError('unreachable_goal', "$path/objectives/$index/amount", hint: "Ein Lauf bringt höchstens $most {$goal['id']}, gezählt in der ärmsten Fassung und ohne Unerreichbares. Menge senken oder mehr im Level verteilen.");
            }
        }
    }

    /** Höchstertrag des ersten Laufs, `null` bei beliebig vielen Runden. */
    private static function yield(array $mission, array $objects, string $resource): ?int
    {
        $powers = MissionPowers::required($mission, $objects);
        $rounds = $mission['rounds'] ?? ['start' => 0, 'end' => -1, 'count' => 1];
        $most = 0;
        foreach ($mission['events'] as $step => $event) {
            if ($event['type'] !== self::TYPE && $event['type'] !== 'runner') {
                continue;
            }
            $count = $step >= $rounds['start'] && $step <= $rounds['end'] ? $rounds['count'] : 1;
            if ($count === 'free') {
                return null;
            }
            if ($event['type'] === 'runner') {
                $most += $count * RunnerRules::yield($event['config'], $resource);
                continue;
            }
            $most += self::guaranteed($event, $objects, true, $powers)[$resource] ?? 0;
            $most += ($count - 1) * (self::guaranteed($event, $objects, false, $powers)[$resource] ?? 0);
        }

        return $most;
    }

    /**
     * @param array<string, true>|null $touched nur diese Stellen zählen, ohne Angabe alle
     * @return array<string, int> Fäden, die jeder Lauf bringt, je Rohstoff
     */
    private static function threads(array $config, ?array $touched = null): array
    {
        $resource = $config['loot']['thread'] ?? null;
        if ($resource === null) {
            return [];
        }
        $total = 0;
        foreach ($config['level'] as $row => $line) {
            foreach (str_split($line) as $column => $sign) {
                if ($touched === null || isset($touched["$column,$row"])) {
                    $total += self::THREADS[$sign] ?? 0;
                }
            }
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
