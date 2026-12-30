<?php

declare(strict_types=1);

namespace App\Authoring;

use Throwable;

/**
 * Erreichbarkeit einer Basiswelt (ADR-041). Zuerst markiert ein Fixpunkt vom leeren Stand aus alles, was sich
 * irgendwann erreichen lässt, ohne Mengen zu zählen. Danach spielt `required_path` als zweiter Nachweis mit
 * garantierten Mindestbeträgen, Lager, Restzeiten und Raster durch, wie `economy.rules.ts`, `production.rules.ts`
 * und `reward.rules.ts` im Browser rechnen. In einer Stadt gelten zusätzlich Viertel, Straßen der Welt, Bewohner
 * und Freude wie in `city.rules.ts`. Spielercode läuft dabei nie.
 *
 * Fakten heißen `mission:id`, `area:id`, `blueprint:id`, `level:gebäude:stufe`, `resource:id` und `item:id`.
 */
final class ProgressionValidator
{
    public const MAX = 9007199254740991;
    private const LOW_JOY_PERCENT = 85;
    private const DEFAULT_STORAGE_CYCLES = 10;
    private const FIXED_SOURCE = '@fixed';

    private array $progression;
    private array $base;
    private string $hq;
    private string $root;
    /** @var array<string, array> */
    private array $missions = [];
    /** @var array<string, array> */
    private array $areas = [];
    /** @var array<string, array{0: true|array, 1: string}> */
    private array $missionRules = [];
    /** @var array<string, array{0: true|array, 1: string}> */
    private array $areaRules = [];
    /** @var array<string, string> Mission → vorige Mission nach Kartenreihenfolge */
    private array $predecessor = [];
    /** @var array<string, array<int, string>> Gebäude → Stufe → Bauplan */
    private array $plans = [];
    /** @var array<string, array> Käuflicher Bauplan → Definition */
    private array $ideas = [];
    private ?array $city;
    /** @var array<string, array> Gebäude → Wahrzeichen, dazu `district` */
    private array $landmarks = [];
    /** @var array<string, list<array{resource_id: string, amount: int}>> Ding, das sich flicken lässt → Kosten */
    private array $repairs = [];
    /** @var array<string, int> */
    private array $maxCapacity = [];
    private array $warnings = [];
    /** @var array<string, array<int, list<array>>> Mission → Pakete, unter 1 die des ersten Abschlusses */
    private array $yields = [];

    // Zustand des Nachweises
    private int $now = 0;
    private array $stock = [];
    private array $items = [];
    private array $owned = [];
    private array $done = [];
    /** @var array<string, array{building: string, level: int, x: int, y: int}> */
    private array $placed = [];
    /** @var array<string, array{last: int, rest: int, ready: int, resource: ?string, recipe: ?string}> Gebäudelager */
    private array $production = [];

    private function __construct(private readonly array $objects, private readonly string $world, array $maps, array $overview)
    {
        $this->progression = $objects['progression'][$world];
        $this->base = $objects['base'][$world];
        $this->hq = $this->base['hq_building_id'];
        $this->root = "/progression/$world";
        foreach ($objects['mission'] ?? [] as $id => $mission) {
            if (!isset($mission[StoryCanon::DEPRECATED])) {
                $this->missions[$id] = $mission;
            }
        }
        foreach ($maps as $id => $map) {
            if (!isset($map[StoryCanon::DEPRECATED])) {
                $this->areas[$id] = $map;
            }
        }
        foreach ($objects['blueprint'] ?? [] as $id => $plan) {
            if (isset($plan[StoryCanon::DEPRECATED])) {
                continue;
            }
            $this->plans[$plan['building_id']][$plan['level'] ?? 1] = (string) $id;
            if (isset($plan['costs'])) {
                $this->ideas[$id] = $plan;
            }
        }
        $this->city = $this->base['city'] ?? null;
        foreach ($this->city['landmarks'] ?? [] as $index => $landmark) {
            $area = CityRules::footprint($objects['building'][$landmark['building_id']], $landmark['x'], $landmark['y']);
            $district = array_find_key($this->city['districts'], static fn (array $other): bool => CityGrid::contains($other, $area));
            $this->landmarks[$landmark['building_id']] = ['path' => "/base/$world/city/landmarks/$index", 'area' => $area, 'district' => $district] + $landmark;
        }
        foreach ($objects['item'] ?? [] as $id => $item) {
            if (isset($item['costs']) && !isset($item[StoryCanon::DEPRECATED])) {
                $this->repairs[$id] = $item['costs'];
            }
        }
        foreach (StoryCanon::order($overview, $maps, $this->missions)['edges'] as $edge) {
            $this->predecessor[$edge['to']] = $edge['from'];
        }
    }

    /**
     * Wirft beim ersten Blocker. `$legacy` nennt die Missionen eines Ausgangsrelease ohne Basis: Profile, die sie
     * schon gespielt haben, erhalten keinen Erstbonus mehr und brauchen deshalb einen einmaligen Übergang.
     *
     * @param array<string, array<string, array>> $objects Definitionen nach Art und ID
     * @param array<string, array> $maps Gebiete nach ID, eingebettete bereits durch eigene ersetzt
     * @param list<string> $legacy
     * @return array{warnings: list<array>, reach: array<string, int>}
     */
    public static function check(array $objects, string $world, array $maps, array $overview, bool $full, array $legacy = []): array
    {
        if (!isset($objects['world'][$world]['base_id'])) {
            return ['warnings' => [], 'reach' => []];
        }
        $check = new self($objects, $world, $maps, $overview);
        $single = WorldTypeRules::type($objects['world'][$world]) === WorldTypeRules::SINGLE_GAME;
        foreach ($check->progression['required_path'] as $index => $step) {
            if (isset($step['match']) && !$single) {
                throw new DraftError('wrong_world_type', "/progression/$world/required_path/$index/match", hint: 'Nur Single-Game-Welten können reguläre Partien im Stadtnachweis verwenden.');
            }
        }
        $check->conditions();
        $check->capacities();
        $reach = $check->reachability();
        $check->transitions($legacy);
        if ($full) {
            $check->prove(false);
            if ($check->progression['transitions'] ?? []) {
                $check->prove(true);
            }
            $check->scarcity();
        }
        return ['warnings' => $check->warnings, 'reach' => $reach];
    }

    /**
     * Basisvertrag eines fertigen Pakets für Community-Releases: Version 2, Basis, Fortschritt und bestandener
     * Nachweis. Pakete ohne diesen Vertrag (auch v1) bleiben privat nutzbar.
     *
     * @param array<string, array{kind: string, id: string, definition: array}> $snapshot
     */
    public static function contract(array $snapshot, string $world): void
    {
        [$definitions, $maps, $overview] = self::parts($snapshot, $world);
        $root = $definitions['world'][$world] ?? [];
        if (($root['schema_version'] ?? 1) < 2 || !isset($root['base_id'], $definitions['base'][$world], $definitions['progression'][$world])) {
            throw new DraftError('missing_base_contract', '/package_id', hint: 'Community-Welten brauchen ab jetzt eine Basis mit nachgewiesenem Fortschritt. Welt mit upgrade_world, base und progression ergänzen oder privat lassen.');
        }
        try {
            self::check($definitions, $world, $maps, $overview, true);
        } catch (DraftError $error) {
            throw new DraftError('missing_base_contract', '/package_id', hint: "Fortschrittsnachweis scheitert: {$error->getMessage()} an {$error->path}.");
        } catch (Throwable) {
            // Pakete aus der Zeit vor dieser Prüfung haben ihre Bezüge nie gegen den Nachweis geprüft.
            throw new DraftError('missing_base_contract', '/package_id', hint: 'Das Paket lässt sich nicht nachrechnen. Neu prüfen und veröffentlichen.');
        }
    }

