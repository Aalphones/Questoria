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
        $policy = $config['campaign_policy'] ?? null;
        if ($policy !== null) {
            self::mixed($policy, $path, $objects, $maps, $root, $battles);

            return;
        }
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

    /** Gemischtes Profil: Erzählpflichtmissionen ohne Kampf vor der Kaderfreischaltung, danach Pflichtbegegnungen. */
    private static function mixed(array $policy, string $path, array $objects, array $maps, array $root, array $battles): void
    {
        $policyPath = "$path/campaign_policy";
        if (($policy['mode'] ?? null) !== 'mixed') {
            throw new DraftError('invalid_value', "$policyPath/mode", hint: 'Als Modus mixed angeben.');
        }
        $after = $policy['roster_after_node'] ?? null;
        if (!is_array($after) || !is_string($after['map_id'] ?? null) || !is_string($after['node_id'] ?? null)) {
            throw new DraftError('missing_value', "$policyPath/roster_after_node", hint: 'Karte und Knoten der Kaderfreischaltung angeben.');
        }
        $campaign = self::campaign($root, $maps);
        $unlockIndex = null;
        foreach ($campaign as $index => $entry) {
            if ($entry['map_id'] === $after['map_id'] && $entry['node_id'] === $after['node_id']) {
                $unlockIndex = $index;
                break;
            }
        }
        if ($unlockIndex === null) {
            throw new DraftError('missing_reference', "$policyPath/roster_after_node", hint: 'Einen Kartenknoten der Kampagne angeben.');
        }
        $unlock = $campaign[$unlockIndex];
        $unlockMission = $unlock['mission'];
        if ($unlockMission === null || $unlock['reward'] || !isset($objects['mission'][$unlockMission])
            || ($objects['mission'][$unlockMission]['optional'] ?? false)) {
            throw new DraftError('invalid_value', "$policyPath/roster_after_node", hint: 'Der Knoten muss auf eine bekannte Pflichtmission (kein Truhenknoten) zeigen.');
        }
        $laterBattle = false;
        foreach ($campaign as $index => $entry) {
            $id = $entry['mission'];
            if ($id === null || $entry['reward'] || !isset($objects['mission'][$id])) {
                continue;
            }
            $mission = $objects['mission'][$id];
            $hasBattle = isset($battles[$id]);
            // Vor der Freischaltung ist keine erreichbare Begegnung erlaubt, auch keine freiwillige.
            if ($index < $unlockIndex && $hasBattle) {
                throw new DraftError('invalid_value', "/mission/$id/events", hint: 'Vor der Kaderfreischaltung ist keine squad_battle-Begegnung erlaubt; die Mission als Erzählung (story) ohne Kampf anlegen.');
            }
            if ($mission['optional'] ?? false) {
                continue;
            }
            $encounter = $mission['encounter'] ?? null;
            if ($encounter !== 'story' && $encounter !== 'battle') {
                throw new DraftError('missing_value', "/mission/$id/encounter", hint: 'Im gemischten Profil pro Hauptmission story oder battle angeben.');
            }
            if ($encounter === 'story' && $hasBattle) {
                throw new DraftError('invalid_value', "/mission/$id/events", hint: 'Eine Pflichtmission mit encounter story enthält keine squad_battle-Begegnung.');
            }
            if ($encounter === 'battle' && !$hasBattle) {
                throw new DraftError('invalid_value', "/mission/$id/events", hint: 'Eine Pflichtmission mit encounter battle benötigt mindestens eine squad_battle-Begegnung.');
            }
            if ($index === $unlockIndex && $encounter !== 'story') {
                throw new DraftError('invalid_value', "/mission/$id/encounter", hint: 'Die Kaderfreischaltung erfolgt ohne Kampf als story-Mission.');
            }
            if ($index > $unlockIndex && $encounter === 'battle') {
                $laterBattle = true;
            }
        }
        if (!$laterBattle) {
            throw new DraftError('invalid_value', "$policyPath/roster_after_node", hint: 'Nach der Kaderfreischaltung muss mindestens eine spätere Pflichtbegegnung (battle) folgen.');
        }
    }

    /** @return list<array{map_id: string, node_id: string, mission: ?string, reward: bool}> */
    private static function campaign(array $root, array $maps): array
    {
        $campaign = [];
        foreach ($root['arc_overview']['stages'] ?? [] as $stage) {
            $mapId = $stage['map_id'] ?? null;
            $map = $mapId !== null ? ($maps[$mapId] ?? null) : null;
            if ($map === null) {
                continue;
            }
            foreach ($map['nodes'] as $node) {
                $campaign[] = [
                    'map_id' => $mapId,
                    'node_id' => $node['id'],
                    'mission' => $node['episode_ref'] ?? null,
                    'reward' => ($node['kind'] ?? '') === 'reward',
                ];
            }
        }

        return $campaign;
    }

    private static function known(array $objects, string $kind, string $id, string $path): void
    {
        if (!isset($objects[$kind][$id]) || isset($objects[$kind][$id]['deprecated'])) {
            throw new DraftError('missing_reference', $path, hint: "Vorhandene $kind-ID dieser Welt angeben.");
        }
    }
}
