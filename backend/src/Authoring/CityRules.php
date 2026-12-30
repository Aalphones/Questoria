<?php

declare(strict_types=1);

namespace App\Authoring;

/**
 * Was in einer Stadt unabhängig vom Pflichtweg stimmen muss (ADR-052). Den Weg selbst spielt `ProgressionValidator`.
 * Alle Verweise sind hier bereits geprüft.
 */
final class CityRules
{
    /** So heißt die Zentrale im Nachweis. */
    public const HQ = 'hq';
    /** Mehr zeichnet und durchsucht der Browser nicht flüssig, dieselbe Grenze gilt für Straßen des Spielers. */
    private const MAX_ROAD_CELLS = 4096;
    /** Kästchen im Kletterlevel, deren Hilfe nach Sekunden endet: Nadelmagnet, Flitzeschuhe, Riesenknopf. */
    private const TIMED_HELPERS = 'MFG';

    /** @return list<array{code: string, path: string, hint: string}> Warnungen */
    public static function check(array $objects, string $world): array
    {
        $base = $objects['base'][$world] ?? null;
        $city = $base['city'] ?? null;
        self::plans($objects);
        self::levels($objects);
        self::legendary($objects, $base);
        self::spriteBases($objects, $world);
        $warnings = [...self::sameArt($objects), ...self::unused($objects, $city)];
        if ($city === null) {
            foreach (self::active($objects, 'building') as $id => $building) {
                if ($building['needs_road'] ?? false) {
                    $warnings[] = ['code' => 'road_without_city', 'path' => "/building/$id/needs_road", 'hint' => "Ohne city hat die Basis keine Straßen, needs_road von {$building['name']} bleibt wirkungslos. city ergänzen oder needs_road weglassen."];
                }
            }
        } else {
            $path = "/base/$world/city";
            self::areas($base, $path);
            self::parcels($base, $path);
            $warnings = [...$warnings, ...self::expansion($base, $path)];
            self::landmarks($base, $objects, $path);
            self::centre($base, $objects, $world);
            self::roads($base, $objects, $path);
        }

        return [...$warnings, ...self::prices($objects, $world)];
    }

    /**
     * Stadtausbau des Entwurfs auf einen Blick für Autoren: Kaufland, Ruinen mit Preis, Auslöser, Nutzen und Bildern.
     *
     * @return array<string, mixed>|null null ohne Stadt
     */
    public static function overview(array $objects, string $world): ?array
    {
        $city = $objects['base'][$world]['city'] ?? null;
        if ($city === null) {
            return null;
        }
        $buildings = self::active($objects, 'building');
        $landmarks = [];
        foreach ($city['landmarks'] ?? [] as $landmark) {
            $building = $objects['building'][$landmark['building_id']];
            $area = self::footprint($building, $landmark['x'], $landmark['y']);
            $district = array_find($city['districts'], static fn (array $other): bool => CityGrid::contains($other, $area));
            $landmarks[] = [
                'building_id' => $landmark['building_id'],
                'name' => $building['name'],
                'district_id' => $district['id'] ?? null,
                'ruin_costs' => $landmark['costs'] ?? null,
                'requires' => $landmark['requires'] ?? null,
                'ruin_sprite_asset_id' => $landmark['ruin_sprite_asset_id'] ?? null,
                'ruin_sprite_base' => $landmark['ruin_sprite_base'] ?? null,
                'levels' => array_map(static fn (array $level): array => array_intersect_key($level, array_flip(
                    ['level', 'sprite_asset_id', 'sprite_base', 'costs', 'residents', 'storage_bonus', 'perks', 'production', 'recipes', 'area', 'world_bonus'],
                )), $building['levels']),
            ];
        }

        return [
            'districts' => array_map(static fn (array $district): array => array_intersect_key($district, array_flip(
                ['id', 'name', 'x', 'y', 'columns', 'rows', 'requires', 'costs', 'ground'],
            )), $city['districts']),
            'expansion' => $city['expansion'] ?? null,
            'rocks' => $city['rocks'] ?? [],
            'landmarks' => $landmarks,
            'unlimited_building_ids' => array_map(strval(...), array_keys(array_filter($buildings, static fn (array $building): bool => $building['max_count'] === null))),
        ];
    }