    /**
     * Was jedes neue Release zur gemeinsamen Stadt beitragen muss: eine Stadt mit legendärem Gebäude, dessen
     * Ausbaustufen die Kapitel der Welt eins zu eins abbilden. Gehört bewusst nicht in `check()` oder
     * `contract()`: Schon veröffentlichte Releases bleiben spielbar.
     *
     * @param array<string, array{kind: string, id: string, definition: array}> $snapshot
     */
    public static function release(array $snapshot, string $world): void
    {
        [$definitions, $maps, $overview] = self::parts($snapshot, $world);
        if (!isset($definitions['world'][$world]['base_id'], $definitions['base'][$world]['city'])) {
            throw new DraftError('missing_city', "/base/$world/city", hint: 'Jedes neue Release gehört zur gemeinsamen Stadt: eine Basis mit city anlegen (Viertel, Straßen, Ruinen).');
        }
        $legendary = array_filter(
            $definitions['building'] ?? [],
            static fn (array $building): bool => !isset($building[StoryCanon::DEPRECATED]) && ($building['legendary'] ?? false),
        );
        if ($legendary === []) {
            throw new DraftError('missing_legendary', "/base/$world", hint: 'Jedes neue Release braucht genau ein legendäres Gebäude: ein Gebäude mit legendary, max_count 1 und geschenktem Grundbau.');
        }
        $id = array_key_first($legendary);
        $building = $legendary[$id];

        // Letzte Hauptmission je Kapitel → Name des Kapitels, in Kapitelreihenfolge.
        $open = [];
        foreach ($overview['stages'] ?? [] as $stage) {
            $map = $maps[$stage['map_id']] ?? [StoryCanon::DEPRECATED => true];
            if (isset($map[StoryCanon::DEPRECATED])) {
                continue;
            }
            $last = null;
            foreach ($map['nodes'] ?? [] as $node) {
                $mission = $definitions['mission'][$node['episode_ref'] ?? ''] ?? null;
                if ($mission !== null && !isset($mission[StoryCanon::DEPRECATED]) && !($mission['optional'] ?? false)) {
                    $last = $node['episode_ref'];
                }
            }
            if ($last !== null) {
                $open[$last] = $stage['name'] ?? $map['name'] ?? $stage['map_id'];
            }
        }
        // Ohne Kapitel gibt es keinen Takt für die Stufen, der Grundbau genügt.
        if ($open === []) {
            return;
        }
        foreach (array_slice($building['levels'], 1, preserve_keys: true) as $index => $level) {
            $mission = self::completedMission($level['requires'] ?? null);
            if ($mission === null || !isset($open[$mission])) {
                throw new DraftError('legendary_chapter', "/building/$id/levels/$index/requires", hint: 'Je Kapitel genau eine Ausbaustufe: requires nennt mit mission_completed die letzte Hauptmission eines Kapitels, das noch keine Stufe hat. Offen: ' . self::chapters($open));
            }
            unset($open[$mission]);
        }
        if ($open !== []) {
            throw new DraftError('legendary_chapter', "/building/$id/levels", hint: "{$building['name']} braucht für jedes Kapitel eine Ausbaustufe. Es fehlen: " . self::chapters($open));
        }
    }

    /** @param array<string, string> $chapters Mission → Kapitelname */
    private static function chapters(array $chapters): string
    {
        $lines = [];
        foreach ($chapters as $mission => $name) {
            $lines[] = "$name (mission_completed $mission)";
        }
        return implode(', ', $lines) . '.';
    }

    /** Wie `completedMissionOf` im Browser: die erste verlangte Mission, auch innerhalb von `all`. */
    private static function completedMission(mixed $requires): ?string
    {
        if (!is_array($requires)) {
            return null;
        }
        if (isset($requires['mission_completed'])) {
            return (string) $requires['mission_completed'];
        }
        foreach ($requires['all'] ?? [] as $part) {
            $mission = self::completedMission($part);
            if ($mission !== null) {
                return $mission;
            }
        }
        return null;
    }

    /** @return array{0: array<string, array<string, array>>, 1: array<string, array>, 2: array} Definitionen, Karten, Kapitel */
    private static function parts(array $snapshot, string $world): array
    {
        $definitions = [];
        foreach ($snapshot as $object) {
            $definitions[$object['kind']][$object['id']] = $object['definition'];
        }
        $root = $definitions['world'][$world] ?? [];
        $maps = array_column($root['maps'] ?? [], null, 'id');
        foreach ($definitions['area'] ?? [] as $id => $map) {
            $maps[$id] = $map;
        }
        return [$definitions, $maps, $definitions['arc_overview'][$world] ?? $root['arc_overview'] ?? []];
    }

    /** Jedes Gebiet und jede Mission genau einmal, Stufen in Bedingungen müssen existieren. */
    private function conditions(): void
    {
        foreach (['areas' => ['area_id', $this->areas], 'missions' => ['episode_id', $this->missions]] as $list => [$field, $expected]) {
            $seen = [];
            foreach ($this->progression[$list] as $index => $entry) {
                $id = $entry[$field];
                $path = "$this->root/$list/$index";
                if (isset($seen[$id])) {
                    throw new DraftError('duplicate', "$path/$field", hint: 'Jedes Gebiet und jede Mission genau einmal mit einer Bedingung nennen.');
                }
                $seen[$id] = true;
                if (!isset($expected[$id])) {
                    throw new DraftError('deprecated_reference', "$path/$field", hint: 'Das Ziel ist ersetzt. Eintrag entfernen oder auf den Nachfolger umstellen.');
                }
                if ($entry['requires'] !== true) {
                    $this->levels($entry['requires'], "$path/requires");
                }
                if ($list === 'areas') {
                    $this->areaRules[$id] = [$entry['requires'], "$path/requires"];
                } else {
                    $this->missionRules[$id] = [$entry['requires'], "$path/requires"];
                }
            }
            foreach (array_keys($expected) as $id) {
                if (!isset($seen[$id])) {
                    $label = $list === 'areas' ? "Gebiet $id" : "Mission $id";
                    throw new DraftError('missing_condition', "$this->root/$list", hint: "$label hat keine Bedingung. Eintrag mit requires ergänzen, für den Start true.");
                }
            }
        }
        foreach ($this->missions as $id => $mission) {
            if (!isset($this->areas[$mission['active_map_id']])) {
                throw new DraftError('deprecated_reference', "/mission/$id/active_map_id", hint: 'Das Gebiet ist ersetzt. Mission in ein offenes Gebiet verlegen.');
            }
        }
        foreach ($this->objects['building'] ?? [] as $id => $building) {
            foreach ($building['levels'] as $index => $level) {
                if (isset($level['requires'])) {
                    $this->levels($level['requires'], "/building/$id/levels/$index/requires");
                }
            }
        }
        foreach ($this->ideas as $id => $idea) {
            $this->levels($idea['requires'] ?? [], "/blueprint/$id/requires");
        }
        foreach ($this->city['districts'] ?? [] as $index => $district) {
            if ($district['requires'] !== true) {
                $this->levels($district['requires'], "/base/$this->world/city/districts/$index/requires");
            }
        }
        foreach ($this->city['landmarks'] ?? [] as $index => $landmark) {
            $this->levels($landmark['requires'] ?? [], "/base/$this->world/city/landmarks/$index/requires");
        }
    }

    private function levels(array $condition, string $path): void
    {
        foreach (['all', 'any'] as $group) {
            foreach ($condition[$group] ?? [] as $index => $child) {
                $this->levels($child, "$path/$group/$index");
            }
        }
        if (isset($condition['base_level_at_least'])) {
            $count = count($this->objects['building'][$this->hq]['levels']);
            if ($condition['base_level_at_least'] > $count) {
                throw new DraftError('unreachable_level', "$path/base_level_at_least", hint: "Die Zentrale hat $count Stufen.");
            }
        }
        if (isset($condition['building_level_at_least'])) {
            ['building_id' => $building, 'level' => $level] = $condition['building_level_at_least'];
            $count = count($this->objects['building'][$building]['levels']);
            if ($level > $count) {
                throw new DraftError('unreachable_level', "$path/building_level_at_least/level", hint: "$building hat $count Stufen.");
            }
        }
    }

    /** Unmögliche Summen und ein Startbestand über dem Lager blockieren unabhängig vom Nachweis. */
    private function capacities(): void
    {
        foreach ($this->objects['resource'] ?? [] as $id => $resource) {
            $this->maxCapacity[$id] = $resource['capacity'];
        }
        $endless = [];
        foreach ($this->objects['building'] ?? [] as $id => $building) {
            $best = [];
            foreach ($building['levels'] as $level) {
                foreach ($level['storage_bonus'] ?? [] as $bonus) {
                    $best[$bonus['resource_id']] = max($best[$bonus['resource_id']] ?? 0, $bonus['amount']);
                }
            }
            foreach ($best as $resource => $amount) {
                if ($building['max_count'] === null) {
                    $endless[$resource] = true;
                    continue;
                }
                if ($building['max_count'] > intdiv(self::MAX, $amount)) {
                    throw new DraftError('overflow', "/building/$id/max_count", hint: 'Lagerbonus mal Höchstzahl übersteigt 9007199254740991. Werte verkleinern.');
                }
                $this->maxCapacity[$resource] = $this->sum($this->maxCapacity[$resource], $amount * $building['max_count'], "/building/$id/levels");
            }
        }
        foreach (array_keys($endless) as $resource) {
            $this->maxCapacity[$resource] = self::MAX;
        }
        $prices = [];
        foreach ($this->city['districts'] ?? [] as $index => $district) {
            $prices["/base/$this->world/city/districts/$index/costs"] = $district['costs'] ?? [];
        }
        $expansion = $this->city['expansion'] ?? null;
        if ($expansion !== null) {
            // Der höchste Preis eines Randstücks muss ins größte Lager passen.
            $highest = array_column($expansion['costs'], 'amount', 'resource_id');
            foreach ($expansion['cost_step'] ?? [] as ['resource_id' => $id, 'amount' => $amount]) {
                $highest[$id] = ($highest[$id] ?? 0) + $amount * ($expansion['max_steps'] ?? 0);
            }
            $prices["/base/$this->world/city/expansion/costs"] = array_map(
                static fn (string|int $id, int|float $amount): array => ['resource_id' => (string) $id, 'amount' => $amount],
                array_keys($highest),
                array_values($highest),
            );
        }
        foreach ($this->objects['building'] ?? [] as $id => $building) {
            foreach ($building['levels'] as $index => $level) {
                $prices["/building/$id/levels/$index/costs"] = $level['costs'];
            }
        }
        foreach ($this->repairs as $id => $costs) {
            $prices["/item/$id/costs"] = $costs;
        }
        foreach ($this->ideas as $id => $idea) {
            $prices["/blueprint/$id/costs"] = $idea['costs'];
        }
        foreach ($this->landmarks as $landmark) {
            $prices["{$landmark['path']}/costs"] = $landmark['costs'] ?? [];
        }
        foreach ($prices as $path => $costs) {
            foreach ($costs as $cost) {
                $limit = $this->maxCapacity[$cost['resource_id']];
                if ($cost['amount'] > $limit) {
                    throw new DraftError('exceeds_capacity', $path, hint: "{$cost['amount']} {$this->name($cost['resource_id'], 'resource')} übersteigen das größtmögliche Lager von $limit. Kosten senken oder storage_bonus erhöhen.");
                }
            }
        }
        $start = $this->objects['building'][$this->hq]['levels'][0]['storage_bonus'] ?? [];
        foreach ($this->base['starting_resources'] as $index => $material) {
            $capacity = $this->objects['resource'][$material['resource_id']]['capacity'];
            foreach ($start as $bonus) {
                $capacity += $bonus['resource_id'] === $material['resource_id'] ? $bonus['amount'] : 0;
            }
            if ($material['amount'] > $capacity) {
                throw new DraftError('invalid_storage', "/base/$this->world/starting_resources/$index", hint: "Startbestand {$material['amount']} passt nicht in das Startlager von $capacity.");
            }
        }
    }

