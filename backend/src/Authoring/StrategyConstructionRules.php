<?php

declare(strict_types=1);

namespace App\Authoring;

final class StrategyConstructionRules
{
    public static function check(array $config, string $path, array $buildings, array $resources): void
    {
        $edges = [];
        foreach ($config['buildings'] as $i => $b) {
            $r = $b['construction'] ?? [];
            $where = "$path/buildings/$i/construction";
            $angles = array_column($r['orientations'] ?? [], 'angle');
            if (count($angles) !== count(array_unique($angles))) {
                throw new DraftError('duplicate', "$where/orientations");
            }
            foreach ($r['orientations'] ?? [] as $orientation) {
                if ($orientation['angle'] !== 0 && isset($b['sprite_asset_id']) && !isset($orientation['sprite_asset_id'])) {
                    throw new DraftError('invalid_definition', "$where/orientations", hint: 'Jede Drehung benötigt ein passendes Sprite.');
                }
            }
            if (($r['rally'] ?? false) && empty($b['trains'])) {
                throw new DraftError('invalid_definition', "$where/rally");
            }
            $edges[$b['id']] = [];
            foreach ($r['upgrades'] ?? [] as $j => $u) {
                if (!isset($buildings[$u['to']]) || in_array($u['to'], $edges[$b['id']], true)) {
                    throw new DraftError('invalid_definition', "$where/upgrades/$j/to");
                }
                $edges[$b['id']][] = $u['to'];
                foreach ($u['costs'] as $m) {
                    if (!isset($resources[$m['resource_id']])) {
                        throw new DraftError('unknown_reference', "$where/upgrades/$j/costs");
                    }
                }
            }
        }
        $active = [];
        $done = [];
        $visit = static function (string $id) use (&$visit, &$active, &$done, $edges, $path): void {
            if (isset($active[$id])) {
                throw new DraftError('invalid_definition', "$path/buildings", hint: 'Gebäudeausbau darf keinen Kreis bilden.');
            }
            if (isset($done[$id])) {
                return;
            }
            $active[$id] = true;
            foreach ($edges[$id] ?? [] as $to) {
                $visit($to);
            }
            unset($active[$id]);
            $done[$id] = true;
        };
        foreach (array_keys($edges) as $id) {
            $visit((string) $id);
        }
        foreach ($config['starting_buildings'] as $i => $spawn) {
            $angle = $spawn['rotation'] ?? 0;
            if ($angle !== 0 && !in_array($angle, array_column($buildings[$spawn['type']]['construction']['orientations'] ?? [], 'angle'), true)) {
                throw new DraftError('invalid_definition', "$path/starting_buildings/$i/rotation");
            }
        }
    }
}
