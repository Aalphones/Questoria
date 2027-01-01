<?php

declare(strict_types=1);

namespace App\Authoring;

/** Die Autorenprüfung verlangt einen erreichbaren Beispielweg; die Aufgabe akzeptiert jede
 * regelkonforme Lösung. Die Spielerberechnung bleibt vollständig im Browser. */
final class MathWorkbenchRules
{
    public const TYPES = ['quantity_board', 'cell_grid', 'measuring_tool'];

    public static function check(string $type, array $config, string $path): void
    {
        if (self::dynamic($config)) {
            return; // MissionFlow überprüft gebundene Werte nach dem Einsetzen.
        }
        match ($type) {
            'quantity_board' => self::quantity($config, $path),
            'cell_grid' => self::grid($config, $path),
            'measuring_tool' => self::instrument($config, $path),
        };
    }

    private static function dynamic(array $values): bool
    {
        foreach ($values as $key => $value) {
            if ($key === '$bind' || (is_array($value) && self::dynamic($value))) {
                return true;
            }
        }
        return false;
    }

    private static function quantity(array $c, string $path): void
    {
        $size = count($c['groups']);
        $capacity = array_column($c['groups'], 'capacity');
        $weights = array_map(static fn (array $group): int => $group['weight'] ?? 1, $c['groups']);
        $initial = array_column($c['groups'], 'initial');
        $valid = static function (array $values) use ($size, $capacity, $weights, $c): bool {
            if (count($values) !== $size) {
                return false;
            }
            $total = 0;
            foreach ($values as $index => $value) {
                if ($value < 0 || $value > $capacity[$index]) {
                    return false;
                }
                $total += $value * $weights[$index];
            }
            return $total <= ($c['inventory'] ?? PHP_INT_MAX) && $total <= ($c['number_space'] ?? PHP_INT_MAX);
        };
        if (!$valid($initial)) {
            self::invalid("$path/groups", 'Anfangsmenge passt nicht in die Gruppen oder übersteigt den Vorrat.');
        }
        foreach ($c['rules'] ?? [] as $i => $rule) {
            if (count($rule['coefficients']) !== $size) {
                self::invalid("$path/rules/$i/coefficients", 'Je Gruppe einen Koeffizienten angeben.');
            }
        }
        if (isset($c['number_space']) && ($c['inventory'] ?? 0) > $c['number_space']) {
            self::invalid("$path/inventory", 'Der Vorrat muss in den gewählten Zahlenraum passen.');
        }
        $partition = $c['partition'] ?? null;
        if ($partition !== null && (count($capacity) !== 2 || !isset($c['number_space']) || ($c['free_play'] ?? false)
            || $partition['target'] > $c['number_space'])) {
            self::invalid("$path/partition", 'Zwei Gruppen, einen Zahlenraum und ein passendes Zerlegungsziel angeben.');
        }
        if (isset($c['quantity_flash']) && (!isset($c['groups'][$c['quantity_flash']['group']]['image']) || $c['quantity_flash']['count'] > ($c['number_space'] ?? 20))) {
            self::invalid("$path/quantity_flash/group", 'Mengenblitz braucht eine echte gegenständliche Darstellung.');
        }
        $areas = array_filter([$c['stock_art'] ?? null, ...array_column($c['groups'], 'area_art')]);
        if ($areas !== []) {
            $image = $c['groups'][0]['image'] ?? null;
            if ($size > 3 || $image === null || !isset($c['inventory']) || $c['inventory'] > 40 || ($c['weight_scale'] ?? 1) !== 1) {
                self::invalid("$path/groups", 'Bildgehege brauchen einen begrenzten gleichartigen Bestand.');
            }
            foreach ($c['groups'] as $group) {
                if (($group['image'] ?? null) !== $image || ($group['weight'] ?? 1) !== 1 || $group['capacity'] > 40) {
                    self::invalid("$path/groups", 'Bildgehege brauchen einen begrenzten gleichartigen Bestand.');
                }
            }
            foreach ($areas as $area) {
                $r = $area['inside'];
                if ($r['x'] + $r['w'] > 1 || $r['y'] + $r['h'] > 1 || !preg_match('/\\.(png|webp)$/i', $area['sprite']) || str_contains($area['sprite'], '..')) {
                    self::invalid("$path/groups", 'Bildgehege benötigen eine gültige transparente registrierte Spielfläche.');
                }
            }
        }
        if (isset($c['quantity_flash'])) {
            $flash = $c['quantity_flash'];
            foreach (['remember', 'recall'] as $phase) {
                if (isset($flash[$phase.'_audio_path']) && !isset($flash[$phase.'_question'])) {
                    self::invalid("$path/quantity_flash", 'Phasenaufnahme benötigt passenden gesprochenen Text.');
                }
            }
            if (($flash['remember_question'] ?? 'Schau genau hin. Merke dir die Menge.') === ($flash['recall_question'] ?? 'Stelle die gemerkte Menge nach.')) {
                self::invalid("$path/quantity_flash", 'Merk- und Nachstellphase brauchen unterschiedliche Anweisungen.');
            }
        }
        if ($c['free_play'] ?? false) {
            return;
        }
        $matches = static function (array $solution) use ($valid, $weights, $partition, $c): bool {
            if (!$valid($solution)) {
                return false;
            }
            if ($partition !== null && array_sum(array_map(static fn (int $value, int $weight): int => $value * $weight, $solution, $weights)) !== $partition['target']) {
                return false;
            }
            foreach ($c['rules'] ?? [] as $rule) {
                $terms = array_map(static fn (int $coefficient, int $count): array => ['value' => $count, 'coefficient' => $coefficient], $rule['coefficients'], $solution);
                $ok = QuantityRules::evaluateIntegerRelation($terms, $rule['operator'], $rule['value']);
                if (!$ok) {
                    return false;
                }
            }

            return true;
        };
        $solution = $c['solution'] ?? [];
        if (!$matches($solution)) {
            self::invalid("$path/solution", 'Erreichbare Lösung innerhalb des Vorrats, der Kapazität und aller Regeln angeben.');
        }
        if ($partition !== null) {
            $signatures = [];
            for ($a = 0; $a <= min($capacity[0], $partition['target']); ++$a) {
                for ($b = 0; $b <= min($capacity[1], $partition['target']); ++$b) {
                    if (!$matches([$a, $b])) {
                        continue;
                    }
                    $parts = [$a * $weights[0], $b * $weights[1]];
                    if ($partition['symmetry'] === 'unordered') {
                        sort($parts, SORT_NUMERIC);
                    }
                    $signatures[implode(':', $parts)] = true;
                }
            }
            if (count($signatures) < $partition['distinct']) {
                self::invalid("$path/partition/distinct", 'Nicht genügend verschiedene gültige Zerlegungen erreichbar.');
            }
        }
    }