    /** @return array<string, int> Runde, in der eine Mission oder ein Gebiet erreichbar wurde */
    private function reachability(): array
    {
        $free = $this->fixpoint(false);
        $ordered = $this->fixpoint(true);
        $facts = [];
        foreach ($this->areaRules as $id => [, $path]) {
            $facts["area:$id"] = $path;
        }
        foreach ($this->missionRules as $id => [, $path]) {
            $facts["mission:$id"] = $path;
        }
        foreach ($facts as $fact => $path) {
            if (!isset($free[$fact])) {
                throw $this->explain($fact, $free);
            }
            if (!isset($ordered[$fact])) {
                throw $this->orderBlock($free, $ordered);
            }
        }
        foreach ($this->objects['building'][$this->hq]['levels'] as $index => $_) {
            $fact = "level:$this->hq:" . ($index + 1);
            if (!isset($free[$fact])) {
                throw $this->explain($fact, $free);
            }
        }
        foreach ($this->repairs as $id => $_) {
            if (!isset($free["item:$id"])) {
                throw $this->explain("item:$id", $free);
            }
        }
        foreach ($this->objects['building'] ?? [] as $id => $building) {
            foreach ($building['levels'] as $index => $_) {
                $fact = "level:$id:" . ($index + 1);
                if (!isset($free[$fact])) {
                    $error = $this->explain($fact, $free);
                    $this->warnings[] = ['code' => 'unreachable_level', 'path' => "/building/$id/levels/$index", 'hint' => $error->hint];
                    break;
                }
            }
        }
        foreach ($this->ideas as $id => $_) {
            if (!isset($free["blueprint:$id"])) {
                $this->warnings[] = ['code' => 'unreachable_idea', 'path' => "/blueprint/$id", 'hint' => $this->explain("blueprint:$id", $free)->hint];
            }
        }
        foreach ($this->city['districts'] ?? [] as $index => $district) {
            $unmet = $this->unmet($district['requires'], $free) ?? $this->unpaid($district['costs'] ?? [], $free);
            if ($unmet !== null) {
                $this->warnings[] = ['code' => 'unreachable_district', 'path' => "/base/$this->world/city/districts/$index/requires", 'hint' => "{$district['name']} öffnet sich nie. {$this->explain($unmet, $free)->hint}"];
            }
        }
        $reach = [];
        foreach ($ordered as $fact => $round) {
            [$kind, $id] = explode(':', $fact, 2);
            if ($kind === 'mission' || $kind === 'area') {
                $reach[$fact] = $round;
            }
        }
        return $reach;
    }

    /** Erste Mission, die nach ihrer Bedingung offen wäre und nur an der Reihenfolge der Kartenknoten scheitert. */
    private function orderBlock(array $free, array $ordered): DraftError
    {
        foreach ($this->missionRules as $id => [$condition, $path]) {
            $previous = $this->predecessor[$id] ?? null;
            if ($previous !== null && isset($free["mission:$id"]) && !isset($ordered["mission:$id"]) && !isset($ordered["mission:$previous"])
                && isset($ordered['area:' . $this->missions[$id]['active_map_id']]) && $this->holds($condition, $ordered)) {
                return new DraftError('map_order_blocks', $path, hint: "Die Karte verlangt vor Mission $id die Mission $previous, die Bedingung nicht. requires um mission_completed $previous ergänzen oder die Knoten umordnen.");
            }
        }
        return new DraftError('map_order_blocks', "$this->root/missions", hint: 'Die Kartenreihenfolge sperrt mehr als die Bedingungen. Reihenfolge der Knoten an requires angleichen.');
    }

    /** @return array<string, int> Fakt → Runde */
    private function fixpoint(bool $withOrder): array
    {
        $reached = ["level:$this->hq:1" => 0];
        foreach ($this->base['starting_blueprint_ids'] as $plan) {
            $reached["blueprint:$plan"] = 0;
        }
        foreach ($this->base['starting_resources'] as $material) {
            $reached["resource:{$material['resource_id']}"] = 0;
        }
        // Eine frei wiederholbare Partie ist von Anfang an erreichbar, ohne Mission.
        foreach (WorldTypeRules::packages($this->objects, $this->world) as $package) {
            foreach ($package['blueprint_ids'] ?? [] as $plan) {
                $reached["blueprint:$plan"] = 0;
            }
            foreach ($package['items'] ?? [] as $item) {
                $reached["item:{$item['item_id']}"] = 0;
            }
            foreach ($package['resources'] ?? [] as $material) {
                if ($this->maxCapacity[$material['resource_id']] > 0) {
                    $reached["resource:{$material['resource_id']}"] = 0;
                }
            }
        }
        $round = 0;
        do {
            $round++;
            $before = count($reached);
            foreach ($this->areaRules as $id => [$condition]) {
                if (!isset($reached["area:$id"]) && $this->holds($condition, $reached)) {
                    $reached["area:$id"] = $round;
                }
            }
            foreach ($this->missionRules as $id => [$condition]) {
                $previous = $this->predecessor[$id] ?? null;
                if (isset($reached["mission:$id"]) || !isset($reached['area:' . $this->missions[$id]['active_map_id']])
                    || !$this->holds($condition, $reached)
                    || ($withOrder && $previous !== null && !isset($reached["mission:$previous"]))) {
                    continue;
                }
                $reached["mission:$id"] = $round;
                foreach ([...$this->packages($id, true), ...$this->packages($id, false)] as $package) {
                    foreach ($package['blueprint_ids'] ?? [] as $plan) {
                        $reached["blueprint:$plan"] ??= $round;
                    }
                    foreach ($package['items'] ?? [] as $item) {
                        $reached["item:{$item['item_id']}"] ??= $round;
                    }
                    foreach ($package['resources'] ?? [] as $material) {
                        if ($this->maxCapacity[$material['resource_id']] > 0) {
                            $reached["resource:{$material['resource_id']}"] ??= $round;
                        }
                    }
                }
            }
            foreach ($this->ideas as $id => $idea) {
                if ($this->unmet($idea['requires'] ?? true, $reached) === null && $this->unpaid($idea['costs'], $reached) === null) {
                    $reached["blueprint:$id"] ??= $round;
                }
            }
            foreach ($this->objects['building'] ?? [] as $id => $building) {
                foreach ($building['levels'] as $index => $level) {
                    $fact = "level:$id:" . ($index + 1);
                    if (isset($reached[$fact])) {
                        continue;
                    }
                    if (($index === 0 ? $id === $this->hq : !isset($reached["level:$id:$index"])) || $this->locked((string) $id, $index + 1, $reached) !== null) {
                        break;
                    }
                    $reached[$fact] = $round;
                    foreach (self::made($level) as $made) {
                        if ($this->maxCapacity[$made] > 0) {
                            $reached["resource:$made"] ??= $round;
                        }
                    }
                }
            }
            foreach ($this->repairs as $id => $costs) {
                if ($this->unpaid($costs, $reached) === null) {
                    $reached["item:$id"] ??= $round;
                }
            }
        } while (count($reached) > $before);
        return $reached;
    }