    /** @return array{x: int, y: int, columns: int, rows: int} */
    public static function footprint(array $building, int $x, int $y): array
    {
        return ['x' => $x, 'y' => $y, 'columns' => $building['width'], 'rows' => $building['height']];
    }

    /**
     * Was die Welt von einem Rohstoff insgesamt hergibt. Fehlt er in der Liste, lässt er sich beliebig oft verdienen.
     *
     * @return array<string, int>
     */
    public static function supplies(array $objects, string $world): array
    {
        $supplies = array_fill_keys(array_keys($objects['resource'] ?? []), 0);
        $once = $objects['base'][$world]['starting_resources'] ?? [];
        $repeatable = self::materials(WorldTypeRules::packages($objects, $world));
        foreach (self::active($objects, 'mission') as $mission) {
            array_push($once, ...self::materials(MissionYield::packages($mission, $objects, true)));
            array_push($repeatable, ...self::materials(MissionYield::packages($mission, $objects, false)));
        }
        foreach (self::active($objects, 'building') as $building) {
            foreach ($building['levels'] as $level) {
                array_push($repeatable, ...$level['recipes'] ?? []);
                if (isset($level['production'])) {
                    $repeatable[] = $level['production'];
                }
            }
        }
        foreach ($once as ['resource_id' => $id, 'amount' => $amount]) {
            // Jede Menge liegt unter der größten sicheren Zahl des Browsers, erst rund tausend davon liefen über.
            $supplies[$id] = min(ProgressionValidator::MAX, $supplies[$id] + $amount);
        }

        return array_diff_key($supplies, array_column($repeatable, null, 'resource_id'));
    }

    /** @return list<array{resource_id: string, amount: int}> */
    private static function materials(array $packages): array
    {
        return array_merge(...array_map(static fn (array $package): array => $package['resources'] ?? [], $packages));
    }

    private static function plans(array $objects): void
    {
        $planned = [];
        foreach (self::active($objects, 'blueprint') as $id => $plan) {
            $building = $objects['building'][$plan['building_id']];
            $number = $plan['level'] ?? 1;
            $count = count($building['levels']);
            if ($number > $count) {
                throw new DraftError('unreachable_level', "/blueprint/$id/level", hint: "{$building['name']} hat nur $count Stufen, der Plan nennt Stufe $number.");
            }
            $key = "{$plan['building_id']}:$number";
            if (isset($planned[$key])) {
                throw new DraftError('duplicate', "/blueprint/$id/building_id", hint: "Stufe $number von {$building['name']} hat schon Bauplan {$objects['blueprint'][$planned[$key]]['name']}. Je Gebäude und Stufe nur einen Plan anlegen.");
            }
            $planned[$key] = $id;
        }
    }

    /** Die rechte Ecke einer Grundfläche liegt im Bild rechts von der linken. Das kann das Schema nicht ausdrücken. */
    private static function spriteBases(array $objects, string $world): void
    {
        $bases = [];
        foreach (self::active($objects, 'building') as $id => $building) {
            foreach ($building['levels'] as $index => $level) {
                $bases["/building/$id/levels/$index/sprite_base"] = $level['sprite_base'] ?? null;
            }
        }
        foreach ($objects['base'][$world]['city']['landmarks'] ?? [] as $index => $landmark) {
            $bases["/base/$world/city/landmarks/$index/ruin_sprite_base"] = $landmark['ruin_sprite_base'] ?? null;
        }
        foreach (array_filter($bases) as $path => $base) {
            if ($base['right'] <= $base['left']) {
                throw new DraftError('sprite_base', $path, hint: 'right muss größer als left sein: left und right sind die x-Werte der linken und rechten Ecke der Grundfläche als Anteil der Bildbreite.');
            }
        }
    }

    private static function levels(array $objects): void
    {
        $hasHelper = null;
        foreach (self::active($objects, 'building') as $id => $building) {
            foreach ($building['levels'] as $index => $level) {
                $path = "/building/$id/levels/$index";
                VariantRules::unique($level['recipes'] ?? [], 'id', "$path/recipes");
                foreach ($level['perks'] ?? [] as $position => $perk) {
                    if ($perk['type'] === 'power_seconds' && !($hasHelper ??= self::hasTimedHelper($objects))) {
                        throw new DraftError('missing_helper', "$path/perks/$position", hint: "{$building['name']} verlängert Helfer, die nach Sekunden enden, aber kein Kletterlevel der Welt enthält ein Kästchen M, F oder G. Eines ins Level setzen oder power_seconds streichen.");
                    }
                }
            }
        }
    }

