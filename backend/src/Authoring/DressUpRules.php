<?php

declare(strict_types=1);

namespace App\Authoring;

final class DressUpRules
{
    /** No outfit is rated for appearance. Goals are only explicit item/slot requests. */
    public static function check(array $config, string $path): void
    {
        $slots = VariantRules::unique($config['slots'], 'id', "$path/slots");
        $items = VariantRules::unique($config['items'], 'id', "$path/items");
        $indices = array_flip(array_keys($slots));
        $masks = [];
        foreach ($items as $itemId => $item) {
            $mask = 0;
            foreach ($item['slots'] as $slotId) {
                if (!isset($indices[$slotId])) {
                    throw new DraftError('missing_reference', "$path/items/$itemId/slots");
                }
                $bit = 1 << $indices[$slotId];
                if (($mask & $bit) !== 0) {
                    throw new DraftError('duplicate', "$path/items/$itemId/slots");
                }
                $mask |= $bit;
            }
            $masks[$itemId] = $mask;
        }
        $occupancy = static function (array $ids, string $location) use ($masks): int {
            $mask = 0;
            foreach ($ids as $id) {
                if (!isset($masks[$id])) {
                    throw new DraftError('missing_reference', $location);
                }
                if (($mask & $masks[$id]) !== 0) {
                    throw new DraftError('invalid_value', $location, hint: 'Die Kleidungsstücke belegen denselben Steckplatz.');
                }
                $mask |= $masks[$id];
            }
            return $mask;
        };
        $occupancy($config['initial_items'] ?? [], "$path/initial_items");
        if (!isset($config['goal'])) {
            return;
        }
        $goal = $config['goal'];
        $fixed = $occupancy($goal['required_items'] ?? [], "$path/goal/required_items");
        $target = 0;
        foreach ($goal['required_slots'] ?? [] as $slot) {
            if (!isset($indices[$slot])) {
                throw new DraftError('missing_reference', "$path/goal/required_slots");
            }
            $bit = 1 << $indices[$slot];
            if (($target & $bit) !== 0) {
                throw new DraftError('duplicate', "$path/goal/required_slots");
            }
            $target |= $bit;
        }
        if ($target === 0 && $fixed === 0) {
            throw new DraftError('missing_value', "$path/goal");
        }
        // At most 16 body slots and 2^16 memoized occupancy masks.
        $seen = [];
        $solve = static function (int $occupied) use (&$solve, &$seen, $masks, $target): bool {
            if (($occupied & $target) === $target) {
                return true;
            }
            if (isset($seen[$occupied])) {
                return false;
            }
            $seen[$occupied] = true;
            $missing = $target & ~$occupied;
            $next = $missing & -$missing;
            foreach ($masks as $mask) {
                if (($mask & $next) !== 0 && ($mask & $occupied) === 0 && $solve($occupied | $mask)) {
                    return true;
                }
            }
            return false;
        };
        if (!$solve($fixed)) {
            throw new DraftError('invalid_value', "$path/goal", hint: 'Das angegebene Outfit kann nicht gleichzeitig angezogen werden.');
        }
    }
}