    /** Erste unerfüllte Voraussetzung einer Stufe, ohne die Stufe davor. Ein Wahrzeichen entsteht mit seinem Viertel. */
    private function locked(string $building, int $number, array $reached): ?string
    {
        if ($number === 1 && isset($this->landmarks[$building])) {
            $landmark = $this->landmarks[$building];

            $district = $this->city['districts'][$landmark['district']];

            return $this->unmet($district['requires'], $reached)
                ?? $this->unmet($landmark['requires'] ?? true, $reached)
                ?? $this->unpaid($district['costs'] ?? [], $reached)
                ?? $this->unpaid($landmark['costs'] ?? [], $reached);
        }
        $level = $this->objects['building'][$building]['levels'][$number - 1];
        $plan = array_find($this->plansFor($building, $number), static fn (string $id): bool => !isset($reached["blueprint:$id"]));
        if ($plan !== null) {
            return "blueprint:$plan";
        }
        return $this->unmet($level['requires'] ?? true, $reached) ?? $this->unpaid($level['costs'], $reached);
    }

    /**
     * Wie `missingPlan` in `economy.rules.ts`: Der Plan der ersten Stufe gilt für jeden Ausbau mit, auch bei der Zentrale.
     *
     * @return list<string>
     */
    private function plansFor(string $building, int $number): array
    {
        $plans = $this->plans[$building] ?? [];

        return array_values(array_intersect_key($plans, [1 => true, $number => true]));
    }

    /** @return list<string> Rohstoffe, die eine Stufe herstellt */
    private static function made(array $level): array
    {
        return array_column([...isset($level['production']) ? [$level['production']] : [], ...$level['recipes'] ?? []], 'resource_id');
    }

    /** Erster Rohstoff der Kosten, den es noch nicht gibt. */
    private function unpaid(array $costs, array $reached): ?string
    {
        foreach ($costs as $cost) {
            if (!isset($reached["resource:{$cost['resource_id']}"])) {
                return "resource:{$cost['resource_id']}";
            }
        }
        return null;
    }

    private function holds(true|array $condition, array $reached): bool
    {
        if ($condition === true) {
            return true;
        }
        return match (true) {
            isset($condition['all']) => array_reduce($condition['all'], fn (bool $carry, array $child) => $carry && $this->holds($child, $reached), true),
            isset($condition['any']) => array_reduce($condition['any'], fn (bool $carry, array $child) => $carry || $this->holds($child, $reached), false),
            default => isset($reached[$this->leaf($condition)]),
        };
    }

    private function leaf(array $condition): string
    {
        return match (true) {
            isset($condition['mission_completed']) => "mission:{$condition['mission_completed']}",
            isset($condition['blueprint_owned']) => "blueprint:{$condition['blueprint_owned']}",
            isset($condition['item_owned']) => "item:{$condition['item_owned']}",
            isset($condition['base_level_at_least']) => "level:$this->hq:{$condition['base_level_at_least']}",
            default => "level:{$condition['building_level_at_least']['building_id']}:{$condition['building_level_at_least']['level']}",
        };
    }

    /** Erste unerfüllte Voraussetzung eines Fakts oder ein Satz, warum es keine gibt. */
    private function missing(string $fact, array $reached): string
    {
        [$kind, $id] = explode(':', $fact, 2);
        $first = function (true|array $condition) use ($reached): ?string {
            return $this->unmet($condition, $reached);
        };
        switch ($kind) {
            case 'area':
                return $first($this->areaRules[$id][0]) ?? '!Die Bedingung ist erfüllbar.';
            case 'mission':
                $area = $this->missions[$id]['active_map_id'];
                if (!isset($reached["area:$area"])) {
                    return "area:$area";
                }
                return $first($this->missionRules[$id][0]) ?? '!Die Bedingung ist erfüllbar.';
            case 'blueprint':
                if (isset($this->ideas[$id])) {
                    return $first($this->ideas[$id]['requires'] ?? true) ?? $this->unpaid($this->ideas[$id]['costs'], $reached) ?? '!Die Idee ist erreichbar.';
                }
                foreach ($this->missionRules as $mission => $_) {
                    foreach ([...$this->packages($mission, true), ...$this->packages($mission, false)] as $package) {
                        if (in_array($id, $package['blueprint_ids'] ?? [], true)) {
                            return "mission:$mission";
                        }
                    }
                }
                return '!Kein garantiertes Paket vergibt den Plan. In base.starting_blueprint_ids oder first_clear_reward_ids einer erreichbaren Mission aufnehmen.';
            case 'item':
                if (isset($this->repairs[$id])) {
                    return $this->unpaid($this->repairs[$id], $reached) ?? '!Das Ding lässt sich flicken.';
                }
                foreach ($this->missionRules as $mission => $_) {
                    foreach ([...$this->packages($mission, true), ...$this->packages($mission, false)] as $package) {
                        if (in_array($id, array_column($package['items'] ?? [], 'item_id'), true)) {
                            return "mission:$mission";
                        }
                    }
                }
                return '!Kein garantiertes Paket vergibt das Ding, und flicken lässt es sich nicht. costs angeben oder es in ein Paket einer erreichbaren Mission aufnehmen.';
            case 'resource':
                foreach ($this->missionRules as $mission => $_) {
                    foreach ([...$this->packages($mission, true), ...$this->packages($mission, false)] as $package) {
                        foreach ($package['resources'] ?? [] as $material) {
                            if ($material['resource_id'] === $id) {
                                return "mission:$mission";
                            }
                        }
                    }
                }
                foreach ($this->objects['building'] ?? [] as $building => $row) {
                    foreach ($row['levels'] as $index => $level) {
                        if (in_array($id, self::made($level), true)) {
                            return "level:$building:" . ($index + 1);
                        }
                    }
                }
                return '!Keine Mission und kein Gebäude liefert die Ressource. Startbestand, ein Paket, ein Kletterlevel oder ein Rezept vorsehen.';
            default:
                [$building, $number] = explode(':', $id);
                $number = (int) $number;
                if (!isset($this->objects['building'][$building]['levels'][$number - 1])) {
                    return '!Diese Stufe gibt es nicht.';
                }
                if ($number > 1 && !isset($reached["level:$building:" . ($number - 1)])) {
                    return "level:$building:" . ($number - 1);
                }
                if ($number === 1 && $building === $this->hq) {
                    return '!Die Zentrale steht von Anfang an.';
                }
                return $this->locked($building, $number, $reached) ?? '!Die Stufe ist erreichbar.';
        }
    }

    private function unmet(true|array $condition, array $reached): ?string
    {
        if ($condition === true || $this->holds($condition, $reached)) {
            return null;
        }
        foreach ($condition['all'] ?? $condition['any'] ?? [] as $child) {
            $found = $this->unmet($child, $reached);
            if ($found !== null) {
                return $found;
            }
        }
        return $this->leaf($condition);
    }

    /** Folgt der ersten unerfüllten Voraussetzung bis zu einem Grund oder zurück zum Ausgangspunkt (Zyklus). */
    private function explain(string $fact, array $reached): DraftError
    {
        $chain = [$fact];
        $current = $fact;
        while (true) {
            $next = $this->missing($current, $reached);
            if (str_starts_with($next, '!')) {
                return new DraftError('unreachable_' . explode(':', $fact)[0], $this->pathOf($fact), hint: implode(' → ', array_map($this->label(...), $chain)) . ': ' . substr($next, 1));
            }
            $loop = array_search($next, $chain, true);
            if ($loop !== false) {
                $cycle = [...array_slice($chain, $loop), $next];
                // Der Pfad zeigt auf die Bedingung im Kreis, dort liegt die Abhilfe, nicht beim gesperrten Folgeeintrag.
                $at = array_find($cycle, static fn (string $item): bool => !in_array(explode(':', $item)[0], ['blueprint', 'resource', 'item'], true)) ?? $fact;
                return new DraftError('prerequisite_cycle', $this->pathOf($at), hint: implode(' → ', array_map($this->label(...), $cycle)) . '. ' . $this->remedy($cycle));
            }
            $chain[] = $current = $next;
        }
    }

    private function remedy(array $cycle): string
    {
        foreach ($cycle as $fact) {
            [$kind, $id] = explode(':', $fact, 2);
            if ($kind === 'blueprint') {
                return "Bauplan $id früher vergeben, etwa in base.starting_blueprint_ids oder in einer Mission ohne diese Voraussetzung.";
            }
            if ($kind === 'resource') {
                return "Für $id Startbestand oder eine frühere Quelle vorsehen.";
            }
            if ($kind === 'item') {
                return "Ding $id früher vergeben, etwa in einer Mission ohne diese Voraussetzung.";
            }
        }
        return 'Den Kreis lösen, etwa die erste Mission mit requires true starten lassen.';
    }

    private function label(string $fact): string
    {
        [$kind, $id] = explode(':', $fact, 2);
        if ($kind === 'level') {
            [$building, $number] = explode(':', $id);
            return "Gebäude $building Stufe $number";
        }
        return match ($kind) {
            'mission' => "Mission $id",
            'area' => "Gebiet $id",
            'blueprint' => "Bauplan $id",
            'item' => "Ding $id",
            default => "Ressource $id",
        };
    }

    private function pathOf(string $fact): string
    {
        [$kind, $id] = explode(':', $fact, 2);
        if ($kind === 'level') {
            [$building, $number] = explode(':', $id);
            return "/building/$building/levels/" . ((int) $number - 1);
        }
        return match ($kind) {
            'mission' => $this->missionRules[$id][1],
            'area' => $this->areaRules[$id][1],
            default => "/$kind/$id",
        };
    }