    /** Höchstens ein geschenktes Gebäude je Welt: Grundbau ohne Preis, jede weitere Stufe mit Bedingung. */
    private static function legendary(array $objects, ?array $base): void
    {
        $found = null;
        $fixed = array_column($base['city']['landmarks'] ?? [], 'building_id');
        if ($base !== null) {
            $fixed[] = $base['hq_building_id'];
        }
        foreach (self::active($objects, 'building') as $id => $building) {
            $isLegendary = $building['legendary'] ?? false;
            $storage = 0;
            foreach ($building['levels'] as $index => $level) {
                $path = "/building/$id/levels/$index";
                if (!$isLegendary) {
                    if (isset($level['world_bonus'])) {
                        throw new DraftError('bonus_without_legendary', "$path/world_bonus", hint: 'world_bonus wirkt nur am legendären Gebäude. legendary setzen oder world_bonus streichen.');
                    }
                    continue;
                }
                if (isset($level['recipes']) || isset($level['production'])) {
                    throw new DraftError('legendary_production', $path, hint: 'Ein legendäres Gebäude stellt nichts her, es stärkt die Welt über world_bonus und perks.');
                }
                if ($index === 0 && $level['costs'] !== []) {
                    throw new DraftError('legendary_price', "$path/costs", hint: 'Der Grundbau ist geschenkt: costs der ersten Stufe leer lassen.');
                }
                if ($index > 0 && (!isset($level['requires']) || $level['costs'] === [])) {
                    throw new DraftError('legendary_step', $path, hint: 'Jede weitere Stufe verlangt ihr Kapitel (requires mit mission_completed) und Rohstoffe (costs).');
                }
                $bonus = $level['world_bonus']['storage_percent'] ?? 0;
                if ($bonus < $storage) {
                    throw new DraftError('legendary_storage', "$path/world_bonus/storage_percent", hint: 'Die höhere Stufe ersetzt die niedrigere: storage_percent darf nicht sinken.');
                }
                $storage = $bonus;
            }
            if (!$isLegendary) {
                continue;
            }
            if ($found !== null) {
                throw new DraftError('duplicate', "/building/$id/legendary", hint: "{$objects['building'][$found]['name']} ist schon das legendäre Gebäude dieser Welt. Je Welt nur eines.");
            }
            if ($building['max_count'] !== 1) {
                throw new DraftError('legendary_count', "/building/$id/max_count", hint: 'Ein legendäres Gebäude gibt es genau einmal: max_count auf 1.');
            }
            if (in_array($id, $fixed, false)) {
                throw new DraftError('legendary_fixed', "/building/$id/legendary", hint: 'Zentrale und Wahrzeichen können nicht legendär sein.');
            }
            $found = $id;
        }
    }

    private static function hasTimedHelper(array $objects): bool
    {
        $events = array_merge(...array_values(array_column(self::active($objects, 'mission'), 'events')));
        foreach (array_keys($objects[ClimbRules::TYPE] ?? []) as $id) {
            $events[] = ['type' => ClimbRules::TYPE, 'config' => ['ref' => $id]];
        }
        foreach ($events as $event) {
            if ($event['type'] !== ClimbRules::TYPE) {
                continue;
            }
            foreach (DataFlow::configs($event, $objects, '') as $config) {
                if (strpbrk(implode('', $config['level']), self::TIMED_HELPERS) !== false) {
                    return true;
                }
            }
        }
        return false;
    }

