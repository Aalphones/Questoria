<?php

declare(strict_types=1);

namespace App\Authoring;

/**
 * Weltkanon, Story-Bögen und Missionsgraph eines Entwurfs oder Release. Das alles ist Autorenwissen: Es liegt
 * im Release-Paket, die Spieler-API liefert es nie aus (`ContentReader` greift nur auf Welt, Karten, Missionen
 * und Events zu).
 *
 * Objekte haben hier die Form des Schnappschusses: `"kind/id" => ['kind', 'id', 'definition']`.
 */
final class StoryCanon
{
    /** Marker am Objekt: `{replacement_id: string|null}`. Er steht außerhalb des Schemas der Art. */
    public const DEPRECATED = 'deprecated';

    /**
     * Bezüge der Story-Objekte. Gehört zur Vollprüfung und zur schnellen Prüfung.
     *
     * @param array<string, array<string, array>> $objects Definitionen nach Art und ID
     * @param array<string, array> $maps Gebiete nach ID, eingebettete bereits durch eigene ersetzt
     * @param array<string, array> $missions Missionen nach ID
     * @param array<string, int> $reach Runde der Erreichbarkeit je `area:id` und `mission:id`, leer ohne Basis
     * @return list<array> Warnungen, wenn ein Story-Bogen Gebiete oder Missionen in anderer Reihenfolge erzählt,
     *     als die Bedingungen sie öffnen
     */
    public static function check(array $objects, string $world, array $maps, array $missions, array $reach = []): array
    {
        $warnings = [];
        foreach ($objects['world_bible'] ?? [] as $id => $bible) {
            if ($id !== $world) {
                throw new DraftError('wrong_world', "/world_bible/$id");
            }
            VariantRules::unique($bible['facts'], 'id', "/world_bible/$id/facts");
            VariantRules::unique($bible['open_threads'], 'id', "/world_bible/$id/open_threads");
        }
        foreach ($objects['story_arc'] ?? [] as $id => $arc) {
            self::known($arc['area_ids'], $maps, 'missing_area', "/story_arc/$id/area_ids");
            self::known($arc['mission_ids'], $missions, 'missing_mission', "/story_arc/$id/mission_ids");
            foreach (['area_ids' => 'area', 'mission_ids' => 'mission'] as $list => $kind) {
                $latest = 0;
                foreach ($reach ? $arc[$list] : [] as $index => $target) {
                    $round = $reach["$kind:$target"] ?? $latest;
                    if ($round < $latest) {
                        $warnings[] = ['code' => 'arc_order', 'path' => "/story_arc/$id/$list/$index",
                            'hint' => "$target öffnet sich früher als sein Vorgänger im Bogen. Reihenfolge im Bogen oder die Bedingungen angleichen."];
                    }
                    $latest = max($latest, $round);
                }
            }
        }
        foreach ($objects['story_fact'] ?? [] as $id => $fact) {
            if (isset($fact['revealed_by_mission']) && !isset($missions[$fact['revealed_by_mission']])) {
                throw new DraftError('missing_mission', "/story_fact/$id/revealed_by_mission");
            }
        }
        return $warnings;
    }