    /** @return list<array> Garantierte Pakete. Der Fixpunkt fragt in jeder Runde danach. */
    private function packages(string $mission, bool $first): array
    {
        return $this->yields[$mission][(int) $first] ??= MissionYield::packages($this->missions[$mission], $this->objects, $first);
    }

    /**
     * Ein Profil, das eine alte Mission schon gespielt hat, bekommt ihren Erstbonus nie. Der Übergang ersetzt
     * ihn einmalig und muss mindestens dieselben Baupläne vergeben, denn Pläne öffnen den Weg.
     *
     * @param list<string> $legacy
     */
    private function transitions(array $legacy): void
    {
        $given = [];
        foreach ($this->progression['transitions'] ?? [] as $index => $transition) {
            $id = $transition['episode_id'];
            $path = "$this->root/transitions/$index";
            if (isset($given[$id])) {
                throw new DraftError('duplicate', "$path/episode_id", hint: 'Je alte Mission genau einen Übergang angeben.');
            }
            $given[$id] = true;
            if (!isset($this->missions[$id])) {
                throw new DraftError('missing_mission', "$path/episode_id");
            }
            $plans = [];
            foreach ($transition['reward_ids'] as $reward) {
                array_push($plans, ...$this->objects['reward'][$reward]['package']['blueprint_ids'] ?? []);
            }
            foreach ($this->packages($id, true) as $package) {
                foreach ($package['blueprint_ids'] ?? [] as $plan) {
                    if (!in_array($plan, $plans, true)) {
                        throw new DraftError('transition_incomplete', "$path/reward_ids", hint: "Der Erstbonus von $id vergibt Bauplan $plan, der Übergang nicht. Plan in ein Übergangspaket aufnehmen.");
                    }
                }
            }
        }
        foreach ($legacy as $id) {
            if (isset($this->missions[$id]) && !isset($given[$id])) {
                throw new DraftError('missing_transition', "$this->root/transitions", hint: "Mission $id gab es schon vor der Basis. Einen Übergang mit Ersatzausstattung eintragen, notfalls mit leerer reward_ids.");
            }
        }
    }

    /**
     * Spielt den Nachweis vom leeren Stand. Mit `$legacy` haben alle Missionen mit Übergang schon vor der Basis
     * stattgefunden: Sie zählen als erledigt, ihre Übergangspakete kommen zu Beginn, Wiederholungen bringen nur
     * Wiederholungspakete.
     */
    private function prove(bool $legacy): void
    {
        $this->now = 0;
        $this->stock = $this->items = $this->owned = $this->done = $this->production = [];
        $this->placed = ['hq' => ['building' => $this->hq, 'level' => 1, 'x' => $this->base['hq_x'], 'y' => $this->base['hq_y']]];
        foreach ($this->base['starting_resources'] as $material) {
            $this->stock[$material['resource_id']] = $material['amount'];
        }
        $this->owned = array_fill_keys($this->base['starting_blueprint_ids'], true);
        $this->settle();
        $scenario = $legacy ? ' (Altprofil mit Übergängen)' : '';
        if ($legacy) {
            foreach ($this->progression['transitions'] as $transition) {
                $this->done[$transition['episode_id']] = 1;
                $this->credit(array_map(fn (string $id): array => $this->objects['reward'][$id]['package'], $transition['reward_ids']));
            }
        }
        $waited = 0;
        foreach ($this->progression['required_path'] as $index => $step) {
            $path = "$this->root/required_path/$index";
            if (isset($step['mission'])) {
                for ($round = 0; $round < $step['count']; $round++) {
                    $this->play($step['mission'], $path, $scenario);
                }
            } elseif (isset($step['match'])) {
                // Im Pflichtweg rechnen wir konservativ nur mit Niederlagenprämien.
                for ($round = 0; $round < $step['count']; $round++) {
                    $this->settle();
                    $this->credit(WorldTypeRules::packages($this->objects, $this->world, 'loss'));
                }
            } elseif (isset($step['build'])) {
                $this->build($step, $path, $scenario);
            } elseif (isset($step['upgrade'])) {
                $this->upgrade($step['upgrade'], $path, $scenario);
            } elseif (isset($step['wait_ms'])) {
                $waited = $this->sum($waited, $step['wait_ms'], $path);
                $this->wait($step['wait_ms'], $path);
            } elseif (isset($step['repair'])) {
                $this->repair($step['repair'], $path, $scenario);
            } elseif (isset($step['order'])) {
                $this->order($step['order'], $step['recipe'], $path, $scenario);
            } elseif (isset($step['idea'])) {
                $this->idea($step['idea'], $path, $scenario);
            } elseif (isset($step['restore'])) {
                $this->restore($step['restore'], $path, $scenario);
            } else {
                $this->collect($step['collect'], $path, $scenario);
            }
        }
        $this->complete($scenario);
        if ($waited > 0 && !$legacy) {
            $this->warnings[] = ['code' => 'path_wait', 'path' => "$this->root/required_path", 'hint' => 'Der Nachweis wartet insgesamt ' . self::duration($waited) . '.'];
        }
    }

    private function play(string $mission, string $path, string $scenario): void
    {
        $area = $this->missions[$mission]['active_map_id'] ?? null;
        $previous = $this->predecessor[$mission] ?? null;
        if (!isset($this->missionRules[$mission]) || !$this->meets($this->areaRules[$area][0]) || !$this->meets($this->missionRules[$mission][0])) {
            throw new DraftError('locked_step', "$path/mission", hint: "Mission $mission ist an dieser Stelle noch gesperrt$scenario. Fehlende Voraussetzung vorher im Nachweis erfüllen.");
        }
        if ($previous !== null && !isset($this->done[$previous])) {
            throw new DraftError('map_order_blocks', "$path/mission", hint: "Die Karte verlangt vorher Mission $previous.");
        }
        $this->settle();
        $this->credit($this->packages($mission, !isset($this->done[$mission])));
        $this->done[$mission] = ($this->done[$mission] ?? 0) + 1;
    }

    private function build(array $step, string $path, string $scenario): void
    {
        $building = $step['build'];
        $instance = $step['instance'];
        if ($building === $this->hq) {
            throw new DraftError('invalid_step', "$path/build", hint: 'Die Zentrale steht von Anfang an. upgrade mit hq verwenden.');
        }
        if (isset($this->landmarks[$building])) {
            throw new DraftError('invalid_step', "$path/build", hint: "{$this->name($building)} ist ein Wahrzeichen mit festem Platz. Eine Ruine mit restore aufbauen, ein fertiges steht mit seinem Viertel da.");
        }
        if ($this->objects['building'][$building]['legendary'] ?? false) {
            throw new DraftError('invalid_step', "$path/build", hint: "{$this->name($building)} ist geschenkt und wird nicht gebaut.");
        }
        if (isset($this->placed[$instance]) || isset($this->landmarks[$instance])) {
            throw new DraftError('duplicate', "$path/instance", hint: 'Jede Bauinstanz bekommt einen eigenen Namen. Wahrzeichen heißen im Nachweis wie ihr Gebäude.');
        }
        $level = $this->objects['building'][$building]['levels'][0];
        $this->settle();
        $this->unlocked($building, 1, "$path/build", $scenario);
        $this->fits($building, $step['x'], $step['y'], $path);
        $this->staff($building, null, $level, "$path/build", $scenario);
        $this->pay($level['costs'], $path, "{$this->name($building)} Stufe 1", $scenario);
        $this->placed[$instance] = ['building' => $building, 'level' => 1, 'x' => $step['x'], 'y' => $step['y']];
        $this->settle();
        $this->storage($path);
    }

    private function upgrade(string $instance, string $path, string $scenario): void
    {
        $this->settle();
        $current = $this->placed[$instance] ?? throw new DraftError('missing_instance', "$path/upgrade", hint: 'Instanz vorher mit build anlegen. Die Zentrale heißt hq.');
        $building = $current['building'];
        $number = $current['level'] + 1;
        $level = $this->objects['building'][$building]['levels'][$number - 1] ?? throw new DraftError('unreachable_level', "$path/upgrade", hint: "{$this->name($building)} hat keine Stufe $number.");
        $this->unlocked($building, $number, "$path/upgrade", $scenario);
        $this->staff($building, $this->levelOf($current), $level, "$path/upgrade", $scenario);
        $this->pay($level['costs'], $path, "{$this->name($building)} Stufe $number", $scenario);
        $old = $this->active($instance);
        $this->placed[$instance]['level'] = $number;
        // Wie `changeRecipes`: Eine andere Herstellung beginnt ohne Bruchteil, das Gebäudelager bleibt.
        if (isset($this->production[$instance]) && $old !== null && $old !== $this->active($instance)) {
            $this->production[$instance]['rest'] = 0;
        }
        $this->settle();
        $this->storage($path);
    }

