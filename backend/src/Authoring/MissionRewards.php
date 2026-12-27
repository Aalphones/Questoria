<?php

declare(strict_types=1);

namespace App\Authoring;

/** Sternmodus, Sammelziel, Feier und Entdeckung einer Mission sowie Erfolge, die Funde, Bauten und Karten zählen. */
final class MissionRewards
{
    private const FINDS = 'finds';
    private const TROPHY_FIELDS = ['second_trophy_reward_ids', 'third_trophy_reward_ids'];
    private const MAX_ANIMATION_MS = 10_000;
    /** So nah liegen zwei Berührungsflächen auf einem schmalen Handy übereinander. */
    private const DISCOVERY_CLEARANCE = 8;

    /** Trägt diese Mission eine Sternwertung? Ohne Aufgaben und ohne Fundmodus gibt es nichts zu werten. */
    public static function isRated(array $mission, array $objects): bool
    {
        return ($mission['star_mode'] ?? null) === self::FINDS
            || array_any($mission['events'], static fn (array $event): bool => RoundRules::isScored($event, $objects));
    }

    /**
     * @param array<string, array> $maps Ortskarten nach ID
     * @param array<string, array> $cards
     * @return list<array{code: string, path: string, hint: string}> Warnungen
     */
    public static function check(array $objects, string $world, array $maps, array $cards, bool $full): array
    {
        foreach ($objects['animation'] ?? [] as $id => $animation) {
            $total = array_sum(array_column($animation['frames'], 'duration_ms'));
            if ($total > self::MAX_ANIMATION_MS) {
                throw new DraftError('animation_too_long', "/animation/$id/frames", hint: "Die Bilder laufen zusammen $total ms, erlaubt sind " . self::MAX_ANIMATION_MS . '. Bilder streichen oder kürzer zeigen.');
            }
        }
        $achievements = $objects['world'][$world]['achievements'] ?? [];
        foreach ($objects['mission'] ?? [] as $id => $mission) {
            if (($mission['star_mode'] ?? null) === self::FINDS) {
                ClimbRules::findStars($mission, $objects, "/mission/$id");
            }
            foreach (self::TROPHY_FIELDS as $field) {
                if (isset($mission[$field]) && !self::isRated($mission, $objects)) {
                    throw new DraftError('trophy_without_rating', "/mission/$id/$field", hint: 'Ohne Wertung gibt es keine Trophäen. Feld entfernen, eine bewertete Aufgabe ergänzen oder star_mode finds setzen.');
                }
            }
            if (isset($mission['collectible'])) {
                self::collectible($mission, (string) $id, $objects, $achievements);
            }
        }
        foreach ($achievements as $index => $achievement) {
            self::achievement($achievement['condition'], $objects, $world, $cards, "/world/$world/achievements/$index/condition", $full);
        }

        return self::discoveries($objects['mission'] ?? [], $maps);
    }

    private static function collectible(array $mission, string $id, array $objects, array $achievements): void
    {
        $goal = $mission['collectible'];
        $field = array_key_first($goal);
        $path = "/mission/$id/collectible/$field";
        if ($field !== 'achievement_key') {
            if (!in_array($goal[$field], self::certain($mission, $objects)[$field], true)) {
                throw new DraftError('unreachable_collectible', $path, hint: 'Diese Mission vergibt das Ziel nicht sicher. In first_clear_reward_ids oder in einem reward-Schritt fest nennen, Auswahl und Bindung zählen nicht.');
            }

            return;
        }
        $achievement = array_find($achievements, static fn (array $row): bool => $row['key'] === $goal[$field])
            ?? throw new DraftError('missing_achievement', $path, hint: 'Einen key aus achievements dieser Welt nennen.');
        $condition = $achievement['condition'];
        $area = $mission['active_map_id'];
        $isDecidedHere = $condition['type'] !== 'buildings_built'
            && ($condition['episode_id'] ?? $id) === $id
            && in_array($id, $condition['episode_ids'] ?? [$id], true)
            && ($condition['stage_id'] ?? $area) === $area;
        if (!$isDecidedHere) {
            throw new DraftError('unreachable_collectible', $path, hint: "„{$achievement['title']}“ entscheidet sich nicht in dieser Mission. Einen Erfolg nennen, den ihr Abschluss auslösen kann.");
        }
    }

