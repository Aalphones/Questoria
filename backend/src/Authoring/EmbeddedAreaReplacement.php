<?php

declare(strict_types=1);

namespace App\Authoring;

/** Repairs an explicitly selected, never playable legacy placeholder in a new draft. */
final class EmbeddedAreaReplacement
{
    public static function replace(array $root, mixed $request, array $definitions, string $path): array
    {
        if (!is_array($request) || count($request) !== 2 || !is_string($request['from'] ?? null)
            || !is_string($request['to'] ?? null) || $request['from'] === $request['to']) {
            throw new DraftError('invalid_definition', $path);
        }
        $from = $request['from'];
        $to = $request['to'];
        $maps = $root['maps'] ?? [];
        $ids = array_column($maps, 'id');
        $index = array_search($from, $ids, true);
        $target = $definitions['area'][$to] ?? null;
        if ($index === false || count(array_unique($ids)) !== count($maps) || in_array($to, $ids, true)
            || isset($definitions['area'][$from]) || !is_array($target) || ($target['id'] ?? null) !== $to
            || isset($target[StoryCanon::DEPRECATED])) {
            throw new DraftError('invalid_replacement', $path);
        }
        $source = $maps[$index];
        $nodes = $source['nodes'] ?? [];
        if (($source['name'] ?? null) !== ($target['name'] ?? null) || count($nodes) !== 1
            || ($nodes[0]['kind'] ?? null) !== 'special' || isset($nodes[0]['episode_ref'])
            || ($source['routes'] ?? null) !== []) {
            throw new DraftError('embedded_area_not_placeholder', $path . '/from', hint: 'Das eingebettete Gebiet muss ein unspielbarer Platzhalter ohne Routen sein und denselben Namen wie der Ersatz haben.');
        }
        // Every playable destination node must already belong to a real mission of this draft.
        $playable = 0;
        foreach ($target['nodes'] ?? [] as $node) {
            $ref = $node['episode_ref'] ?? null;
            if ($ref === null) {
                continue;
            }
            $mission = $definitions['mission'][$ref] ?? null;
            if (!is_array($mission) || ($mission['active_map_id'] ?? null) !== $to
                || ($mission['node_id'] ?? null) !== ($node['id'] ?? null) || isset($mission[StoryCanon::DEPRECATED])) {
                throw new DraftError('invalid_replacement', $path . '/to', hint: 'Das Zielgebiet benötigt seine vorhandenen, passenden Missionen.');
            }
            ++$playable;
        }
        if (!$playable) {
            throw new DraftError('invalid_replacement', $path . '/to', hint: 'Das Zielgebiet benötigt mindestens eine vorhandene Mission.');
        }
        // The entire replacement is deterministic: the canonical target takes the old slot.
        // Even indirect or unknown reference fields are rejected conservatively.
        $maps[$index] = $target;
        $root['maps'] = array_values($maps);
        // The separate arc is already authoritative in DraftValidator. Mirror it only when
        // it actually replaces the old stage and retains every other embedded stage.
        $embeddedArc = $root['arc_overview'] ?? [];
        if (self::mentions($embeddedArc, $from)) {
            $arcs = $definitions['arc_overview'] ?? [];
            $arc = count($arcs) === 1 ? reset($arcs) : null;
            $oldStages = array_column($embeddedArc['stages'] ?? [], 'map_id');
            $newStages = is_array($arc) ? array_column($arc['stages'] ?? [], 'map_id') : [];
            if (!is_array($arc) || ($arc['title'] ?? null) !== ($embeddedArc['title'] ?? null)
                || !in_array($from, $oldStages, true) || !in_array($to, $newStages, true)
                || array_diff($oldStages, [$from], $newStages) || self::mentions($arc, $from)) {
                throw new DraftError('embedded_area_referenced', $path . '/from', hint: 'Die eingebettete Übersicht benötigt bereits eine eigenständige, vollständige Ersatzübersicht ohne den Platzhalter.');
            }
            $root['arc_overview'] = $arc;
        }
        unset($definitions['world']);
        if (self::mentions($root, $from) || self::mentions($definitions, $from)) {
            throw new DraftError('embedded_area_referenced', $path . '/from', hint: 'Der alte Gebietsbezug ist noch in einem anderen Objekt vorhanden. Erst Verweise bereinigen.');
        }
        return $root;
    }

    private static function mentions(mixed $value, string $id): bool
    {
        if (is_string($value)) {
            return $value === $id;
        }
        if (is_array($value)) {
            foreach ($value as $key => $child) {
                if ($key === $id || self::mentions($child, $id)) {
                    return true;
                }
            }
        }
        return false;
    }
}