    /** Wie `repairItem` in `economy.rules.ts`. */
    private function repair(string $item, string $path, string $scenario): void
    {
        $costs = $this->repairs[$item] ?? throw new DraftError('invalid_step', "$path/repair", hint: "{$this->name($item, 'item')} hat keine costs und lässt sich nicht flicken.");
        if (($this->items[$item] ?? 0) > 0) {
            throw new DraftError('invalid_step', "$path/repair", hint: "{$this->name($item, 'item')} ist an dieser Stelle schon da$scenario. Schritt entfernen.");
        }
        $this->settle();
        $this->pay($costs, $path, $this->name($item, 'item'), $scenario);
        $this->items[$item] = 1;
        $this->settle();
    }

    /** Wie `collect` in `economy.rules.ts`: Was nicht ins Lager passt, bleibt im Gebäude. */
    private function collect(string $instance, string $path, string $scenario): void
    {
        $this->settle();
        $state = $this->production[$instance] ?? null;
        if ($state === null) {
            throw new DraftError('missing_instance', "$path/collect", hint: "Instanz $instance produziert nichts$scenario.");
        }
        if ($state['ready'] === 0) {
            $this->warnings[] = ['code' => 'order_not_ready', 'path' => $path, 'hint' => "In $instance liegt noch nichts bereit$scenario. Davor wait_ms einfügen."];
            return;
        }
        $resource = $state['resource'];
        $amount = min($state['ready'], $this->free($resource));
        if ($amount <= 0) {
            throw new DraftError('storage_full', "$path/collect", hint: "{$state['ready']} {$this->name($resource, 'resource')} liegen in $instance bereit, das Lager fasst {$this->capacity($resource)} und ist voll$scenario. Vorher etwas ausgeben oder das Lager ausbauen.");
        }
        $this->stock[$resource] = ($this->stock[$resource] ?? 0) + $amount;
        $this->production[$instance]['ready'] -= $amount;
        if ($this->production[$instance]['ready'] === 0) {
            $this->production[$instance]['resource'] = null;
        }
    }

    /** Wie `chooseProduction` in `city-moves.rules.ts`: Bei mehreren Rezepten läuft das gewählte. */
    private function order(string $instance, string $recipe, string $path, string $scenario): void
    {
        $this->settle();
        $placed = $this->placed[$instance] ?? throw new DraftError('missing_instance', "$path/order", hint: "$instance steht hier noch nicht$scenario. Vorher bauen, ein Wahrzeichen mit restore aufbauen.");
        $name = $this->name($placed['building']);
        $recipes = array_column($this->levelOf($placed)['recipes'] ?? [], null, 'id');
        if (!isset($recipes[$recipe])) {
            $known = $recipes ? 'Vorhanden sind ' . implode(', ', array_keys($recipes)) . '.' : 'Diese Stufe hat keine recipes.';
            throw new DraftError('missing_recipe', "$path/recipe", hint: "$name kennt auf Stufe {$placed['level']} kein Rezept $recipe$scenario. $known");
        }
        if (!$this->isConnected($placed)) {
            throw new DraftError('needs_road', "$path/order", hint: "$name bei Spalte {$placed['x']}, Zeile {$placed['y']} liegt an keiner Straße der Welt und stellt nichts her. In city.roads eine Straße an das Gebäude legen.");
        }
        if (count(self::sources($this->levelOf($placed))) > 1 && ($this->active($instance)['id'] ?? null) !== $recipe) {
            $this->production[$instance]['recipe'] = $recipe;
            $this->production[$instance]['rest'] = 0;
            $this->settle();
        }
    }

    private function idea(string $plan, string $path, string $scenario): void
    {
        $idea = $this->ideas[$plan] ?? throw new DraftError('invalid_step', "$path/idea", hint: "Bauplan $plan hat keine costs. Er kommt aus einem Paket oder dem Startbestand, kaufen lässt er sich nicht.");
        $this->settle();
        if (isset($this->owned[$plan])) {
            throw new DraftError('invalid_step', "$path/idea", hint: "{$idea['name']} gehört dem Spieler hier schon$scenario. Schritt entfernen.");
        }
        if (!$this->meets($idea['requires'] ?? true)) {
            throw new DraftError('locked_step', "$path/idea", hint: "Die Bedingung der Idee {$idea['name']} ist hier noch nicht erfüllt$scenario. Fehlende Voraussetzung vorher im Nachweis erfüllen.");
        }
        $this->pay($idea['costs'], $path, "Idee {$idea['name']}", $scenario, true);
        $this->owned[$plan] = true;
        $this->settle();
    }

    /** Wie `restoreLandmark` in `city-moves.rules.ts`. */
    private function restore(string $building, string $path, string $scenario): void
    {
        $landmark = $this->landmarks[$building] ?? null;
        $name = $this->name($building);
        if (!isset($landmark['costs'])) {
            throw new DraftError('invalid_step', "$path/restore", hint: "$name ist keine Ruine. Ein Wahrzeichen mit costs in city.landmarks nennen.");
        }
        $this->settle();
        if (isset($this->placed[$building])) {
            throw new DraftError('invalid_step', "$path/restore", hint: "$name steht hier schon$scenario. Schritt entfernen.");
        }
        if (!$this->meets($landmark['requires'] ?? true)) {
            throw new DraftError('locked_step', "$path/restore", hint: "$name ist hier noch nicht entdeckt$scenario. Die Bedingung der Ruine vorher im Nachweis erfüllen.");
        }
        $ground = $this->ground($landmark['area']);
        if ($ground !== null) {
            throw new DraftError($ground['reason'], "$path/restore", hint: "$name " . CityRules::reason($ground) . "$scenario. " . $this->opening($ground, 'Vorher die Bedingung des Viertels erfüllen.'));
        }
        $this->staff($building, null, $this->objects['building'][$building]['levels'][0], "$path/restore", $scenario);
        $this->pay($landmark['costs'], $path, "Ruine $name", $scenario, true);
        $this->raise($building);
        $this->settle();
        $this->storage($path);
    }

    private function raise(string $building): void
    {
        ['x' => $x, 'y' => $y] = $this->landmarks[$building];
        $this->placed[$building] = ['building' => $building, 'level' => 1, 'x' => $x, 'y' => $y];
    }

    private function unlocked(string $building, int $number, string $path, string $scenario): void
    {
        $plan = array_find($this->plansFor($building, $number), fn (string $id): bool => !isset($this->owned[$id]));
        if ($plan !== null) {
            $remedy = isset($this->ideas[$plan]) ? " Vorher einen Schritt mit idea $plan einfügen." : '';
            throw new DraftError('locked_step', $path, hint: "Für {$this->name($building)} Stufe $number fehlt Bauplan {$this->name($plan, 'blueprint')}$scenario.$remedy");
        }
        if (!$this->meets($this->objects['building'][$building]['levels'][$number - 1]['requires'] ?? true)) {
            throw new DraftError('locked_step', $path, hint: "Die Bedingung von {$this->name($building)} Stufe $number ist hier noch nicht erfüllt$scenario.");
        }
    }

    /** Wie `staffReason` in `city.rules.ts`: Was die Lage nicht verschlechtert, geht immer. */
    private function staff(string $building, ?array $before, array $after, string $path, string $scenario): void
    {
        $spare = static fn (?array $level): int => ($level['residents'] ?? 0) - ($level['workers'] ?? 0);
        $change = $spare($after) - $spare($before);
        $lack = $this->total('workers') - $this->total('residents') - $change;
        if ($change >= 0 || $lack <= 0) {
            return;
        }
        $home = array_find($this->objects['building'], static fn (array $row): bool => ($row['levels'][0]['residents'] ?? 0) > 0);
        $remedy = $home === null ? 'Ein Gebäude mit residents anlegen und vorher bauen.' : "Vorher {$home['name']} in den Pflichtweg aufnehmen.";
        throw new DraftError('needs_residents', $path, hint: "Für {$this->name($building)} " . ($lack === 1 ? 'fehlt 1' : "fehlen $lack") . " Bewohner$scenario. $remedy");
    }

    /** Summe über alle stehenden Gebäude. Ein fehlender Anschluss macht niemanden obdachlos. */
    private function total(string $field): int
    {
        return array_sum(array_map(fn (array $placed): int => $this->levelOf($placed)[$field] ?? 0, $this->placed));
    }

    private function levelOf(?array $placed): ?array
    {
        return $placed === null ? null : $this->objects['building'][$placed['building']]['levels'][$placed['level'] - 1];
    }

    private function name(string $id, string $kind = 'building'): string
    {
        return $this->objects[$kind][$id]['name'];
    }

    /** Straßen des Spielers setzt der Nachweis nie voraus, er kennt nur die der Welt. */
    private function isConnected(array $placed): bool
    {
        $building = $this->objects['building'][$placed['building']];
        if ($this->city === null || !($building['needs_road'] ?? false)) {
            return true;
        }
        $area = CityRules::footprint($building, $placed['x'], $placed['y']);

        return array_any($this->city['roads'] ?? [], static fn (array $road): bool => CityGrid::touches($area, $road));
    }

    private function opening(array $ground, string $otherwise): string
    {
        $isForSale = array_any($this->city['districts'], static fn (array $district): bool => isset($district['costs']) && $district['name'] === $ground['district']);

        return $isForSale ? 'Kaufland setzt der Nachweis nie voraus. Ziel auf ein Viertel ohne costs legen oder den Schritt streichen.' : $otherwise;
    }

