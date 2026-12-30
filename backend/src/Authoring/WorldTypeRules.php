<?php

declare(strict_types=1);

namespace App\Authoring;

final class WorldTypeRules
{
    public const ADVENTURE = 'adventure';
    public const SINGLE_GAME = 'single_game';
    public const HERO_RPG = 'hero_rpg';

    public static function type(array $root): string
    {
        return $root['world_type'] ?? self::ADVENTURE;
    }

    /** Single-Game-Welten besitzen keine künstlichen Karten, Missionen oder Kapitel. */
    public static function single(array $objects, string $world): void
    {
        foreach (['area', 'mission', 'arc_overview', 'story_arc'] as $kind) {
            if (!empty($objects[$kind])) {
                throw new DraftError('wrong_world_type', "/$kind", hint: 'Single-Game-Welten starten direkt in eine Partie und haben keine Abenteuerkarten oder Pflichtmissionen.');
            }
        }
        SingleGameRules::check($objects, $world);
    }

    /** Wiederholbare Match-Pakete aus dem vorhandenen Belohnungskatalog. */
    public static function packages(array $objects, string $world, ?string $outcome = null): array
    {
        $root = $objects['world'][$world] ?? [];
        if (self::type($root) !== self::SINGLE_GAME) {
            return [];
        }
        $rewards = $root['single_game']['rewards'];
        $ids = $outcome === null ? array_unique(array_merge(...array_values($rewards))) : ($rewards[$outcome] ?? []);
        return array_map(static fn (string $id): array => $objects['reward'][$id]['package'], $ids);
    }

    /** Alias- und Referenzpfad für Ergebnisprämien unter dem Welttypvertrag. */
    public static function rewardList(string $path): bool
    {
        return (bool) preg_match('~/single_game/rewards/(?:win|loss|draw)$~D', $path);
    }
}