    /** Viertel und Wasser: im Raster, ohne Überlappung, eine Fläche. */
    private static function areas(array $base, string $path): void
    {
        $city = $base['city'];
        $grid = ['x' => 0, 'y' => 0, 'columns' => $base['columns'], 'rows' => $base['rows']];
        $size = "{$base['columns']}×{$base['rows']}";
        VariantRules::unique($city['districts'], 'id', "$path/districts");
        foreach (['districts' => 'Das Viertel', 'water' => 'Das Wasser', 'roads' => 'Die Straße', 'rocks' => 'Die Felsen'] as $list => $label) {
            foreach ($city[$list] ?? [] as $index => $area) {
                if (!CityGrid::contains($grid, $area)) {
                    throw new DraftError('outside', "$path/$list/$index", hint: "$label " . self::span($area) . " ragt über das Raster $size hinaus. Fläche verkleinern oder columns und rows der Basis erhöhen.");
                }
            }
        }
        foreach ($city['districts'] as $index => $district) {
            foreach (array_slice($city['districts'], 0, $index) as $other) {
                if (CityGrid::overlaps($district, $other)) {
                    throw new DraftError('overlap', "$path/districts/$index", hint: "{$district['name']} (" . self::span($district) . ") überlappt {$other['name']} (" . self::span($other) . '). Jedes Feld gehört zu höchstens einem Viertel.');
                }
            }
        }
        $districts = array_map(static fn (array $district): array => ['isOpen' => true] + $district, $city['districts']);
        foreach ($city['roads'] ?? [] as $index => $road) {
            self::bridge($road, $city['water'] ?? [], $districts, "$path/water");
            if (array_any($city['rocks'] ?? [], static fn (array $rock): bool => CityGrid::overlaps($road, $rock))) {
                throw new DraftError('rock', "$path/roads/$index", hint: 'Diese Straße liegt auf Felsen. Felsen oder Straße versetzen.');
            }
        }
        $gap = CityGrid::gap([...$city['districts'], ...$city['water'] ?? []]);
        if ($gap !== null) {
            $where = "Spalte {$gap['x']}, Zeile {$gap['y']}";
            throw new DraftError('city_gap', "$path/districts", hint: $gap['isHole']
                ? "Bei $where ist ein Loch in der Stadt. Mit einem Viertel oder Wasser füllen."
                : "Die Fläche bei $where hängt nicht mit dem ersten Viertel zusammen. Viertel und Wasser Kante an Kante legen.");
        }
        if (!array_any($city['districts'], self::isFree(...))) {
            throw new DraftError('no_open_district', "$path/districts", hint: 'Kein Viertel ist von Anfang an offen, der Spieler könnte nirgends bauen. Beim ersten Viertel requires auf true setzen.');
        }
    }

    private static function bridge(array $road, array $water, array $districts, string $path): void
    {
        foreach ($water as $index => $area) {
            if (!CityGrid::overlaps($road, $area)) {
                continue;
            }
            $x = max($road['x'], $area['x']);
            $y = max($road['y'], $area['y']);
            $crossing = [
                'x' => $x,
                'y' => $y,
                'columns' => min($road['x'] + $road['columns'], $area['x'] + $area['columns']) - $x,
                'rows' => min($road['y'] + $road['rows'], $area['y'] + $area['rows']) - $y,
            ];
            if (CityGrid::ground($crossing, [], $districts) !== null) {
                throw new DraftError('overlap', "$path/$index", hint: 'Eine Straße auf Wasser muss innerhalb eines Viertels liegen.');
            }
        }
    }

    public static function waterAccess(array $building, array $area, array $water, string $path): void
    {
        if (($building['needs_water'] ?? false)
            && !array_any($water, static fn (array $other): bool => CityGrid::touches($area, $other))) {
            throw new DraftError('needs_water', $path, hint: "{$building['name']} braucht Wasser an mindestens einer Kante. Das Gebäude ans Ufer setzen.");
        }
    }

    /** Kaufen lässt sich nur, was an offenes Land grenzt. Jedes Kaufviertel braucht also eine Kette dorthin. */
    private static function parcels(array $base, string $path): void
    {
        $reached = array_filter($base['city']['districts'], static fn (array $district): bool => !isset($district['costs']));
        $waiting = array_diff_key($base['city']['districts'], $reached);
        do {
            $before = count($waiting);
            foreach ($waiting as $index => $district) {
                if (array_any($reached, static fn (array $other): bool => CityGrid::touches($other, $district))) {
                    $reached[$index] = $district;
                    unset($waiting[$index]);
                }
            }
        } while (count($waiting) < $before);
        $index = array_key_first($waiting);
        if ($index !== null) {
            $district = $waiting[$index];
            throw new DraftError('unreachable_parcel', "$path/districts/$index", hint: "{$district['name']} (" . self::span($district) . ') grenzt an kein Viertel, über das der Spieler herankommt, und ließe sich nie kaufen. Kante an Kante an ein Viertel legen.');
        }
    }