    private function ground(array $area): ?array
    {
        // Land kauft der Nachweis nie: Der Pflichtweg darf von keinem Kauf abhängen.
        $districts = array_map(fn (array $district): array => ['isOpen' => !isset($district['costs']) && $this->meets($district['requires'])] + $district, $this->city['districts']);

        return CityGrid::ground($area, $this->city['water'] ?? [], $districts, $this->city['rocks'] ?? []);
    }

    /**
     * Gibt der Weg Fundstücke aus, die es nur einmal gibt, kann ein Spieler sie vorher anderswo ausgeben und
     * den Weg für immer verlieren. Das geht nur gut, wenn der Vorrat für alles reicht.
     */
    private function scarcity(): void
    {
        $supplies = CityRules::supplies($this->objects, $this->world);
        $wanted = [];
        foreach ([...array_values($this->ideas), ...array_values($this->landmarks), ...$this->city['districts'] ?? []] as $row) {
            foreach ($row['costs'] ?? [] as ['resource_id' => $id, 'amount' => $amount]) {
                $wanted[$id] = ($wanted[$id] ?? 0) + $amount;
            }
        }
        foreach ($this->progression['required_path'] as $index => $step) {
            $costs = $this->ideas[$step['idea'] ?? '']['costs'] ?? $this->landmarks[$step['restore'] ?? '']['costs'] ?? [];
            foreach (array_column($costs, 'resource_id') as $id) {
                if (isset($supplies[$id]) && $wanted[$id] > $supplies[$id]) {
                    $this->warnings[] = ['code' => 'scarce_currency', 'path' => "$this->root/required_path/$index", 'hint' => "Dieser Schritt kostet {$this->name($id, 'resource')}. Ideen und Ruinen kosten zusammen {$wanted[$id]}, die Welt gibt einmalig nur {$supplies[$id]} her. Wer vorher anderes kauft, kommt nicht weiter. Mehr davon verteilen oder den Schritt mit einem Rohstoff bezahlen lassen, den Missionen bei jeder Wiederholung hergeben."];
                    unset($supplies[$id]);
                }
            }
        }
    }

    /**
     * Jeder Schritt endet abgerechnet, die Produktion steht also auf dem Startzeitpunkt. Sind alle Gebäudelager
     * vor Ende der Wartezeit voll, nennt die Warnung die ungenutzte Dauer.
     */
    private function wait(int $duration, string $path): void
    {
        $fill = [];
        foreach ($this->placed as $instance => $placed) {
            $instance = (string) $instance;
            $active = $this->active($instance);
            $state = $this->production[$instance] ?? null;
            if ($active === null || !$this->isConnected($placed) || ($state['ready'] > 0 && $state['resource'] !== $active['resource'])) {
                continue;
            }
            $units = $this->units($active);
            $missing = max(0, $this->storeOf($placed, $active) - $state['ready']);
            $fill[] = max(0, intdiv($missing + $units - 1, $units) * $active['period'] - $state['rest']);
        }
        $this->now = $this->sum($this->now, $duration, $path);
        $this->settle();
        if ($fill !== [] && max($fill) < $duration) {
            $full = max($fill);
            $this->warnings[] = ['code' => 'idle_wait', 'path' => $path, 'hint' => 'Alle Gebäudelager sind nach ' . self::duration($full) . ' voll, ' . self::duration($duration - $full) . ' der Wartezeit bringen nichts.'];
        }
    }

    /** Nach jedem Schritt müssen alle Bestände ins Lager passen. Eine Stufe darf das Lager nicht unter den Bestand senken. */
    private function storage(string $path): void
    {
        foreach ($this->objects['resource'] ?? [] as $id => $_) {
            if ($this->free($id) < 0) {
                throw new DraftError('invalid_storage', $path, hint: "Nach diesem Schritt liegt mehr {$this->name($id, 'resource')} im Lager, als es fasst.");
            }
        }
    }

    /** Grenze, Boden, Belegung, Straße und Anzahl in der Reihenfolge des Browsers. */
    private function fits(string $building, int $x, int $y, string $path): void
    {
        $rule = $this->objects['building'][$building];
        $area = CityRules::footprint($rule, $x, $y);
        $where = "bei Spalte $x, Zeile $y";
        if ($x + $rule['width'] > $this->base['columns'] || $y + $rule['height'] > $this->base['rows']) {
            throw new DraftError('invalid_position', "$path/x", hint: "{$rule['name']} ({$rule['width']}×{$rule['height']}) passt an dieser Stelle nicht ins Raster {$this->base['columns']}×{$this->base['rows']}.");
        }
        $ground = $this->city === null ? null : $this->ground($area);
        if ($ground !== null) {
            throw new DraftError($ground['reason'], "$path/x", hint: "{$rule['name']} " . CityRules::reason($ground) . '. ' . $this->opening($ground, 'Eine Stelle in einem offenen Viertel wählen oder den Schritt nach der Öffnung einordnen.'));
        }
        $count = 1;
        foreach ($this->placed as $name => $other) {
            if (CityGrid::overlaps($area, CityRules::footprint($this->objects['building'][$other['building']], $other['x'], $other['y']))) {
                throw new DraftError('occupied', "$path/x", hint: "Das Feld ist von $name belegt. Freie Position wählen.");
            }
            $count += $other['building'] === $building ? 1 : 0;
        }
        $ruin = array_find_key($this->landmarks, fn (array $landmark, string|int $id): bool => !isset($this->placed[$id]) && CityGrid::overlaps($area, $landmark['area']));
        if ($ruin !== null) {
            throw new DraftError('occupied', "$path/x", hint: "{$rule['name']} $where liegt auf dem Platz von {$this->name((string) $ruin)}. Freie Position wählen.");
        }
        if (array_any($this->city['roads'] ?? [], static fn (array $road): bool => CityGrid::overlaps($area, $road))) {
            throw new DraftError('occupied', "$path/x", hint: "{$rule['name']} $where liegt auf einer Straße. Daneben bauen.");
        }
        if (!$this->isConnected(['building' => $building, 'x' => $x, 'y' => $y])) {
            throw new DraftError('needs_road', "$path/x", hint: "{$rule['name']} $where grenzt an keine Straße der Welt, eine Ecke genügt nicht. Näher an eine Straße aus city.roads bauen oder dort eine ergänzen. Straßen des Spielers zählen im Nachweis nicht.");
        }
        CityRules::waterAccess($rule, $area, $this->city['water'] ?? [], "$path/x");
        if ($rule['max_count'] !== null && $count > $rule['max_count']) {
            throw new DraftError('limit', "$path/build", hint: "Von {$rule['name']} sind höchstens {$rule['max_count']} erlaubt.");
        }
    }

    /** Ideen und Ruinen kauft ein Spieler einmal, dafür dürfen einmalige Fundstücke der Preis sein. */
    private function pay(array $costs, string $path, string $label, string $scenario, bool $isOnce = false): void
    {
        foreach ($costs as $cost) {
            $resource = $cost['resource_id'];
            $name = $this->name($resource, 'resource');
            $capacity = $this->capacity($resource);
            if ($cost['amount'] > $capacity) {
                throw new DraftError('exceeds_capacity', $path, hint: "$label kostet {$cost['amount']} $name, das Lager fasst hier nur $capacity$scenario. Vorher Lager ausbauen oder Kosten senken.");
            }
            $isRepeatable = $this->repeatable($resource);
            if (!$isOnce && !$isRepeatable) {
                throw new DraftError('no_repeatable_source', $path, hint: "Für $name gibt es vor $label keine zugängliche wiederholbare Quelle$scenario. repeat_reward_ids einer offenen Mission oder ein Rezept vorsehen.");
            }
            $have = $this->stock[$resource] ?? 0;
            if ($have < $cost['amount']) {
                $remedy = $isRepeatable ? 'Davor eine Mission wiederholen oder warten und einsammeln.' : 'Davor Missionen spielen, die mehr davon hergeben.';
                throw new DraftError('insufficient_funds', $path, hint: "$label kostet {$cost['amount']} $name, vorhanden sind $have$scenario. Es fehlen " . ($cost['amount'] - $have) . ". $remedy");
            }
        }
        foreach ($costs as $cost) {
            $this->stock[$cost['resource_id']] -= $cost['amount'];
        }
    }