    /**
     * Wirft beim ersten Verweis eines nicht abgelösten Objekts auf ein abgelöstes. Abgelöste Objekte selbst
     * dürfen auf alte Ziele zeigen. Die Startkarten im Weltobjekt gehören zur Welt und bleiben unberücksichtigt,
     * denn `create_world` ist einmalig; ihre Verweise stehen in den ersetzenden Gebieten.
     *
     * @param array<string, array{kind: string, id: string, definition: array}> $objects
     */
    public static function deprecatedReferences(array $objects): void
    {
        foreach ($objects as $key => $object) {
            $definition = $object['definition'];
            if (array_key_exists(self::DEPRECATED, $definition)) {
                continue;
            }
            $scan = $object['kind'] === 'world' ? array_intersect_key($definition, array_flip(['achievements', 'single_game', 'hero_rpg'])) : $definition;
            foreach (DraftReader::referencesOf($object['kind'], $scan, $objects) as $reference) {
                $target = $objects["{$reference['kind']}/{$reference['id']}"]['definition'] ?? [];
                if (!array_key_exists(self::DEPRECATED, $target)) {
                    continue;
                }
                $replacement = $target[self::DEPRECATED]['replacement_id'] ?? null;
                throw new DraftError('deprecated_reference', "/$key{$reference['path']}", hint: $replacement === null
                    ? 'Das Ziel ist ersetzt und hat keinen Nachfolger. Verweis entfernen.'
                    : "Das Ziel ist ersetzt. Auf $replacement umstellen.");
            }
        }
    }

    /** Form des Markers prüfen, bevor die Definition ohne ihn gegen das Schema der Art läuft. */
    public static function withoutMarker(array $definition, string $path): array
    {
        if (!array_key_exists(self::DEPRECATED, $definition)) {
            return $definition;
        }
        $marker = $definition[self::DEPRECATED];
        $replacement = is_array($marker) ? ($marker['replacement_id'] ?? null) : false;
        if (!is_array($marker) || array_diff(array_keys($marker), ['replacement_id'])
            || ($replacement !== null && (!is_string($replacement) || !preg_match('/^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/D', $replacement)))) {
            throw new DraftError('invalid_definition', "$path/" . self::DEPRECATED);
        }
        unset($definition[self::DEPRECATED]);
        return $definition;
    }

    /**
     * Abschnitt `story` von `get_world`.
     *
     * @param array<string, array{kind: string, id: string, definition: array}> $objects
     */
    public static function section(array $objects): array
    {
        $kinds = ['world_bible' => [], 'story_arc' => [], 'story_fact' => []];
        foreach ($objects as $object) {
            if (isset($kinds[$object['kind']])) {
                $kinds[$object['kind']][] = $object['definition'];
            }
        }
        return [
            'bible' => $kinds['world_bible'][0] ?? null,
            'arcs' => $kinds['story_arc'],
            'facts' => $kinds['story_fact'],
            'graph' => self::graph($objects),
        ];
    }

    /**
     * Missionsgraph. Die Kanten bilden die Freischaltung der Engine ab (`progress.rules.ts`): Innerhalb einer
     * Karte wartet jede Mission auf die vorherige in Knotenreihenfolge, die erste Mission einer Etappe auf die
     * letzte der vorigen Etappe mit Missionen. Hinweisknoten ohne Mission zählen immer als erledigt.
     * Freiwillige Missionen (`optional`) warten auf ihren Vorgänger, aber keine Mission wartet auf sie.
     *
     * @param array<string, array{kind: string, id: string, definition: array}> $objects
     * @return array{nodes: list<array>, edges: list<array{from: string, to: string}>}
     */
    public static function graph(array $objects): array
    {
        $world = self::root($objects);
        if ($world === null) {
            return ['nodes' => [], 'edges' => []];
        }
        $maps = array_column($world['definition']['maps'] ?? [], null, 'id');
        $missions = [];
        foreach ($objects as $object) {
            if ($object['kind'] === 'area') {
                $maps[$object['id']] = $object['definition'];
            }
            if ($object['kind'] === 'mission') {
                $missions[$object['id']] = $object['definition'];
            }
        }
        $overview = $objects["arc_overview/{$world['id']}"]['definition'] ?? $world['definition']['arc_overview'] ?? [];
        return self::order($overview, $maps, $missions);
    }

