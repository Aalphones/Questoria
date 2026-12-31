<?php

declare(strict_types=1);

namespace App\Authoring;

/** Semantic, authoring-only checks for the shared bounded inline runner course. */
final class RunnerRules
{
    private const PIECES = [
        'ground' => ['pickup', 'hurdle', 'overhang', 'block'],
        'flight' => ['pickup', 'ring', 'block', 'enemy'],
        'troop' => ['pickup', 'block', 'enemy', 'gate', 'ally', 'module'],
    ];

    public static function check(array $config, string $path): void
    {
        self::checkFlat(self::compile($config, $path), $path);
    }

    /** Fixed-seed reusable chunks compile into the same flat rows as older levels. */
    public static function compile(array $config, string $path = '/config'): array
    {
        if (!isset($config['course'])) {
            return $config;
        }
        $course = $config['course'];
        $fail = static function (string $where, string $hint) use ($path): never {
            throw new DraftError('invalid_value', "$path/course/$where", hint: $hint);
        };
        if (isset($config['rows']) || !is_array($course) || !is_array($course['chunks'] ?? null) || !is_array($course['sequence'] ?? null)
            || count($course['chunks']) < 4 || count($course['chunks']) > 32 || count($course['sequence']) < 4 || count($course['sequence']) > 32
            || array_diff(array_keys($course), ['chunks','sequence','seed']) !== [] || (isset($course['seed']) && (!is_int($course['seed']) || $course['seed'] < 1 || $course['seed'] > 2147483646))) {
            $fail('', 'Entweder rows oder eine begrenzte Chunk-Bibliothek mit mindestens vier Abschnitten.');
        }
        unset($config['course']);
        $library = [];
        $sourceRows = 0;
        foreach ($course['chunks'] as $i => $chunk) {
            if (!is_array($chunk) || !is_string($chunk['id'] ?? null) || !preg_match('/^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/D', $chunk['id']) || in_array($chunk['id'], ['__proto__','constructor','prototype'], true) || isset($library[$chunk['id']])
                || !in_array($chunk['phase'] ?? null, ['intro','body','recovery','finish'], true) || !is_int($chunk['length'] ?? null) || $chunk['length'] < 2 * $config['speed'] || $chunk['length'] > 2400 || !is_array($chunk['rows'] ?? null) || count($chunk['rows']) > 64
                || array_diff(array_keys($chunk), ['id','phase','length','rows','checkpoints']) !== []) {
                $fail("chunks/$i", 'Eindeutige ID, Phase, Länge und lokale Reihen sind erforderlich.');
            }
            $sourceRows += count($chunk['rows']);
            if ($sourceRows > 400 || ($chunk['phase'] === 'body' && !$chunk['rows'])) {
                $fail("chunks/$i", 'Body braucht mindestens eine Reihe; Bibliothek höchstens 400 Reihen.');
            }
            $local = $config;
            $local['length'] = $chunk['length'];
            $local['rows'] = $chunk['rows'];
            $local['checkpoints'] = $chunk['checkpoints'] ?? [];
            unset($local['curves'], $local['required_collect'], $local['required_enemies']);
            self::checkFlat($local, "$path/course/chunks/$i", true);
            if ($chunk['phase'] === 'recovery') {
                foreach ($chunk['rows'] as $row) {
                    if (array_any($row['pieces'], static fn (array $piece): bool => !in_array($piece['kind'], ['pickup','ring','ally'], true))) {
                        $fail("chunks/$i", 'Erholungsabschnitte enthalten nur Fundstücke, Ringe oder Verbündete.');
                    }
                }
            }
            $library[$chunk['id']] = $chunk;
        }
        $random = $course['seed'] ?? 1;
        $offset = 0;
        $body = $recovery = false;
        $rows = $points = [];
        foreach ($course['sequence'] as $i => $slot) {
            $choices = is_string($slot) ? [$slot] : $slot;
            if (!is_array($choices) || !array_is_list($choices) || count($choices) < 1 || count($choices) > 4 || !array_all($choices, static fn (mixed $id): bool => is_string($id) && isset($library[$id])) || count(array_unique($choices)) !== count($choices)) {
                $fail("sequence/$i", 'Slot referenziert ein bis vier verschiedene vorhandene Chunks.');
            }
            $options = array_map(static fn (string $id): array => $library[$id], $choices);
            $first = $options[0];
            if (array_any($options, static fn (array $ch): bool => $ch['phase'] !== $first['phase'] || $ch['length'] !== $first['length'])) {
                $fail("sequence/$i", 'Varianten eines Slots brauchen gleiche Phase und Länge.');
            }
            if ($i === 0 ? $first['phase'] !== 'intro' : ($i === count($course['sequence']) - 1 ? $first['phase'] !== 'finish' : !in_array($first['phase'], ['body','recovery'], true))) {
                $fail("sequence/$i", 'Intro zuerst, Finish zuletzt, dazwischen Body und Recovery.');
            }
            if ($first['phase'] === 'body') {
                $body = true;
            }
            if ($first['phase'] === 'recovery') {
                if (!$body) {
                    $fail("sequence/$i", 'Recovery folgt einem Body.');
                }
                $recovery = true;
            }
            $random = ($random * 48271) % 2147483647;
            $selected = $options[$random % count($options)];
            foreach ($selected['rows'] as $row) {
                $row['at'] += $offset;
                $rows[] = $row;
            }
            foreach ($selected['checkpoints'] ?? [] as $point) {
                $points[] = $point + $offset;
            }
            $offset += $selected['length'];
            if ($offset > $config['length'] || count($rows) > 200 || count($points) > 20) {
                $fail("sequence/$i", 'Streckenlänge, Reihen- oder Kontrollpunktlimit überschritten.');
            }
        }
        if ($offset !== $config['length'] || !$body || !$recovery) {
            $fail('sequence', 'Summierte Längen müssen length ergeben, Body und Recovery sind erforderlich.');
        }
        $previous = 0;
        foreach ($config['checkpoints'] ?? [] as $point) {
            if ($point <= $previous || $point >= $config['length']) {
                $fail('sequence', 'Globale Kontrollpunkte müssen aufsteigend innerhalb der Strecke liegen.');
            }
            $previous = $point;
        }
        $points = [...$points, ...($config['checkpoints'] ?? [])];
        sort($points, SORT_NUMERIC);
        if (count($points) > 20 || count(array_unique($points)) !== count($points)) {
            $fail('sequence', 'Doppelte oder zu viele Kontrollpunkte.');
        }
        $config['rows'] = $rows;
        $config['checkpoints'] = $points;
        return $config;
    }