    /**
     * Randstücke liegen in einem festen Gitter ab Spalte 0, Zeile 0, rechts und unter dem Raster.
     *
     * @return list<array{code: string, path: string, hint: string}> Warnungen
     */
    private static function expansion(array $base, string $path): array
    {
        $expansion = $base['city']['expansion'] ?? null;
        if ($expansion === null) {
            return [];
        }
        $at = "$path/expansion";
        ['columns' => $columns, 'rows' => $rows] = $expansion;
        if ($base['columns'] % $columns !== 0 || $base['rows'] % $rows !== 0) {
            throw new DraftError('invalid_expansion', $at, hint: "Randstücke {$columns}×{$rows} gehen nicht in das Raster {$base['columns']}×{$base['rows']} auf. columns und rows so wählen, dass sie die Maße der Basis teilen.");
        }
        $inner = ['x' => 1, 'y' => 1, 'columns' => $columns - 2, 'rows' => $rows - 2];
        foreach ($expansion['lands'] as $index => $land) {
            foreach ($land['water'] ?? [] as $position => $water) {
                if (!CityGrid::contains($inner, $water)) {
                    throw new DraftError('outside', "$at/lands/$index/water/$position", hint: "Das Wasser von {$land['name']} muss rundum mindestens ein Feld Ufer lassen, damit Nachbarstücke erreichbar bleiben. x und y ab 1, Ende höchstens " . ($columns - 2) . ' beziehungsweise ' . ($rows - 2) . '.');
                }
            }
        }
        $isAtEdge = array_any($base['city']['districts'], static fn (array $district): bool => $district['x'] + $district['columns'] === $base['columns'] || $district['y'] + $district['rows'] === $base['rows']);

        return $isAtEdge ? [] : [['code' => 'unreachable_expansion', 'path' => $at, 'hint' => 'Kein Viertel reicht an den rechten oder unteren Rand des Rasters, so wird kein Randstück angeboten. Ein Viertel bis an den Rand ziehen.']];
    }

    private static function landmarks(array $base, array $objects, string $path): void
    {
        $city = $base['city'];
        $seen = [];
        foreach ($city['landmarks'] ?? [] as $index => $landmark) {
            $id = $landmark['building_id'];
            $at = "$path/landmarks/$index";
            $building = $objects['building'][$id];
            if (isset($seen[$id]) || $id === $base['hq_building_id'] || $id === self::HQ) {
                throw new DraftError('duplicate', "$at/building_id", hint: "{$building['name']} steht schon in der Stadt. Zentrale und Wahrzeichen sind verschiedene Gebäude, jedes mit genau einem Eintrag. Die Kennung hq bleibt der Zentrale vorbehalten.");
            }
            if (isset($landmark['costs']) !== isset($landmark['ruin_sprite_asset_id'])) {
                throw new DraftError('ruin_incomplete', $at, hint: "{$building['name']}: ruin_sprite_asset_id und costs nur zusammen angeben. Ohne beide steht das Wahrzeichen fertig da.");
            }
            $area = self::footprint($building, $landmark['x'], $landmark['y']);
            $others = [self::centreArea($base, $objects), ...$seen, ...$city['water'] ?? [], ...$city['roads'] ?? [], ...$city['rocks'] ?? []];
            self::waterAccess($building, $area, $city['water'] ?? [], "$path/landmarks/$index");
            $blocked = array_find($others, static fn (array $other): bool => CityGrid::overlaps($area, $other));
            if ($blocked !== null) {
                throw new DraftError('overlap', $at, hint: "{$building['name']} (" . self::span($area) . ') liegt auf Wasser, einer Straße oder einem anderen Bauwerk bei ' . self::span($blocked) . '. Freie Stelle wählen.');
            }
            if (!array_any($city['districts'], static fn (array $district): bool => CityGrid::contains($district, $area))) {
                throw new DraftError('outside', $at, hint: "{$building['name']} (" . self::span($area) . ') liegt nicht ganz in einem Viertel. Verschieben oder das Viertel vergrößern.');
            }
            $seen[$id] = $area;
        }
    }

