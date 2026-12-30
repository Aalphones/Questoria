<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Database\Connection;
use PDO;

final class TaskChecks
{
    /** Bei Standardpools sperren nur nachweislich falsche Lösungen die Veröffentlichung. */
    public static function check(array $pool, string $path, bool $personal, array $bindings = []): array
    {
        $ids = array_unique(array_column($pool['entries'], 'learning_objective'));
        $catalog = [];
        if ($ids) {
            $slots = implode(',', array_fill(0, count($ids), '?'));
            $query = Connection::pdo()->prepare("SELECT objective_id, is_arithmetic FROM learning_objectives WHERE objective_id IN ($slots)");
            $query->execute(array_values($ids));
            $catalog = $query->fetchAll(PDO::FETCH_KEY_PAIR);
        }

        $warnings = $seen = [];
        foreach ($pool['entries'] as $i => $entry) {
            $base = "$path/entries/$i";
            $objective = $entry['learning_objective'] ?? null;
            $value = json_encode(self::ordered($entry['value']), JSON_THROW_ON_ERROR);
            $issues = [];
            if (isset($seen[$value])) {
                $issues[] = new DraftError('duplicate_entry', "$base/value", hint: "Gleicher Wert wie in Eintrag {$seen[$value]}. Nur einmal aufnehmen.");
            }
            $seen[$value] = $entry['id'];
            if ($objective !== null && !isset($catalog[$objective])) {
                $issues[] = new DraftError('unknown_objective', "$base/learning_objective", hint: 'Eine ID aus list_learning_objectives verwenden.');
            }
            if (!isset($entry['check'])) {
                if ($objective !== null && ($catalog[$objective] ?? false)) {
                    $issues[] = new DraftError('missing_check', "$base/check", hint: 'Rechenausdruck und Lösungsfeld angeben.');
                }
                $warnings[] = ['code' => 'unverified', 'path' => $base, 'hint' => 'Aufgabe und Lösung noch einmal lesen.'];
            } else {
                try {
                    self::solution($entry, "$base/check", $bindings[$entry['id']] ?? []);
                } catch (DraftError $error) {
                    $issues[] = $error;
                }
                preg_match_all('/[0-9]+/', $entry['check']['expression'], $numbers);
                $found = self::visibleNumbers([$entry['label'] ?? '', $entry['value']]);
                if (array_diff($numbers[0], $found)) {
                    $warnings[] = ['code' => 'numbers_missing', 'path' => $base, 'hint' => 'Zahlen im Aufgabentext mit dem Ausdruck abgleichen.'];
                }
            }
            foreach ($issues as $error) {
                if ($personal || $error->getMessage() === 'wrong_solution') {
                    throw $error;
                }
                $warnings[] = self::problem($error);
            }
        }
        return $warnings;
    }

    private static function visibleNumbers(mixed $value): array
    {
        if (is_string($value)) {
            preg_match_all('/[0-9]+/', $value, $matches);
            return $matches[0];
        }
        $numbers = [];
        if (is_array($value) && !isset($value['$asset']) && !isset($value['$content'])) {
            foreach ($value as $item) {
                array_push($numbers, ...self::visibleNumbers($item));
            }
        }
        return $numbers;
    }

    public static function problem(DraftError $error): array
    {
        return ['code' => $error->getMessage(), 'path' => $error->path, 'hint' => $error->hint ?? 'Pool, Bindungen und Aufgabentyp mit get_task_sets abgleichen.'];
    }

    private static function ordered(mixed $value): mixed
    {
        if (!is_array($value)) {
            return $value;
        }
        if (!array_is_list($value)) {
            ksort($value);
        }
        return array_map(self::ordered(...), $value);
    }

    private static function solution(array $entry, string $path, array $bindings): void
    {
        $check = $entry['check'];
        $expected = Arithmetic::calculate($check['expression'], "$path/expression");
        $field = isset($check['answer_field']) ? 'answer_field' : 'options_field';
        foreach ($bindings as $binding) {
            if (isset($binding['multiple'])) {
                $key = isset($check['index_field']) ? 'index_field' : 'answer_field';
                throw new DraftError('invalid_check', "$path/$key", hint: 'Mehrfachauswahl hat mehrere richtige Optionen. Keinen einzelnen Rechenwert als Lösung der Auswahl angeben.');
            }
            if (isset($binding['fixed_index'])) {
                $index = $binding['fixed_index'];
                if (($check['answer_field'] ?? null) === $binding['options_field'] . ".$index.label") {
                    continue;
                }
                if (!isset($check['index_field']) || DataValues::select($entry, $check['index_field'], "$path/index_field") !== $index) {
                    throw new DraftError('invalid_check', "$path/$field", hint: "Die Mission wertet Option $index aus.");
                }
                unset($binding['fixed_index']);
            }
            foreach ($binding as $key => $target) {
                if (($check[$key] ?? null) !== $target) {
                    $invalid = isset($check[$key]) ? $key : $field;
                    throw new DraftError('invalid_check', "$path/$invalid", hint: "Die Mission verwendet $target als Lösungsfeld.");
                }
            }
        }
        $answer = DataValues::select($entry, $check[$field], "$path/$field");
        if ($field === 'options_field') {
            $index = DataValues::select($entry, $check['index_field'], "$path/index_field");
            if (!is_array($answer) || !array_is_list($answer)) {
                throw new DraftError('invalid_check', "$path/options_field", hint: 'Die Liste der Antwortmöglichkeiten angeben.');
            }
            if (!is_int($index) || !isset($answer[$index])) {
                throw new DraftError('invalid_check', "$path/index_field", hint: 'Einen einzelnen gültigen Optionsindex ab null angeben.');
            }
            $option = $answer[$index];
            $answer = is_array($option) ? ($option['label'] ?? null) : $option;
            if (!is_string($answer)) {
                throw new DraftError('invalid_check', "$path/options_field", hint: 'Die richtige Option braucht eine Beschriftung mit genau einer Zahl.');
            }
        }
        $answers = is_array($answer) && array_is_list($answer) ? $answer : [$answer];
        if (!$answers) {
            throw new DraftError('invalid_check', "$path/$field", hint: 'Mindestens eine Lösung angeben.');
        }
        foreach ($answers as $item) {
            if (is_string($item) && preg_match_all('/[+−-]?[0-9]+/u', $item, $matches) === 1) {
                $item = str_replace('−', '-', $matches[0][0]) + 0;
            }
            if (!is_int($item) && !is_float($item)) {
                throw new DraftError('invalid_check', "$path/$field", hint: 'Jede Lösung muss genau eine Zahl enthalten.');
            }
            if ($item != $expected) {
                throw new DraftError('wrong_solution', "$path/$field", hint: "Errechnet wurde $expected. Lösung oder Ausdruck korrigieren.");
            }
        }
    }
}