    private static function checkFlat(array $config, string $path, bool $local = false): void
    {
        $profile = $config['profile'];
        if (array_key_exists('camera_profile', $config) && !in_array($config['camera_profile'], ['compact', 'wide'], true)) {
            throw new DraftError('invalid_value', "$path/camera_profile", hint: 'Kompakte oder weite Kamera.');
        }
        if (trim($config['title']) === '') {
            throw new DraftError('invalid_value', "$path/title");
        }
        if (($profile !== 'troop' && (isset($config['initial_troop']) || isset($config['max_troop']) || isset($config['team_power'])))
            || ($config['initial_troop'] ?? 5) > ($config['max_troop'] ?? 200)) {
            throw new DraftError('invalid_value', "$path/initial_troop", hint: 'Truppwerte nur beim Tor-Läufer und innerhalb der Obergrenze.');
        }
        if ($profile !== 'troop' && (isset($config['troop_projectile']) || isset($config['required_enemies']) || isset($config['player_animation']['fire']))) {
            throw new DraftError('invalid_value', "$path/profile", hint: 'Impulsbild, Feueranimation und Gegnerziel nur beim Tor-Läufer.');
        }
        $modules = $config['troop_modules'] ?? null;
        $moduleIds = [];
        if ($modules !== null) {
            if ($profile !== 'troop') {
                throw new DraftError('invalid_value', "$path/troop_modules");
            }
            foreach ($modules['loadouts'] as $entry) {
                if (isset($moduleIds[$entry['id']])) {
                    throw new DraftError('duplicate', "$path/troop_modules/loadouts");
                }
                $moduleIds[$entry['id']] = true;
            }
            if (!isset($moduleIds[$modules['initial']])) {
                throw new DraftError('invalid_value', "$path/troop_modules/initial");
            }
        }
        $enemyCount = 0;
        $lastCurve = null;
        foreach ($config['curves'] ?? [] as $i => $curve) {
            if ($curve['at'] > $config['length'] || ($lastCurve !== null && $curve['at'] - $lastCurve < max(6, $config['speed']))) {
                throw new DraftError('invalid_position', "$path/curves/$i/at", hint: 'Kurvenpunkte aufsteigend innerhalb der Strecke und mit mindestens 6 m bzw. speed m Abstand setzen.');
            }
            $lastCurve = $curve['at'];
        }
        $previous = $local ? -$config['speed'] : 0;
        $maximum = 0;
        $slots = $profile === 'flight' ? 9 : 3;
        foreach ($config['rows'] as $i => $row) {
            $base = "$path/rows/$i";
            if ($row['at'] < $previous + 2 * $config['speed'] || $row['at'] > $config['length'] - ($local ? $config['speed'] : 2)) {
                throw new DraftError('invalid_position', "$base/at", hint: 'Mindestens zwei Sekunden Fahrweg zwischen Reihen, vor dem Ziel enden.');
            }
            $previous = $row['at'];
            $seen = [];
            $safe = $pickup = $gates = 0;
            foreach ($row['pieces'] as $j => $piece) {
                $pointer = "$base/pieces/$j";
                $kind = $piece['kind'];
                if (isset($piece['label']) && trim($piece['label']) === '') {
                    throw new DraftError('invalid_value', "$pointer/label");
                }
                if (!in_array($kind, self::PIECES[$profile], true) || ($profile === 'flight') !== isset($piece['altitude'])) {
                    throw new DraftError('invalid_value', "$pointer/kind", hint: 'Objekttyp und Höhenstufe müssen zum Profil passen.');
                }
                $slot = $piece['lane'] + 3 * ($piece['altitude'] ?? 0);
                if (isset($seen[$slot])) {
                    throw new DraftError('duplicate', "$pointer/lane", hint: 'Nur ein Objekt pro Spur und Höhe.');
                }
                $seen[$slot] = true;
                $amount = $piece['amount'] ?? null;
                if ($kind === 'enemy') {
                    ++$enemyCount;
                }
                if ($kind === 'module') {
                    ++$gates;
                    if (!isset($moduleIds[$piece['module_id'] ?? '']) || $amount !== null) {
                        throw new DraftError('invalid_value', "$pointer/module_id");
                    }
                } elseif (isset($piece['module_id'])) {
                    throw new DraftError('invalid_value', "$pointer/module_id");
                }
                if ($kind === 'gate') {
                    ++$gates;
                    $operation = $piece['operation'] ?? null;
                    $scale = in_array($operation, ['multiply', 'divide'], true);
                    if ($operation === null || $amount === null || $amount < ($scale ? 1 : 0) || $amount > ($scale ? 10 : 200)) {
                        throw new DraftError('invalid_value', "$pointer/amount", hint: 'Toroperation und begrenzte nichtnegative Zahl, ×/÷ mindestens 1.');
                    }
                } elseif (in_array($kind, ['pickup', 'ring', 'enemy', 'ally'], true)) {
                    if ($amount === null || $amount < 1 || $amount > (in_array($kind, ['enemy', 'ally'], true) ? 200 : 100)) {
                        throw new DraftError('invalid_value', "$pointer/amount");
                    }
                } elseif ($amount !== null) {
                    throw new DraftError('invalid_value', "$pointer/amount");
                }
                if (($kind !== 'gate' && isset($piece['operation'])) || (isset($piece['resource_id']) && !in_array($kind, ['pickup', 'ring'], true))) {
                    throw new DraftError('invalid_value', $pointer);
                }
                if (in_array($kind, ['pickup', 'ring'], true)) {
                    $pickup = max($pickup, $amount);
                }
                if ($kind !== 'block' && !($kind === 'enemy' && $profile === 'troop')) {
                    ++$safe;
                }
            }
            if ($gates > 0 && $gates !== 3) {
                throw new DraftError('invalid_count', "$base/pieces", hint: 'Eine Torreihe enthält drei wählbare Tore.');
            }
            if (count($seen) === $slots && $safe === 0) {
                throw new DraftError('unreachable_goal', "$base/pieces", hint: 'Mindestens ein sicher passierbarer Weg muss frei bleiben.');
            }
            $maximum += $pickup;
        }
        if (($config['required_collect'] ?? 0) > $maximum) {
            throw new DraftError('unreachable_goal', "$path/required_collect", hint: "Höchstens $maximum Fundstücke in einem Lauf erreichbar.");
        }
        if (($config['required_enemies'] ?? 0) > $enemyCount) {
            throw new DraftError('unreachable_goal', "$path/required_enemies", hint: "Nur $enemyCount Gegner vorhanden.");
        }
        if (count($config['checkpoints'] ?? []) > 20) {
            throw new DraftError('invalid_count', "$path/checkpoints");
        }
        $previous = 0;
        foreach ($config['checkpoints'] ?? [] as $i => $at) {
            if ($at <= $previous || $at >= $config['length']) {
                throw new DraftError('invalid_position', "$path/checkpoints/$i", hint: 'Aufsteigend innerhalb der Strecke.');
            }
            $previous = $at;
        }
    }