    /** Die Zentrale steht von Anfang an, also auf offenem Boden. */
    private static function centre(array $base, array $objects, string $world): void
    {
        $area = self::centreArea($base, $objects);
        $districts = array_map(static fn (array $district): array => ['isOpen' => self::isFree($district)] + $district, $base['city']['districts']);
        $ground = CityGrid::ground($area, $base['city']['water'] ?? [], $districts, $base['city']['rocks'] ?? []);
        if ($ground !== null) {
            throw new DraftError($ground['reason'], "/base/$world/hq_x", hint: 'Die Zentrale (' . self::span($area) . ') ' . self::reason($ground) . '. Sie braucht ein Viertel mit requires true.');
        }
        if (array_any($base['city']['roads'] ?? [], static fn (array $road): bool => CityGrid::overlaps($area, $road))) {
            throw new DraftError('overlap', "/base/$world/hq_x", hint: 'Unter der Zentrale (' . self::span($area) . ') liegt eine Straße. Eine von beiden verlegen.');
        }
    }

    private static function roads(array $base, array $objects, string $path): void
    {
        $roads = $base['city']['roads'] ?? [];
        $cells = array_sum(array_map(static fn (array $road): int => $road['columns'] * $road['rows'], $roads));
        if ($cells > self::MAX_ROAD_CELLS) {
            throw new DraftError('limit', "$path/roads", hint: "Die Straßen belegen $cells Felder, erlaubt sind " . self::MAX_ROAD_CELLS . '. Straßen ein oder zwei Felder breit anlegen.');
        }
        $needy = array_find(self::active($objects, 'building'), static fn (array $building): bool => $building['needs_road'] ?? false);
        if ($needy === null) {
            return;
        }
        foreach ($base['city']['districts'] as $index => $district) {
            $isReached = array_any($roads, static fn (array $road): bool => CityGrid::overlaps($district, $road) || CityGrid::touches($district, $road));
            if (self::isFree($district) && !$isReached) {
                throw new DraftError('district_without_road', "$path/districts/$index", hint: "{$district['name']} (" . self::span($district) . ") ist von Anfang an offen, hat aber keine Straße. {$needy['name']} braucht eine. In roads eine Straße durch das Viertel oder an seinen Rand legen.");
            }
        }
    }

    /** Einmalige Fundstücke müssen für alle Ruinen reichen. Ideen darf der Spieler auslassen. */
    private static function prices(array $objects, string $world): array
    {
        $supplies = self::supplies($objects, $world);
        $spent = [];
        foreach ($objects['base'][$world]['city']['landmarks'] ?? [] as $index => $landmark) {
            foreach ($landmark['costs'] ?? [] as ['resource_id' => $id, 'amount' => $amount]) {
                $spent[$id] = ($spent[$id] ?? 0) + $amount;
                if (isset($supplies[$id]) && $spent[$id] > $supplies[$id]) {
                    $lack = $spent[$id] - $supplies[$id];
                    throw new DraftError('ruin_unaffordable', "/base/$world/city/landmarks/$index/costs", hint: "Bis {$objects['building'][$landmark['building_id']]['name']} kosten die Ruinen zusammen {$spent[$id]} {$objects['resource'][$id]['name']}. Die Welt gibt einmalig nur {$supplies[$id]} her, es fehlen $lack. Kosten senken oder mehr Fundstücke in Leveln und Belohnungen verteilen.");
                }
            }
        }
        $city = $objects['base'][$world]['city'] ?? [];
        foreach ($city['districts'] ?? [] as $index => $district) {
            foreach ($district['costs'] ?? [] as ['resource_id' => $id, 'amount' => $amount]) {
                $spent[$id] = ($spent[$id] ?? 0) + $amount;
                if (isset($supplies[$id]) && $spent[$id] > $supplies[$id]) {
                    throw new DraftError('parcel_unaffordable', "/base/$world/city/districts/$index/costs", hint: "Ruinen und Kaufviertel kosten bis {$district['name']} zusammen {$spent[$id]} {$objects['resource'][$id]['name']}, die Welt gibt einmalig nur {$supplies[$id]} her. Mit einem Rohstoff bezahlen lassen, den es immer wieder gibt, oder Kosten senken.");
                }
            }
        }
        foreach (['costs', 'cost_step'] as $field) {
            foreach ($city['expansion'][$field] ?? [] as ['resource_id' => $id]) {
                if (isset($supplies[$id])) {
                    throw new DraftError('land_not_repeatable', "/base/$world/city/expansion/$field", hint: "Randstücke gibt es ohne Ende, {$objects['resource'][$id]['name']} aber nur begrenzt. Einen Rohstoff nehmen, den Missionen bei jeder Wiederholung oder Gebäude herstellen.");
                }
            }
        }
        $warnings = [];
        foreach (self::active($objects, 'blueprint') as $plan => $idea) {
            foreach ($idea['costs'] ?? [] as ['resource_id' => $id, 'amount' => $amount]) {
                if (isset($supplies[$id]) && $amount > $supplies[$id]) {
                    $warnings[] = ['code' => 'idea_unaffordable', 'path' => "/blueprint/$plan/costs", 'hint' => "{$idea['name']} kostet $amount {$objects['resource'][$id]['name']}, die Welt gibt einmalig nur {$supplies[$id]} her. So kauft niemand diese Idee."];
                }
            }
        }
        return $warnings;
    }

