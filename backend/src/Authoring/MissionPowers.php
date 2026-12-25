<?php

declare(strict_types=1);

namespace App\Authoring;

/** Kräfte aus geflickten Dingen (`item.power`), mit denen ein Spieler eine Mission betreten kann. */
final class MissionPowers
{
    /**
     * Was jeder hat, der die Mission spielt: Ihre Bedingung oder die ihres Gebiets verlangt ein Ding mit dieser Kraft.
     *
     * @return list<string>
     */
    public static function required(array $mission, array $objects): array
    {
        $gates = ['missions' => ['episode_id', $mission['episode_id']], 'areas' => ['area_id', $mission['active_map_id']]];
        $powers = [];
        foreach ($objects['progression'] ?? [] as $progression) {
            foreach ($gates as $list => [$field, $id]) {
                foreach ($progression[$list] as $entry) {
                    if ($entry[$field] === $id && $entry['requires'] !== true) {
                        array_push($powers, ...self::granted($entry['requires'], $objects));
                    }
                }
            }
        }

        return self::sorted($powers);
    }

    /**
     * Was ein Spieler dieser Welt irgendwann haben kann.
     *
     * @return list<string>
     */
    public static function possible(array $objects): array
    {
        $items = array_filter($objects['item'] ?? [], static fn (array $item): bool => !isset($item[StoryCanon::DEPRECATED]));

        return self::sorted(array_column($items, 'power'));
    }

    /** @return list<string> Bei `any` zählt nur, was jeder Zweig verlangt */
    private static function granted(array $condition, array $objects): array
    {
        $powers = array_column([$objects['item'][$condition['item_owned'] ?? ''] ?? []], 'power');
        foreach ($condition['all'] ?? [] as $child) {
            array_push($powers, ...self::granted($child, $objects));
        }
        if ($condition['any'] ?? []) {
            $branches = array_map(static fn (array $child): array => self::granted($child, $objects), $condition['any']);
            array_push($powers, ...array_intersect(...$branches));
        }

        return $powers;
    }

    /** @return list<string> */
    private static function sorted(array $powers): array
    {
        $powers = array_values(array_unique($powers));
        sort($powers);

        return $powers;
    }
}
