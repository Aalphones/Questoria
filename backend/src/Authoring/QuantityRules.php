<?php

declare(strict_types=1);

namespace App\Authoring;

/** Authoring-side witness evaluator with the same safe integer limits as the browser core. */
final class QuantityRules
{
    private const SAFE = 9007199254740991;

    public static function evaluateIntegerRelation(array $terms, string $operator, int $target): bool
    {
        if (abs($target) > self::SAFE) {
            return false;
        }
        $total = 0;
        foreach ($terms as $term) {
            $value = $term['value'] ?? null;
            $coefficient = $term['coefficient'] ?? null;
            if (!is_int($value) || !is_int($coefficient) || abs($value) > self::SAFE || abs($coefficient) > self::SAFE
                || ($coefficient !== 0 && abs($value) > intdiv(self::SAFE, abs($coefficient)))) {
                return false;
            }
            $product = $value * $coefficient;
            $total += $product;
            if (abs($total) > self::SAFE) {
                return false;
            }
        }

        return match ($operator) {
            'equal' => $total === $target,
            'less' => $total < $target,
            'greater' => $total > $target,
            'at_most' => $total <= $target,
            'at_least' => $total >= $target,
            default => false,
        };
    }
}