    private static function sameArt(array $objects): array
    {
        $warnings = [];
        foreach (self::active($objects, 'building') as $id => $building) {
            $seen = [];
            foreach ($building['levels'] as $index => $level) {
                $first = $seen[$level['sprite_asset_id']] ??= $level['level'];
                if ($first !== $level['level']) {
                    $warnings[] = ['code' => 'same_level_art', 'path' => "/building/$id/levels/$index/sprite_asset_id", 'hint' => "{$building['name']} sieht auf Stufe {$level['level']} aus wie auf Stufe $first. Ein eigenes Bild zeigt, was der Ausbau gebracht hat."];
                }
            }
        }
        return $warnings;
    }

    private static function unused(array $objects, ?array $city): array
    {
        $prices = [
            ...array_merge(...array_values(array_column(self::active($objects, 'building'), 'levels'))),
            ...array_values(self::active($objects, 'item')),
            ...array_values(self::active($objects, 'blueprint')),
            ...$city['landmarks'] ?? [],
            ...$city['districts'] ?? [],
            ['costs' => $city['expansion']['costs'] ?? []],
            ['costs' => $city['expansion']['cost_step'] ?? []],
        ];
        $wanted = array_column(array_merge(...array_column($prices, 'costs')), null, 'resource_id');
        $warnings = [];
        foreach (array_diff_key(self::active($objects, 'resource'), $wanted) as $id => $resource) {
            $warnings[] = ['code' => 'unused_resource', 'path' => "/resource/$id", 'hint' => "Mit {$resource['name']} lässt sich nichts bezahlen. In den Kosten eines Gebäudes, Dings, Bauplans oder einer Ruine verwenden oder weglassen."];
        }
        return $warnings;
    }

    /** Ersetzte Objekte liefert der Server dem Spiel nicht mehr aus. */
    private static function active(array $objects, string $kind): array
    {
        return array_filter($objects[$kind] ?? [], static fn (array $row): bool => !isset($row[StoryCanon::DEPRECATED]));
    }

    private static function centreArea(array $base, array $objects): array
    {
        return self::footprint($objects['building'][$base['hq_building_id']], $base['hq_x'], $base['hq_y']);
    }

    private static function isFree(array $district): bool
    {
        return $district['requires'] === true && !isset($district['costs']);
    }

    /** Halber Satz zu einem Ergebnis von `CityGrid::ground`. */
    public static function reason(array $ground): string
    {
        return "steht bei Spalte {$ground['x']}, Zeile {$ground['y']} " . match ($ground['reason']) {
            'water' => 'im Wasser',
            'rock' => 'auf Felsen',
            'outside' => 'außerhalb aller Viertel',
            default => "im Viertel {$ground['district']}, das noch geschlossen ist",
        };
    }

    private static function span(array $area): string
    {
        $columns = $area['columns'] === 1 ? "Spalte {$area['x']}" : "Spalten {$area['x']} bis " . ($area['x'] + $area['columns'] - 1);
        $rows = $area['rows'] === 1 ? "Zeile {$area['y']}" : "Zeilen {$area['y']} bis " . ($area['y'] + $area['rows'] - 1);

        return "$columns, $rows";
    }
}
