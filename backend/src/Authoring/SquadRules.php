<?php

declare(strict_types=1);

namespace App\Authoring;

final class SquadRules
{
    /** Statische Kataloge; nur der Schildbonus darf vom vorherigen Schritt kommen. */
    public static function config(array $c, string $path): void
    {
        $heroes = VariantRules::unique($c['heroes'], 'id', "$path/heroes");
        if (!array_filter($heroes, static fn ($h) => ($h['starter'] ?? false) === true)) {
            throw new DraftError('invalid_value', "$path/heroes", hint:'Mindestens eine Startfigur.');
        }
        foreach ([$c['heroes'], ...$c['waves']] as $group) {
            VariantRules::unique($group, 'id', "$path/heroes");
            foreach ($group as $h) {
                VariantRules::unique($h['abilities'], 'id', "$path/heroes/abilities");
                if (!array_filter($h['abilities'], static fn ($a) => $a['effect'] === 'damage' && $a['target'] === 'enemy' && $a['cooldown'] === 0 && !isset($a['requires_tag']))) {
                    throw new DraftError('invalid_value', "$path/heroes/abilities", hint:'Eine freie Grundattacke ohne Abklingzeit ist Pflicht.');
                }
                if (isset($h['max_rank']) !== isset($h['rank_cost']) || (isset($h['rank_cost']) && !(isset($h['rank_item_id']) xor isset($h['rank_resource_id'])))
                    || (!isset($h['rank_cost']) && (isset($h['rank_item_id']) || isset($h['rank_resource_id'])))) {
                    throw new DraftError('invalid_value', "$path/heroes", hint:'Rangaufstieg benötigt max_rank, rank_cost und genau eine Material-ID.');
                }
                $slots = [];
                $seen = [];
                foreach ($h['equipment'] ?? [] as $gear) {
                    $key = $gear['slot'].':'.$gear['item_id'];
                    if (isset($seen[$key]) || array_sum([$gear['hp'] ?? 0,$gear['attack'] ?? 0,$gear['speed'] ?? 0,$gear['shield'] ?? 0]) < 1) {
                        throw new DraftError('invalid_value', "$path/heroes/equipment", hint:'Jede Option pro Steckplatz einmal und mit mindestens einem Bonus.');
                    }
                    $seen[$key] = true;
                    $slots[$gear['slot']] = true;
                }
                if (count($slots) > 4) {
                    throw new DraftError('invalid_count', "$path/heroes/equipment", hint:'Höchstens vier Ausrüstungsplätze.');
                }
                if ((isset($h['recruit_cost']) xor isset($h['fragment_item_id'])) || (isset($h['train_cost']) xor isset($h['train_resource_id']))) {
                    throw new DraftError('invalid_value', "$path/heroes", hint:'Kosten und Material-ID gemeinsam definieren.');
                }
            }
        }
    }

    /** Dieselbe Sammlung ist über mehrere Missionen eindeutig. Keine wirtschaftlichen Änderungen in Rundenschleifen. */
    public static function catalogs(array $objects): void
    {
        $catalogs = [];
        foreach ($objects['mission'] ?? [] as $id => $mission) {
            foreach ($mission['events'] as $i => $event) {
                if ($event['type'] !== 'squad_battle') {
                    continue;
                }
                $c = $event['config'];
                $path = "/mission/$id/events/$i/config";
                $section = $mission['rounds'] ?? null;
                if ($section && $i >= $section['start'] && $i <= $section['end']) {
                    throw new DraftError('invalid_rounds', $path, hint:'Heldenteams außerhalb von Rundenschleifen platzieren.');
                }
                $heroes = $c['heroes'];
                if (isset($catalogs[$c['roster_id']]) && $catalogs[$c['roster_id']] !== $heroes) {
                    throw new DraftError('invalid_value', "$path/heroes", hint:'Bei gleicher roster_id denselben Katalog in gleicher Reihenfolge verwenden.');
                }
                $catalogs[$c['roster_id']] = $heroes;
            }
        }
    }
}
