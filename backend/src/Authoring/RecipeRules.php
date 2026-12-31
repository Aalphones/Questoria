<?php

declare(strict_types=1);

namespace App\Authoring;

/** Bounded authoring witness for the shared declarative recipe contract (not gameplay state). */
final class RecipeRules
{
    /** Scene variables are stock kinds; output choice is explicit. */
    public static function checkScene(array $recipe, array $variables, int $alternative, string $path): void
    {
        if ($alternative > count($recipe['alternatives'] ?? [])
            || ($recipe['match'] === 'ordered' && count(array_unique(array_column($recipe['inputs'], 'kind'))) !== count($recipe['inputs']))) {
            throw new DraftError('invalid_value', $path, hint: 'Ausgabe wählen; geordnete Szenenbestände brauchen eindeutige Eingabearten.');
        }
        foreach (array_merge($recipe['inputs'], $recipe['requires'] ?? [], $recipe['outputs'], ...($recipe['alternatives'] ?? [])) as $amount) {
            $variable = $variables[$amount['kind']] ?? null;
            if ($variable === null || $amount['count'] > $variable['max']
                || (isset($amount['value']) && $amount['value'] !== ($variable['value'] ?? null))
                || (($recipe['conserve_value'] ?? false) && !isset($variable['value']))) {
                throw new DraftError('invalid_value', $path, hint: 'Rezeptmengen und Stückwerte müssen zu vorhandenen Bestandsvariablen passen.');
            }
        }
        foreach (array_merge($recipe['outputs'], ...($recipe['alternatives'] ?? [])) as $amount) {
            if (($amount['value'] ?? null) !== ($variables[$amount['kind']]['value'] ?? null)) {
                throw new DraftError('invalid_value', $path, hint: 'Ausgabe-Stückwert muss dem Zielbestand entsprechen.');
            }
        }
    }

    /** Mirrors only the bounded scene witness; the actual move is made by the browser. */
    public static function sceneValues(array $recipe, array $variables, array $values, int $alternative): ?array
    {
        $keys = array_column($variables, 'id');
        $indices = array_flip($keys);
        $outputs = $alternative === 0 ? $recipe['outputs'] : ($recipe['alternatives'][$alternative - 1] ?? null);
        if ($outputs === null) {
            return null;
        }
        foreach ($recipe['requires'] ?? [] as $req) {
            if (!isset($indices[$req['kind']]) || $values[$indices[$req['kind']]] < $req['count']) {
                return null;
            }
        }
        $next = $values;
        $weighted = [];
        foreach ($recipe['inputs'] as $input) {
            if (!isset($indices[$input['kind']])) {
                return null;
            }
            $i = $indices[$input['kind']];
            $next[$i] -= $input['count'];
            if ($next[$i] < 0) {
                return null;
            }
            $weighted[] = ['value' => $variables[$i]['value'] ?? 0, 'coefficient' => $input['count']];
        }
        foreach ($outputs as $output) {
            if (!isset($indices[$output['kind']])) {
                return null;
            }
            $i = $indices[$output['kind']];
            $next[$i] += $output['count'];
            if ($next[$i] > $variables[$i]['max']) {
                return null;
            }
            $weighted[] = ['value' => $output['value'] ?? 0, 'coefficient' => -$output['count']];
        }
        if (($recipe['conserve_value'] ?? false) && !QuantityRules::evaluateIntegerRelation($weighted, 'equal', 0)) {
            return null;
        }

        return $next;
    }
}
