<?php

declare(strict_types=1);

namespace App\Authoring;

final class SquadRules
{
    /** Höchstzahl aktiver Kaderplätze, Gegner einer Welle und Ausrüstungssteckplätze je Figur. */
    public const MAX_TEAM = 6;
    public const MAX_GEAR_SLOTS = 6;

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
                if (count($slots) > self::MAX_GEAR_SLOTS) {
                    throw new DraftError('invalid_count', "$path/heroes/equipment", hint:'Höchstens ' . self::MAX_GEAR_SLOTS . ' Ausrüstungsplätze.');
                }
                if ((isset($h['recruit_cost']) xor isset($h['fragment_item_id'])) || (isset($h['train_cost']) xor isset($h['train_resource_id']))) {
                    throw new DraftError('invalid_value', "$path/heroes", hint:'Kosten und Material-ID gemeinsam definieren.');
                }
            }
        }
        if (isset($c['tactics'])) {
            self::tactics($c['tactics'], $c['heroes'], (int) ($c['team_size'] ?? self::MAX_TEAM), "$path/tactics");
        }
    }

    /** Optionale taktische Bindung: vorgegebene Besetzung mit erlaubten Aktionen oder freies Training aus dem Kader. */
    private static function tactics(array $tactics, array $heroes, int $teamSize, string $path): void
    {
        if (!is_bool($tactics['training'] ?? false)) {
            throw new DraftError('invalid_value', "$path/training", hint: 'Training als Wahrheitswert angeben.');
        }
        $training = ($tactics['training'] ?? false) === true;
        $catalog = array_column($heroes, null, 'id');
        $party = $tactics['party'] ?? null;
        $allowed = [];
        if ($party !== null) {
            if (!is_array($party) || count($party) > min(self::MAX_TEAM, $teamSize)) {
                throw new DraftError('invalid_count', "$path/party", hint: 'Höchstens ' . min(self::MAX_TEAM, $teamSize) . ' Mitglieder aufstellen.');
            }
            $seen = [];
            foreach ($party as $i => $member) {
                $heroId = $member['hero'] ?? null;
                $hero = is_string($heroId) ? ($catalog[$heroId] ?? null) : null;
                if ($hero === null) {
                    throw new DraftError('missing_reference', "$path/party/$i/hero", hint: 'Bekanntes Mitglied des Heldenkatalogs dieser Begegnung angeben.');
                }
                if (isset($seen[$heroId])) {
                    throw new DraftError('duplicate', "$path/party/$i/hero", hint: 'Jedes Mitglied nur einmal aufstellen.');
                }
                $seen[$heroId] = true;
                $abilities = $member['abilities'] ?? [];
                $known = array_column($hero['abilities'], 'id');
                if (!is_array($abilities) || count($abilities) > 4 || count(array_unique($abilities)) !== count($abilities)) {
                    throw new DraftError('invalid_count', "$path/party/$i/abilities", hint: 'Höchstens vier eindeutige Aktionen je Figur.');
                }
                foreach ($abilities as $j => $ability) {
                    if (!in_array($ability, $known, true)) {
                        throw new DraftError('missing_reference', "$path/party/$i/abilities/$j", hint: 'Eine der Aktionen dieser Figur angeben.');
                    }
                    $allowed[$ability] = true;
                }
            }
        }
        if (!$training && ($party === null || count($party) < 1)) {
            throw new DraftError('missing_value', "$path/party", hint: 'Eine Storybegegnung braucht eine geordnete Besetzung.');
        }
        if ($training) {
            foreach ($catalog as $hero) {
                foreach ($hero['abilities'] as $ability) {
                    $allowed[$ability['id']] = true;
                }
            }
        }
        $once = $tactics['once_per_encounter'] ?? [];
        if (!is_array($once) || count($once) > 64 || count(array_unique($once)) !== count($once)) {
            throw new DraftError('invalid_count', "$path/once_per_encounter", hint: 'Höchstens 64 eindeutige Aktionen nennen.');
        }
        foreach ($once as $i => $ability) {
            if (!isset($allowed[$ability])) {
                throw new DraftError('missing_reference', "$path/once_per_encounter/$i", hint: 'Nur Aktionen der vorgesehenen Besetzung nennen.');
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