    /**
     * Freischaltreihenfolge der Karten aus Etappenübersicht und Gebieten.
     *
     * @param array<string, array> $maps Gebiete nach ID
     * @param array<string, array> $missions Missionen nach ID
     * @return array{nodes: list<array>, edges: list<array{from: string, to: string}>}
     */
    public static function order(array $overview, array $maps, array $missions): array
    {
        $nodes = $edges = [];
        $previous = null;
        foreach ($overview['stages'] ?? [] as $stage) {
            $map = $maps[$stage['map_id']] ?? null;
            foreach ($map['nodes'] ?? [] as $node) {
                if (!isset($node['episode_ref'])) {
                    continue;
                }
                $mission = $node['episode_ref'];
                $nodes[] = ['id' => $mission, 'area_id' => $map['id'], 'node_id' => $node['id'], 'name' => $node['name']];
                if ($previous !== null) {
                    $edges[] = ['from' => $previous, 'to' => $mission];
                }
                if (!($missions[$mission]['optional'] ?? false)) {
                    $previous = $mission;
                }
            }
        }
        return compact('nodes', 'edges');
    }

    /**
     * Story-Auswirkungen eines Entwurfs gegenüber seinem Ausgangsrelease.
     *
     * @param array<string, array{kind: string, id: string, definition: array}> $before
     * @param array<string, array{kind: string, id: string, definition: array}> $after
     */
    public static function impact(array $before, array $after): array
    {
        $facts = self::compare(self::facts($before), self::facts($after));
        $arcs = self::compare(self::kind($before, 'story_arc'), self::kind($after, 'story_arc'));
        $edgesBefore = self::edges($before);
        $edgesAfter = self::edges($after);
        return [
            'facts' => $facts,
            'arcs' => $arcs,
            'graph_edges' => [
                'added' => array_values(array_diff_key($edgesAfter, $edgesBefore)),
                'changed' => [],
                'removed' => array_values(array_diff_key($edgesBefore, $edgesAfter)),
            ],
        ];
    }

    private static function known(array $ids, array $known, string $code, string $path): void
    {
        $seen = [];
        foreach ($ids as $index => $id) {
            if (!isset($known[$id])) {
                throw new DraftError($code, "$path/$index");
            }
            if (isset($seen[$id])) {
                throw new DraftError('duplicate', "$path/$index");
            }
            $seen[$id] = true;
        }
    }

    private static function root(array $objects): ?array
    {
        foreach ($objects as $object) {
            if ($object['kind'] === 'world') {
                return $object;
            }
        }
        return null;
    }

    /** @return array<string, array> Definitionen einer Art nach ID */
    private static function kind(array $objects, string $kind): array
    {
        $found = [];
        foreach ($objects as $object) {
            if ($object['kind'] === $kind) {
                $found["$kind:{$object['id']}"] = $object['definition'];
            }
        }
        return $found;
    }

    /** Eigene Fakten und die Fakten im Kanon, unterscheidbar am Schlüssel. */
    private static function facts(array $objects): array
    {
        $facts = self::kind($objects, 'story_fact');
        foreach (self::kind($objects, 'world_bible') as $bible) {
            foreach ($bible['facts'] as $fact) {
                $facts["world_bible:{$fact['id']}"] = $fact;
            }
        }
        return $facts;
    }

    /** @return array<string, array{from: string, to: string}> */
    private static function edges(array $objects): array
    {
        $edges = [];
        foreach (self::graph($objects)['edges'] as $edge) {
            $edges["{$edge['from']}>{$edge['to']}"] = $edge;
        }
        return $edges;
    }

    private static function compare(array $before, array $after): array
    {
        $changed = [];
        foreach ($after as $key => $definition) {
            if (isset($before[$key]) && $before[$key] !== $definition) {
                $changed[] = self::entry($key);
            }
        }
        return [
            'added' => array_map(self::entry(...), array_keys(array_diff_key($after, $before))),
            'changed' => $changed,
            'removed' => array_map(self::entry(...), array_keys(array_diff_key($before, $after))),
        ];
    }

    /** @return array{source: string, id: string} */
    private static function entry(string $key): array
    {
        [$source, $id] = explode(':', $key, 2);
        return compact('source', 'id');
    }
}