    /** @return array{card_id: list<string>, medal_id: list<string>} Was jeder Spieler hier bekommt */
    private static function certain(array $mission, array $objects): array
    {
        $cards = $medals = [];
        $packages = [...$mission['first_clear_reward_ids'] ?? [], ...$mission['repeat_reward_ids'] ?? []];
        foreach (self::awards($mission, $objects) as $config) {
            if (is_string($config['card_id'] ?? null)) {
                $cards[] = $config['card_id'];
            }
            if (is_string($config['reward_id'] ?? null)) {
                $packages[] = $config['reward_id'];
            }
        }
        foreach ($packages as $id) {
            $package = $objects['reward'][$id]['package'] ?? [];
            array_push($cards, ...$package['card_ids'] ?? []);
            array_push($medals, ...$package['medal_ids'] ?? []);
        }

        return ['card_id' => $cards, 'medal_id' => $medals];
    }

    /** @return list<array> Konfigurationen der Vergabeschritte */
    private static function awards(array $mission, array $objects): array
    {
        $configs = [];
        foreach ($mission['events'] as $event) {
            if ($event['type'] === 'reward') {
                $ref = $event['config']['ref'] ?? null;
                $configs[] = $ref === null ? $event['config'] : $objects['reward'][$ref]['config'] ?? [];
            }
        }

        return $configs;
    }

    private static function achievement(array $condition, array $objects, string $world, array $cards, string $path, bool $full): void
    {
        $missions = $objects['mission'] ?? [];
        $type = $condition['type'];
        $single = $condition['episode_id'] ?? null;
        if ($single !== null && !isset($missions[$single])) {
            throw new DraftError('missing_mission', "$path/episode_id", hint: 'Eine Mission dieser Welt nennen.');
        }
        self::known($condition['episode_ids'] ?? [], $missions, 'missing_mission', "$path/episode_ids");
        self::known($condition['card_ids'] ?? [], $cards, 'missing_card', "$path/card_ids");
        if ($type === 'threads_complete' && !ClimbRules::threadsReachable($missions[$single], $objects, "/mission/$single")) {
            throw new DraftError('unreachable_achievement', "$path/episode_id", hint: 'Diese Mission hat kein Kletterlevel mit Fäden.');
        }
        foreach ($type === 'buttons_complete' ? $condition['episode_ids'] : [] as $index => $id) {
            if (!ClimbRules::buttonsReachable($missions[$id], $objects, "/mission/$id")) {
                throw new DraftError('unreachable_achievement', "$path/episode_ids/$index", hint: 'Diese Mission hat kein Kletterlevel mit Knöpfen.');
            }
        }
        // Gebäude und Kartenquellen dürfen im Entwurf nach dem Erfolg entstehen.
        if (!$full) {
            return;
        }
        $kinds = $type === 'buildings_built' ? self::buildable($objects, $world) : null;
        if ($kinds !== null && $condition['count'] > $kinds) {
            throw new DraftError('unreachable_achievement', "$path/count", hint: "Errichten lassen sich $kinds verschiedene Gebäude. Zentrale und geschenkte Wahrzeichen zählen nicht.");
        }
        $missing = $type === 'cards_complete' ? array_diff($condition['card_ids'], self::cardSources($objects, $cards)) : [];
        if ($missing) {
            throw new DraftError('unreachable_achievement', "$path/card_ids/" . array_key_first($missing), hint: 'Keine Mission vergibt diese Karte.');
        }
    }

