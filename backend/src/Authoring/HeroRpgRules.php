<?php

declare(strict_types=1);

namespace App\Authoring;

final class HeroRpgRules
{
    /** Weltgebundener Katalog und alle Kampagnen-Begegnungen haben dieselben Besitzregeln. */
    public static function check(array $objects, string $world): void
    {
        $root = $objects['world'][$world] ?? [];
        if (($root['world_type'] ?? 'adventure') !== 'hero_rpg') {
            return;
        }
        $path = "/world/$world/hero_rpg";
        $config = $root['hero_rpg'] ?? throw new DraftError('missing_value', $path);
        SquadRules::config($config + ['waves' => []], $path);

        foreach ($config['heroes'] as $i => $hero) {
            $heroPath = "$path/heroes/$i";
            foreach (['fragment_item_id' => 'item', 'train_resource_id' => 'resource',
                'rank_item_id' => 'item', 'rank_resource_id' => 'resource'] as $field => $kind) {
                if (isset($hero[$field])) {
                    self::known($objects, $kind, $hero[$field], "$heroPath/$field");
                }
            }
            foreach ($hero['equipment'] ?? [] as $j => $gear) {
                self::known($objects, 'item', $gear['item_id'], "$heroPath/equipment/$j/item_id");
            }
        }

        $battles = [];
        foreach ($objects['mission'] ?? [] as $id => $mission) {
            foreach ($mission['events'] as $i => $event) {
                if ($event['type'] !== 'squad_battle') {
                    continue;
                }
                $battle = $event['config'];
                if ($battle['roster_id'] !== $config['roster_id'] ||
                    $battle['heroes'] !== $config['heroes'] || $battle['team_size'] !== $config['team_size']) {
                    throw new DraftError(
                        'invalid_value',
                        "/mission/$id/events/$i/config",
                        hint: 'Die Begegnung muss roster_id, team_size und Heldenkatalog der RPG-Welt verwenden.'
                    );
                }
                $battles[$id] = true;
            }
        }
        $maps = array_replace(array_column($root['maps'] ?? [], null, 'id'), $objects['area'] ?? []);
        foreach ($maps as $map) {
            foreach ($map['nodes'] as $node) {
                $id = $node['episode_ref'] ?? null;
                if ($id !== null && ($node['kind'] ?? '') !== 'reward' &&
                    isset($objects['mission'][$id]) && !($objects['mission'][$id]['optional'] ?? false) && !isset($battles[$id])) {
                    throw new DraftError(
                        'invalid_value',
                        "/mission/$id/events",
                        hint: 'Jedes Hauptlevel der Helden-RPG-Kampagne benötigt eine squad_battle-Begegnung.'
                    );
                }
            }
        }
    }

    private static function known(array $objects, string $kind, string $id, string $path): void
    {
        if (!isset($objects[$kind][$id]) || isset($objects[$kind][$id]['deprecated'])) {
            throw new DraftError('missing_reference', $path, hint: "Vorhandene $kind-ID dieser Welt angeben.");
        }
    }
}
