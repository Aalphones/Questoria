<?php

declare(strict_types=1);

namespace App\Authoring;

use Throwable;

/**
 * Erreichbarkeit einer Basiswelt (ADR-041). Zuerst markiert ein Fixpunkt vom leeren Stand aus alles, was sich
 * irgendwann erreichen lässt, ohne Mengen zu zählen. Danach spielt `required_path` als zweiter Nachweis mit
 * garantierten Mindestbeträgen, Lager, Restzeiten und Raster durch, wie `economy.rules.ts`, `production.rules.ts`
 * und `reward.rules.ts` im Browser rechnen. Spielercode läuft dabei nie.
 *
 * Fakten heißen `mission:id`, `area:id`, `blueprint:id`, `level:gebäude:stufe`, `resource:id` und `item:id`.
 */
final class ProgressionValidator
{
    private const MAX = 9007199254740991;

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
    /** @var array<string, string> Gebäude → Bauplan */
    private array $plans = [];
    /** @var array<string, list<array{resource_id: string, amount: int}>> Ding, das sich flicken lässt → Kosten */
    private array $repairs = [];
    /** @var array<string, int> */
    private array $maxCapacity = [];
    private array $warnings = [];

    // Zustand des Nachweises
    private int $now = 0;
    private array $stock = [];
    private array $items = [];
    private array $owned = [];
    private array $done = [];
    /** @var array<string, array{building: string, level: int, x: int, y: int}> */
    private array $placed = [];
    /** @var array<string, array{last: int, ready: int, rest: int}> */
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
            $this->plans[$plan['building_id']] = $id;
        }
        foreach ($objects['item'] ?? [] as $id => $item) {
            if (isset($item['costs']) && !isset($item[StoryCanon::DEPRECATED])) {
                $this->repairs[$id] = $item['costs'];
            }
        }
        foreach (StoryCanon::order($overview, $maps)['edges'] as $edge) {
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
        $check->conditions();
        $check->capacities();
        $reach = $check->reachability();
        $check->transitions($legacy);
        if ($full) {
            $check->prove(false);
            if ($check->progression['transitions'] ?? []) {
                $check->prove(true);
            }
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
        $definitions = [];
        foreach ($snapshot as $object) {
            $definitions[$object['kind']][$object['id']] = $object['definition'];
        }
        $root = $definitions['world'][$world] ?? [];
        if (($root['schema_version'] ?? 1) < 2 || !isset($root['base_id'], $definitions['base'][$world], $definitions['progression'][$world])) {
            throw new DraftError('missing_base_contract', '/package_id', hint: 'Community-Welten brauchen ab jetzt eine Basis mit nachgewiesenem Fortschritt. Welt mit upgrade_world, base und progression ergänzen oder privat lassen.');
        }
        $maps = array_column($root['maps'] ?? [], null, 'id');
        foreach ($definitions['area'] ?? [] as $id => $map) {
            $maps[$id] = $map;
        }
        $overview = $definitions['arc_overview'][$world] ?? $root['arc_overview'] ?? [];
        try {
            self::check($definitions, $world, $maps, $overview, true);
        } catch (DraftError $error) {
            throw new DraftError('missing_base_contract', '/package_id', hint: "Fortschrittsnachweis scheitert: {$error->getMessage()} an {$error->path}.");
        } catch (Throwable) {
            // Pakete aus der Zeit vor dieser Prüfung haben ihre Bezüge nie gegen den Nachweis geprüft.
            throw new DraftError('missing_base_contract', '/package_id', hint: 'Das Paket lässt sich nicht nachrechnen. Neu prüfen und veröffentlichen.');
        }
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
        foreach ($this->objects['building'] ?? [] as $id => $building) {
            $best = [];
            foreach ($building['levels'] as $level) {
                foreach ($level['storage_bonus'] ?? [] as $bonus) {
                    $best[$bonus['resource_id']] = max($best[$bonus['resource_id']] ?? 0, $bonus['amount']);
                }
            }
            foreach ($best as $resource => $amount) {
                if ($building['max_count'] > intdiv(self::MAX, $amount)) {
                    throw new DraftError('overflow', "/building/$id/max_count", hint: 'Lagerbonus mal Höchstzahl übersteigt 9007199254740991. Werte verkleinern.');
                }
                $this->maxCapacity[$resource] = $this->sum($this->maxCapacity[$resource], $amount * $building['max_count'], "/building/$id/levels");
            }
        }
        $prices = [];
        foreach ($this->objects['building'] ?? [] as $id => $building) {
            foreach ($building['levels'] as $index => $level) {
                $prices["/building/$id/levels/$index/costs"] = $level['costs'];
            }
        }
        foreach ($this->repairs as $id => $costs) {
            $prices["/item/$id/costs"] = $costs;
        }
        foreach ($prices as $path => $costs) {
            foreach ($costs as $cost) {
                $limit = $this->maxCapacity[$cost['resource_id']];
                if ($cost['amount'] > $limit) {
                    throw new DraftError('exceeds_capacity', $path, hint: "{$cost['amount']} {$cost['resource_id']} übersteigen das größtmögliche Lager von $limit. Kosten senken oder storage_bonus erhöhen.");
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
            foreach ($this->objects['building'] ?? [] as $id => $building) {
                foreach ($building['levels'] as $index => $level) {
                    $fact = "level:$id:" . ($index + 1);
                    if (isset($reached[$fact])) {
                        continue;
                    }
                    // Der Browser prüft den Bauplan bei Bau und Ausbau, auch bei der Zentrale.
                    $entry = ($index === 0 ? $id !== $this->hq : isset($reached["level:$id:$index"]))
                        && (!isset($this->plans[$id]) || isset($reached["blueprint:{$this->plans[$id]}"]));
                    if (!$entry || (isset($level['requires']) && !$this->holds($level['requires'], $reached))
                        || $this->unpaid($level['costs'], $reached) !== null) {
                        break;
                    }
                    $reached[$fact] = $round;
                    $made = $level['production']['resource_id'] ?? null;
                    if ($made !== null && $this->maxCapacity[$made] > 0) {
                        $reached["resource:$made"] ??= $round;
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
                        if (($level['production']['resource_id'] ?? null) === $id) {
                            return "level:$building:" . ($index + 1);
                        }
                    }
                }
                return '!Keine Mission und kein Gebäude liefert die Ressource. Startbestand, ein Paket, ein Kletterlevel oder ein Rezept vorsehen.';
            default:
                [$building, $number] = explode(':', $id);
                $number = (int) $number;
                $level = $this->objects['building'][$building]['levels'][$number - 1] ?? null;
                if ($level === null) {
                    return '!Diese Stufe gibt es nicht.';
                }
                if ($number > 1 && !isset($reached["level:$building:" . ($number - 1)])) {
                    return "level:$building:" . ($number - 1);
                }
                if ($number === 1 && $building === $this->hq) {
                    return '!Die Zentrale steht von Anfang an.';
                }
                if (isset($this->plans[$building]) && !isset($reached["blueprint:{$this->plans[$building]}"])) {
                    return "blueprint:{$this->plans[$building]}";
                }
                if (isset($level['requires']) && ($unmet = $first($level['requires'])) !== null) {
                    return $unmet;
                }
                return $this->unpaid($level['costs'], $reached) ?? '!Die Stufe ist erreichbar.';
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

    /**
     * Garantierte Pakete eines Abschlusses: Erst- oder Wiederholungspakete, feste Pakete aus reward-Schritten und
     * als eigenes Paket, was in den Kletterleveln erreichbar ist. Auswahl und gezogene Werte gelten als Zufall und zählen nie.
     *
     * @return list<array>
     */
    private function packages(string $mission, bool $first): array
    {
        $row = $this->missions[$mission];
        $ids = $row[$first ? 'first_clear_reward_ids' : 'repeat_reward_ids'] ?? [];
        $climbed = [];
        foreach ($row['events'] as $event) {
            $reward = $event['type'] === 'reward' ? ($event['config']['reward_id'] ?? null) : null;
            if (is_string($reward)) {
                $ids[] = $reward;
            }
            if ($event['type'] === ClimbRules::TYPE) {
                foreach (ClimbRules::guaranteed($event, $this->objects, $first, MissionPowers::required($row, $this->objects)) as $id => $amount) {
                    $climbed[] = ['resource_id' => (string) $id, 'amount' => $amount];
                }
            }
        }
        $packages = array_map(fn (string $id): array => $this->objects['reward'][$id]['package'], $ids);

        return $climbed ? [...$packages, ['resources' => $climbed]] : $packages;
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
            } elseif (isset($step['build'])) {
                $this->build($step, $path, $scenario);
            } elseif (isset($step['upgrade'])) {
                $this->upgrade($step['upgrade'], $path, $scenario);
            } elseif (isset($step['wait_ms'])) {
                $waited = $this->sum($waited, $step['wait_ms'], $path);
                $this->wait($step['wait_ms'], $path);
            } elseif (isset($step['repair'])) {
                $this->repair($step['repair'], $path, $scenario);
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
        if (isset($this->placed[$instance])) {
            throw new DraftError('duplicate', "$path/instance", hint: 'Jede Bauinstanz bekommt einen eigenen Namen.');
        }
        $plan = $this->plans[$building] ?? null;
        $level = $this->objects['building'][$building]['levels'][0];
        $this->settle();
        if ($plan !== null && !isset($this->owned[$plan])) {
            throw new DraftError('locked_step', "$path/build", hint: "Für $building fehlt Bauplan $plan$scenario.");
        }
        if (isset($level['requires']) && !$this->meets($level['requires'])) {
            throw new DraftError('locked_step', "$path/build", hint: "Die Bedingung von $building Stufe 1 ist hier noch nicht erfüllt$scenario.");
        }
        $this->fits($building, $step['x'], $step['y'], $path);
        $this->pay($level['costs'], $path, "$building Stufe 1", $scenario);
        $this->placed[$instance] = ['building' => $building, 'level' => 1, 'x' => $step['x'], 'y' => $step['y']];
        $this->settle();
        $this->storage($path);
    }

    private function upgrade(string $instance, string $path, string $scenario): void
    {
        $current = $this->placed[$instance] ?? throw new DraftError('missing_instance', "$path/upgrade", hint: 'Instanz vorher mit build anlegen. Die Zentrale heißt hq.');
        $building = $current['building'];
        $number = $current['level'] + 1;
        $level = $this->objects['building'][$building]['levels'][$number - 1] ?? throw new DraftError('unreachable_level', "$path/upgrade", hint: "$building hat keine Stufe $number.");
        $this->settle();
        $plan = $this->plans[$building] ?? null;
        if ($plan !== null && !isset($this->owned[$plan])) {
            throw new DraftError('locked_step', "$path/upgrade", hint: "Für $building fehlt Bauplan $plan$scenario.");
        }
        if (isset($level['requires']) && !$this->meets($level['requires'])) {
            throw new DraftError('locked_step', "$path/upgrade", hint: "Die Bedingung von $building Stufe $number ist hier noch nicht erfüllt$scenario.");
        }
        $this->pay($level['costs'], $path, "$building Stufe $number", $scenario);
        $old = $this->recipe($instance);
        $this->placed[$instance]['level'] = $number;
        $new = $this->recipe($instance);
        // Wie `changeRecipes`: Ein anderes Rezept bucht den Vorrat ins Lager und beginnt ohne Bruchteil.
        $same = $old !== null && $new !== null && $old['resource_id'] === $new['resource_id']
            && $old['units'] === $new['units'] && $old['period_ms'] === $new['period_ms'];
        if ($old !== null && !$same) {
            $this->stock[$old['resource_id']] = $this->sum($this->stock[$old['resource_id']] ?? 0, $this->production[$instance]['ready'], $path);
            unset($this->production[$instance]);
        }
        $this->settle();
        $this->storage($path);
    }

    /** Wie `repairItem` in `economy.rules.ts`. */
    private function repair(string $item, string $path, string $scenario): void
    {
        $costs = $this->repairs[$item] ?? throw new DraftError('invalid_step', "$path/repair", hint: "$item hat keine costs und lässt sich nicht flicken.");
        if (($this->items[$item] ?? 0) > 0) {
            throw new DraftError('invalid_step', "$path/repair", hint: "$item ist an dieser Stelle schon da$scenario. Schritt entfernen.");
        }
        $this->settle();
        $this->pay($costs, $path, $item, $scenario);
        $this->items[$item] = 1;
        $this->settle();
    }

    private function collect(string $instance, string $path, string $scenario): void
    {
        $recipe = isset($this->placed[$instance]) ? $this->recipe($instance) : null;
        if ($recipe === null) {
            throw new DraftError('missing_instance', "$path/collect", hint: "Instanz $instance produziert nichts$scenario.");
        }
        $this->settle();
        $this->stock[$recipe['resource_id']] = $this->sum($this->stock[$recipe['resource_id']] ?? 0, $this->production[$instance]['ready'], $path);
        $this->production[$instance]['ready'] = 0;
    }

    /**
     * Jeder Schritt endet abgerechnet, die Produktion steht also auf dem Startzeitpunkt. Füllt eine Quelle ihr
     * Lager vor Ende der Wartezeit, nennt die Warnung die ungenutzte Dauer. Bei mehreren Quellen derselben
     * Ressource ist der Zeitpunkt eine obere Schranke.
     */
    private function wait(int $duration, string $path): void
    {
        $fill = [];
        foreach ($this->producers() as $instance => $recipe) {
            $room = $this->free($recipe['resource_id']);
            $periods = intdiv($room + $recipe['units'] - 1, $recipe['units']);
            $fill[$recipe['resource_id']] = max(0, $periods * $recipe['period_ms'] - $this->production[$instance]['rest']);
        }
        $this->now = $this->sum($this->now, $duration, $path);
        $this->settle();
        foreach ($fill as $resource => $full) {
            if ($full < $duration && $this->free($resource) === 0) {
                $this->warnings[] = ['code' => 'idle_wait', 'path' => $path, 'hint' => "Das Lager für $resource ist nach " . self::duration($full) . ' voll, ' . self::duration($duration - $full) . ' der Wartezeit bringen nichts.'];
            }
        }
    }

    /** Nach jedem Schritt müssen alle Bestände ins Lager passen. Eine Stufe darf das Lager nicht unter den Bestand senken. */
    private function storage(string $path): void
    {
        foreach ($this->objects['resource'] ?? [] as $id => $_) {
            if ($this->free($id) < 0) {
                throw new DraftError('invalid_storage', $path, hint: "Nach diesem Schritt liegt mehr $id im Lager, als es fasst.");
            }
        }
    }

    private function fits(string $building, int $x, int $y, string $path): void
    {
        $rule = $this->objects['building'][$building];
        if ($x + $rule['width'] > $this->base['columns'] || $y + $rule['height'] > $this->base['rows']) {
            throw new DraftError('invalid_position', "$path/x", hint: "$building ({$rule['width']}×{$rule['height']}) passt an dieser Stelle nicht ins Raster {$this->base['columns']}×{$this->base['rows']}.");
        }
        $count = 1;
        foreach ($this->placed as $name => $other) {
            $size = $this->objects['building'][$other['building']];
            if ($x < $other['x'] + $size['width'] && $other['x'] < $x + $rule['width'] && $y < $other['y'] + $size['height'] && $other['y'] < $y + $rule['height']) {
                throw new DraftError('occupied', "$path/x", hint: "Das Feld ist von $name belegt. Freie Position wählen.");
            }
            $count += $other['building'] === $building ? 1 : 0;
        }
        if ($count > $rule['max_count']) {
            throw new DraftError('limit', "$path/build", hint: "Von $building sind höchstens {$rule['max_count']} erlaubt.");
        }
    }

    private function pay(array $costs, string $path, string $label, string $scenario): void
    {
        foreach ($costs as $cost) {
            $resource = $cost['resource_id'];
            $capacity = $this->capacity($resource);
            if ($cost['amount'] > $capacity) {
                throw new DraftError('exceeds_capacity', $path, hint: "$label kostet {$cost['amount']} $resource, das Lager fasst hier nur $capacity$scenario. Vorher Lager ausbauen oder Kosten senken.");
            }
            if (!$this->repeatable($resource)) {
                throw new DraftError('no_repeatable_source', $path, hint: "Für $resource gibt es vor $label keine zugängliche wiederholbare Quelle$scenario. repeat_reward_ids einer offenen Mission oder ein Rezept vorsehen.");
            }
            $have = $this->stock[$resource] ?? 0;
            if ($have < $cost['amount']) {
                throw new DraftError('insufficient_funds', $path, hint: "$label kostet {$cost['amount']} $resource, vorhanden sind $have$scenario. Davor eine Mission wiederholen oder warten und einsammeln.");
            }
        }
        foreach ($costs as $cost) {
            $this->stock[$cost['resource_id']] -= $cost['amount'];
        }
    }

    /** Eine jetzt spielbare Mission mit garantiertem Wiederholungsertrag oder ein vorhandenes Rezept. */
    private function repeatable(string $resource): bool
    {
        foreach ($this->producers() as $recipe) {
            if ($recipe['resource_id'] === $resource) {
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

    /** Wie `settle` in `production.rules.ts`, in Reihenfolge der Instanznamen. */
    private function settle(): void
    {
        $producers = $this->producers();
        ksort($producers, SORT_STRING);
        foreach ($producers as $instance => $recipe) {
            $old = $this->production[$instance] ?? ['last' => $this->now, 'ready' => 0, 'rest' => 0];
            $elapsed = $this->now - $old['last'] + $old['rest'];
            $periods = intdiv($elapsed, $recipe['period_ms']);
            $room = $this->free($recipe['resource_id']);
            // Wie im Browser füllt eine Überzahl an Perioden den Rest des Lagers ganz, auch mit Teilmenge.
            $added = $periods > intdiv($room, $recipe['units']) ? $room : $periods * $recipe['units'];
            $this->production[$instance] = ['last' => $this->now, 'ready' => $old['ready'] + $added, 'rest' => $elapsed % $recipe['period_ms']];
        }
        foreach ($producers as $instance => $recipe) {
            if ($this->free($recipe['resource_id']) === 0) {
                $this->production[$instance]['rest'] = 0;
            }
        }
        foreach (array_keys($this->production) as $instance) {
            if (!isset($producers[$instance])) {
                unset($this->production[$instance]);
            }
        }
    }

    /** @return array<string, array{resource_id: string, units: int, period_ms: int}> */
    private function producers(): array
    {
        $found = [];
        foreach ($this->placed as $instance => $_) {
            $recipe = $this->recipe($instance);
            if ($recipe !== null) {
                $found[$instance] = $recipe;
            }
        }
        return $found;
    }

    private function recipe(string $instance): ?array
    {
        $row = $this->placed[$instance];
        return $this->objects['building'][$row['building']]['levels'][$row['level'] - 1]['production'] ?? null;
    }

    private function capacity(string $resource): int
    {
        $capacity = $this->objects['resource'][$resource]['capacity'];
        foreach ($this->placed as $row) {
            foreach ($this->objects['building'][$row['building']]['levels'][$row['level'] - 1]['storage_bonus'] ?? [] as $bonus) {
                $capacity += $bonus['resource_id'] === $resource ? $bonus['amount'] : 0;
            }
        }
        return $capacity;
    }

    private function free(string $resource): int
    {
        $free = $this->capacity($resource) - ($this->stock[$resource] ?? 0);
        foreach ($this->production as $instance => $state) {
            if (($this->recipe($instance)['resource_id'] ?? null) === $resource) {
                $free -= $state['ready'];
            }
        }
        return $free;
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