    /** Player projection: bounded resources and an overall per-run collection cap. */
    public static function loot(array $config): array
    {
        $config = self::compile($config);
        $totals = [];
        $limit = 0;
        foreach ($config['rows'] as $row) {
            $maximum = [];
            foreach ($row['pieces'] as $piece) {
                if (isset($piece['resource_id'])) {
                    $id = $piece['resource_id'];
                    $maximum[$id] = max($maximum[$id] ?? 0, $piece['amount']);
                }
            }
            foreach ($maximum as $id => $count) {
                $totals[$id] = ($totals[$id] ?? 0) + $count;
            }
            $limit += $maximum ? max($maximum) : 0;
        }

        return ['loot' => (object) $totals, 'total' => $limit];
    }

    /** For economy proof use only unavoidable pickups, since different optional lanes can conflict. */
    public static function guaranteed(array $config): array
    {
        $config = self::compile($config);
        $totals = [];
        $slots = $config['profile'] === 'flight' ? 9 : 3;
        foreach ($config['rows'] as $row) {
            if (count($row['pieces']) !== $slots) {
                continue;
            }
            $id = $row['pieces'][0]['resource_id'] ?? null;
            if ($id === null || !array_all($row['pieces'], static fn (array $piece): bool => ($piece['resource_id'] ?? null) === $id)) {
                continue;
            }
            $totals[$id] = ($totals[$id] ?? 0) + min(array_column($row['pieces'], 'amount'));
        }

        return $totals;
    }

    /** At most one pickup per row; rows have sufficient spacing to reach each chosen lane. */
    public static function yield(array $config, string $resource): int
    {
        $config = self::compile($config);
        $total = 0;
        foreach ($config['rows'] as $row) {
            $maximum = 0;
            foreach ($row['pieces'] as $piece) {
                if (($piece['resource_id'] ?? null) === $resource) {
                    $maximum = max($maximum, $piece['amount']);
                }
            }
            $total += $maximum;
        }

        return $total;
    }
}