    /** Eine jetzt spielbare Mission mit garantiertem Wiederholungsertrag oder ein vorhandenes Rezept. */
    private function repeatable(string $resource): bool
    {
        foreach (WorldTypeRules::packages($this->objects, $this->world, 'loss') as $package) {
            if (in_array($resource, array_column($package['resources'] ?? [], 'resource_id'), true)) {
                return true;
            }
        }

        foreach ($this->placed as $placed) {
            if ($this->isConnected($placed) && in_array($resource, self::made($this->levelOf($placed)), true)) {
                return true;
            }
        }
        foreach ($this->missionRules as $mission => [$condition]) {
            $previous = $this->predecessor[$mission] ?? null;
            if (!$this->meets($this->areaRules[$this->missions[$mission]['active_map_id']][0]) || !$this->meets($condition)
                || ($previous !== null && !isset($this->done[$previous]))) {
                continue;
            }
            foreach ($this->packages($mission, false) as $package) {
                foreach ($package['resources'] ?? [] as $material) {
                    if ($material['resource_id'] === $resource) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    /** Wie `credit` in `reward.rules.ts`: Ressourcen bis zum freien Platz, Rest verfällt. */
    private function credit(array $packages): void
    {
        $totals = [];
        foreach ($packages as $package) {
            foreach ($package['resources'] ?? [] as $material) {
                $totals[$material['resource_id']] = $this->sum($totals[$material['resource_id']] ?? 0, $material['amount'], '/reward');
            }
            foreach ($package['items'] ?? [] as $item) {
                $this->items[$item['item_id']] = $this->sum($this->items[$item['item_id']] ?? 0, $item['amount'], '/reward');
            }
            foreach ($package['blueprint_ids'] ?? [] as $plan) {
                $this->owned[$plan] = true;
            }
        }
        $room = [];
        foreach ($totals as $resource => $_) {
            $room[$resource] = $this->free($resource);
        }
        foreach ($totals as $resource => $total) {
            $this->stock[$resource] = ($this->stock[$resource] ?? 0) + min($total, $room[$resource]);
        }
        $this->settle();
    }

    /** Wie `settle` in `production.rules.ts`, in Reihenfolge der Instanznamen. Vorher kommen fertige Wahrzeichen dazu. */
    private function settle(): void
    {
        do {
            $before = count($this->placed);
            foreach ($this->landmarks as $building => $landmark) {
                if (!isset($landmark['costs']) && !isset($this->placed[$building]) && $this->meets($landmark['requires'] ?? true) && $this->ground($landmark['area']) === null) {
                    $this->raise((string) $building);
                }
            }
        } while (count($this->placed) > $before);
        $instances = array_map(strval(...), array_keys($this->placed));
        sort($instances, SORT_STRING);
        foreach ($instances as $instance) {
            $placed = $this->placed[$instance];
            $sources = self::sources($this->levelOf($placed));
            if ($sources === []) {
                if (($this->production[$instance]['ready'] ?? 0) === 0) {
                    unset($this->production[$instance]);
                }
                continue;
            }
            $old = ($this->production[$instance] ?? []) + ['last' => $this->now, 'rest' => 0, 'ready' => 0, 'resource' => null, 'recipe' => null];
            $active = $this->active($instance);
            $state = ['last' => $this->now, 'rest' => 0] + $old;
            if ($active !== null && ($old['ready'] === 0 || $old['resource'] === $active['resource'])) {
                $passed = $this->isConnected($placed) ? $this->now - $old['last'] : 0;
                $elapsed = $passed + min($old['rest'], $active['period'] - 1);
                $periods = intdiv($elapsed, $active['period']);
                $units = $this->units($active);
                $capacity = $this->storeOf($placed, $active);
                $room = max(0, $capacity - $old['ready']);
                $state['ready'] += $periods > intdiv($room, $units) ? $room : $periods * $units;
                $state['rest'] = $state['ready'] >= $capacity ? 0 : $elapsed % $active['period'];
                $state['resource'] = $state['ready'] > 0 ? $active['resource'] : null;
            }
            $this->production[$instance] = $state;
        }
    }

    /**
     * Wie `sourcesOf` in `production.rules.ts`: die feste Produktion und die Rezepte einer Stufe.
     *
     * @return list<array{id: string, resource: string, units: int, period: int}>
     */
    private static function sources(array $level): array
    {
        $sources = [];
        if (isset($level['production'])) {
            ['resource_id' => $resource, 'units' => $units, 'period_ms' => $period] = $level['production'];
            $sources[] = ['id' => self::FIXED_SOURCE, 'resource' => $resource, 'units' => $units, 'period' => $period];
        }
        foreach ($level['recipes'] ?? [] as ['id' => $id, 'resource_id' => $resource, 'units' => $units, 'duration_ms' => $period]) {
            $sources[] = ['id' => $id, 'resource' => $resource, 'units' => $units, 'period' => $period];
        }
        return $sources;
    }

    /** Die laufende Art: die einzige, sonst das gewählte Rezept, sonst die feste Produktion. */
    private function active(string $instance): ?array
    {
        $sources = self::sources($this->levelOf($this->placed[$instance]));
        if (count($sources) === 1) {
            return $sources[0];
        }
        $chosen = $this->production[$instance]['recipe'] ?? null;
        return array_find($sources, static fn (array $source): bool => $source['id'] === $chosen)
            ?? array_find($sources, static fn (array $source): bool => $source['id'] === self::FIXED_SOURCE);
    }

    /**
     * Stück je Durchgang. Die Prüfung rechnet Rezepte mit der niedrigsten Freudestufe und ohne
     * Einflussbereich, mindestens ein Stück (ADR-066).
     */
    private function units(array $source): int
    {
        if ($source['id'] === self::FIXED_SOURCE) {
            return $source['units'];
        }
        return max(min($source['units'], 1), intdiv($source['units'] * self::LOW_JOY_PERCENT, 100));
    }

    /** So viele Stück fasst das Lager eines Gebäudes. */
    private function storeOf(array $placed, array $source): int
    {
        return ($this->levelOf($placed)['storage_cycles'] ?? self::DEFAULT_STORAGE_CYCLES) * $this->units($source);
    }

    private function capacity(string $resource): int
    {
        $capacity = $this->objects['resource'][$resource]['capacity'];
        foreach ($this->placed as $row) {
            foreach ($this->levelOf($row)['storage_bonus'] ?? [] as $bonus) {
                $capacity += $bonus['resource_id'] === $resource ? $bonus['amount'] : 0;
            }
        }
        return $capacity;
    }

    /** Freier Platz im Zentrallager. Was in Gebäuden liegt, belegt ihn nicht. */
    private function free(string $resource): int
    {
        return $this->capacity($resource) - ($this->stock[$resource] ?? 0);
    }

    private function meets(true|array $condition): bool
    {
        if ($condition === true) {
            return true;
        }
        if (isset($condition['all'])) {
            return array_reduce($condition['all'], fn (bool $carry, array $child) => $carry && $this->meets($child), true);
        }
        if (isset($condition['any'])) {
            return array_reduce($condition['any'], fn (bool $carry, array $child) => $carry || $this->meets($child), false);
        }
        if (isset($condition['mission_completed'])) {
            return isset($this->done[$condition['mission_completed']]);
        }
        if (isset($condition['blueprint_owned'])) {
            return isset($this->owned[$condition['blueprint_owned']]);
        }
        if (isset($condition['item_owned'])) {
            return ($this->items[$condition['item_owned']] ?? 0) > 0;
        }
        $building = $condition['building_level_at_least']['building_id'] ?? $this->hq;
        $level = $condition['building_level_at_least']['level'] ?? $condition['base_level_at_least'];
        foreach ($this->placed as $row) {
            if ($row['building'] === $building && $row['level'] >= $level) {
                return true;
            }
        }
        return false;
    }

    /** Nachweis erreicht alle Gebiete, Missionen, Stufen der Zentrale und Dinge aus dem Atelier. */
    private function complete(string $scenario): void
    {
        foreach ($this->areaRules as $id => [$condition]) {
            if (!$this->meets($condition)) {
                throw new DraftError('incomplete_path', "$this->root/required_path", hint: "Der Nachweis öffnet Gebiet $id nicht$scenario. Schritte bis zu seiner Bedingung ergänzen.");
            }
        }
        foreach ($this->missionRules as $id => $_) {
            if (!isset($this->done[$id])) {
                throw new DraftError('incomplete_path', "$this->root/required_path", hint: "Der Nachweis spielt Mission $id nicht$scenario. Sie mit count ergänzen.");
            }
        }
        $levels = count($this->objects['building'][$this->hq]['levels']);
        if ($this->placed['hq']['level'] < $levels) {
            throw new DraftError('incomplete_path', "$this->root/required_path", hint: "Der Nachweis baut die Zentrale nur bis Stufe {$this->placed['hq']['level']} von $levels aus$scenario.");
        }
        foreach ($this->repairs as $id => $_) {
            if (($this->items[$id] ?? 0) === 0) {
                throw new DraftError('incomplete_path', "$this->root/required_path", hint: "Der Nachweis flickt $id nicht$scenario. Einen Schritt mit repair $id ergänzen.");
            }
        }
    }

    private function sum(int $left, int $right, string $path): int
    {
        if ($right > self::MAX - $left) {
            throw new DraftError('overflow', $path, hint: 'Summe übersteigt 9007199254740991. Werte verkleinern.');
        }
        return $left + $right;
    }

    public static function duration(int $milliseconds): string
    {
        $seconds = intdiv($milliseconds, 1000);
        $parts = [];
        foreach (['d' => 86400, 'h' => 3600, 'min' => 60, 's' => 1] as $unit => $size) {
            if ($seconds >= $size) {
                $parts[] = intdiv($seconds, $size) . " $unit";
                $seconds %= $size;
            }
        }
        return $parts ? implode(' ', $parts) : "$milliseconds ms";
    }
}