    private static function known(array $ids, array $rows, string $code, string $path): void
    {
        $seen = [];
        foreach ($ids as $index => $id) {
            if (isset($seen[$id])) {
                throw new DraftError('duplicate', "$path/$index", hint: 'Jede ID nur einmal nennen.');
            }
            if (!isset($rows[$id])) {
                throw new DraftError($code, "$path/$index", hint: 'Eine ID aus dieser Welt einsetzen.');
            }
            $seen[$id] = true;
        }
    }

    /** Wie `builtKinds` in `achievement.rules.ts`. */
    private static function buildable(array $objects, string $world): int
    {
        $base = $objects['base'][$world] ?? null;
        if ($base === null) {
            return 0;
        }
        $given = [$base['hq_building_id'] => true];
        foreach ($base['city']['landmarks'] ?? [] as $landmark) {
            if (!isset($landmark['costs'])) {
                $given[$landmark['building_id']] = true;
            }
        }

        return count(array_filter(
            array_diff_key($objects['building'] ?? [], $given),
            static fn (array $building): bool => !isset($building[StoryCanon::DEPRECATED]),
        ));
    }

    /** @return list<string> Karten, die irgendeine Mission vergeben kann */
    private static function cardSources(array $objects, array $cards): array
    {
        $found = $packages = [];
        foreach ($objects['mission'] ?? [] as $mission) {
            foreach (['first_clear_reward_ids', 'repeat_reward_ids', ...self::TROPHY_FIELDS] as $field) {
                array_push($packages, ...$mission[$field] ?? []);
            }
            foreach (self::awards($mission, $objects) as $config) {
                $card = $config['card_id'] ?? null;
                $package = $config['reward_id'] ?? null;
                // Welche Karte eine Bindung trifft, entscheidet erst der Lauf.
                if (is_array($card) || is_array($package)) {
                    return array_map(strval(...), array_keys($cards));
                }
                array_push($found, ...array_filter([$card]), ...$config['choice']['card_ids'] ?? []);
                array_push($packages, ...array_filter([$package]), ...$config['choice']['reward_ids'] ?? []);
            }
        }
        foreach ($packages as $id) {
            array_push($found, ...$objects['reward'][$id]['package']['card_ids'] ?? []);
        }

        return $found;
    }

    /** @return list<array{code: string, path: string, hint: string}> */
    private static function discoveries(array $missions, array $maps): array
    {
        $warnings = $taken = [];
        foreach ($missions as $id => $mission) {
            $discovery = $mission['discovery'] ?? null;
            $map = $maps[$mission['active_map_id']] ?? null;
            if ($discovery === null || $map === null) {
                continue;
            }
            $tile = $discovery['tile_id'];
            if (!in_array($tile, array_column($map['tiles'], 'id'), true)) {
                throw new DraftError('missing_tile', "/mission/$id/discovery/tile_id", hint: 'Eine Kachel der Ortskarte nennen, auf der die Mission steht.');
            }
            $nodes = array_filter($map['nodes'], static fn (array $node): bool => $node['tile_id'] === $tile);
            $isCrowded = array_any(
                [...$nodes, ...$taken[$map['id']][$tile] ?? []],
                static fn (array $point): bool => abs($point['x'] - $discovery['x']) < self::DISCOVERY_CLEARANCE
                    && abs($point['y'] - $discovery['y']) < self::DISCOVERY_CLEARANCE,
            );
            if ($isCrowded) {
                $warnings[] = ['code' => 'discovery_overlap', 'path' => "/mission/$id/discovery", 'hint' => 'Das Motiv liegt fast auf einer Ortsmarke oder einem anderen Motiv. Mindestens ' . self::DISCOVERY_CLEARANCE . ' Prozent Abstand lassen.'];
            }
            $taken[$map['id']][$tile][] = $discovery;
        }

        return $warnings;
    }
}