    private static function grid(array $c, string $path): void
    {
        $length = ($c['topology'] ?? 'rectangle') === 'wall' ? intdiv($c['rows'] * ($c['rows'] + 1), 2) : $c['rows'] * $c['columns'];
        $options = count($c['palette']);
        if (count($c['cells']) !== $length) {
            self::invalid("$path/cells", "Das Raster hat $length Zellen.");
        }
        $initial = array_map(static fn (array $cell): int => $cell['initial'] ?? -1, $c['cells']);
        foreach ($initial as $i => $value) {
            if ($value >= $options) {
                self::invalid("$path/cells/$i/initial", 'Der Index fehlt in der Palette.');
            }
        }
        foreach ($c['rules'] ?? [] as $i => $rule) {
            if (count(array_unique($rule['cells'])) !== count($rule['cells']) || max($rule['cells']) >= $length) {
                self::invalid("$path/rules/$i/cells", 'Eindeutige Indizes innerhalb des Rasters angeben.');
            }
            if ($rule['operator'] === 'sum' && !isset($rule['value']) && !isset($rule['target_cell'])) {
                self::invalid("$path/rules/$i/value", 'Die Summe oder Zielzelle angeben.');
            }
            if (isset($rule['target_cell']) && ($rule['target_cell'] >= $length || in_array($rule['target_cell'], $rule['cells'], true))) {
                self::invalid("$path/rules/$i/target_cell", 'Separate Zielzelle innerhalb des Rasters angeben.');
            }
            if ($rule['operator'] === 'runs' && (!isset($rule['option'], $rule['runs']) || $rule['option'] < 0 || $rule['option'] >= $options
                || array_sum($rule['runs']) + max(0, count($rule['runs']) - 1) > count($rule['cells']))) {
                self::invalid("$path/rules/$i/runs", 'Anzahl und Längen der Blöcke müssen in die Zellen passen.');
            }
            if ($rule['operator'] === 'count' && (!isset($rule['option'], $rule['value'])
                || $rule['option'] >= $options || $rule['value'] < 0 || $rule['value'] > count($rule['cells']))) {
                self::invalid("$path/rules/$i", 'Palettenindex und passende Anzahl angeben.');
            }
        }
        if ($c['free_play'] ?? false) {
            return;
        }
        $solution = $c['solution'] ?? [];
        if (count($solution) !== $length) {
            self::invalid("$path/solution", 'Genau einen Palettenindex (-1 = leer) je Zelle angeben.');
        }
        foreach ($solution as $i => $value) {
            if ($value >= $options || (($c['cells'][$i]['locked'] ?? false) && $value !== $initial[$i])) {
                self::invalid("$path/solution/$i", 'Palette und festgelegte Zellen beachten.');
            }
        }
        foreach ($c['rules'] ?? [] as $i => $rule) {
            $values = array_map(static fn (int $cell): int => $solution[$cell], $rule['cells']);
            if ($rule['operator'] === 'count') {
                $matches = count(array_filter($values, static fn (int $value): bool => $value === $rule['option'])) === $rule['value'];
            } elseif ($rule['operator'] === 'runs') {
                $runs = [];
                $current = 0;
                foreach ($values as $value) {
                    if ($value === $rule['option']) {
                        ++$current;
                    } elseif ($current) {
                        $runs[] = $current;
                        $current = 0;
                    }
                }
                if ($current) {
                    $runs[] = $current;
                }
                $matches = $runs === $rule['runs'];
            } elseif (in_array(-1, $values, true)) {
                $matches = false;
            } else {
                $numbers = array_map(static fn (int $option): int => $c['palette'][$option]['value'], $values);
                $matches = match ($rule['operator']) {
                    'sum' => null !== ($target = isset($rule['target_cell']) ? ($c['palette'][$solution[$rule['target_cell']]]['value'] ?? null) : $rule['value']) && QuantityRules::evaluateIntegerRelation(array_map(static fn (int $value): array => ['value' => $value, 'coefficient' => 1], $numbers), 'equal', $target),
                    'same' => count(array_unique($values)) === 1,
                    'distinct' => count(array_unique($numbers)) === count($numbers),
                };
            }
            if (!$matches) {
                self::invalid("$path/solution", "Das Beispielraster erfüllt Regel $i nicht.");
            }
        }
    }

    private static function instrument(array $c, string $path): void
    {
        $delta = $c['max'] - $c['min'];
        $step = $c['increment'];
        if ($delta <= 0 || $delta % $step !== 0 || $c['initial'] < $c['min'] || $c['initial'] > $c['max']
            || ($c['initial'] - $c['min']) % $step !== 0) {
            self::invalid("$path/increment", 'Skala und Startwert müssen auf einem gemeinsamen Raster liegen.');
        }
        if ($c['instrument'] === 'clock' && ($c['min'] < 0 || $c['max'] > 1439 || ($c['scale'] ?? 1) !== 1)) {
            self::invalid("$path/min", 'Uhrzeit in Minuten seit Mitternacht (0–1439), ohne Umrechnungsfaktor.');
        }
        if ($c['instrument'] === 'calendar') {
            $date = isset($c['calendar_start']) ? \DateTimeImmutable::createFromFormat('!Y-m-d', $c['calendar_start']) : false;
            if ($date === false || $date->format('Y-m-d') !== $c['calendar_start'] || $c['min'] < 0 || $c['max'] > 366 || ($c['scale'] ?? 1) !== 1) {
                self::invalid("$path/calendar_start", 'Gültiges Startdatum YYYY-MM-DD und 0–366 Tage Abstand verwenden.');
            }
        }
        if (!empty($c['denominations']) && !in_array($c['instrument'], ['balance', 'cash'], true)) {
            self::invalid("$path/denominations", 'Stückwerte nur für Waage und Kasse verwenden.');
        }
        foreach ($c['denominations'] ?? [] as $i => $piece) {
            if ($piece['value'] % $step !== 0 || $piece['value'] > $delta) {
                self::invalid("$path/denominations/$i/value", 'Stückwert muss ein Vielfaches der Schrittweite und innerhalb der Skala sein.');
            }
        }
        $tolerance = $c['tolerance'] ?? 0;
        if ($tolerance > $delta) {
            self::invalid("$path/tolerance", 'Toleranz darf die Skala nicht übersteigen.');
        }
        if ($c['free_play'] ?? false) {
            return;
        }
        $target = $c['target_value'] ?? null;
        if ($target === null || $target < $c['min'] || $target > $c['max']) {
            self::invalid("$path/target_value", 'Zielwert innerhalb der Skala angeben.');
        }
        if (!empty($c['denominations'])) {
            $counts = $c['piece_solution'] ?? [];
            if (count($counts) !== count($c['denominations'])) {
                self::invalid("$path/piece_solution", 'Je Stückwert eine erreichbare Anzahl angeben.');
            }
            $amount = $c['initial'];
            foreach ($c['denominations'] as $index => $piece) {
                $amount += $piece['value'] * $counts[$index];
            }
            if ($amount > $c['max'] || abs($amount - $target) > $tolerance) {
                self::invalid("$path/piece_solution", 'Beispielstücke müssen den Zielwert innerhalb der Toleranz erreichen.');
            }
            return;
        }
        $nearest = $c['min'] + round(($target - $c['min']) / $step) * $step;
        if (abs($nearest - $target) > $tolerance) {
            self::invalid("$path/target_value", 'Kein erreichbarer Messwert innerhalb der Toleranz.');
        }
    }

    private static function invalid(string $path, string $hint): never
    {
        throw new DraftError('invalid_math_workbench', $path, hint: $hint);
    }
}
