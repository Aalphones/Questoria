<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Database\Connection;

/** Quellen und direkte Lösungsbindungen aus genau der veröffentlichten Missionsfassung. */
final class TaskPools
{
    private array $objects = [];
    private array $uses = [];

    public function __construct(private readonly string $world, string $release)
    {
        $query = Connection::pdo()->prepare('SELECT kind, object_id, definition FROM release_objects WHERE world_id = ? AND release_id = ?');
        $query->execute([$world, $release]);
        foreach ($query as $row) {
            $this->objects[$row['kind']][$row['object_id']] = json_decode($row['definition'], true, flags: JSON_THROW_ON_ERROR);
        }
        $root = $this->objects['world'][$world] ?? [];
        if (($root['schema_version'] ?? 1) !== 2 || WorldTypeRules::type($root) === WorldTypeRules::SINGLE_GAME) {
            return;
        }
        foreach ($this->objects['mission'] ?? [] as $id => $mission) {
            foreach ($mission['events'] as $step => $event) {
                if ($event['type'] !== 'generate') {
                    continue;
                }
                $config = $event['config'];
                foreach ($config['sources'] as $slot => $source) {
                    $this->uses[$source['pool']][] = [
                        'mission_id' => $id, 'step' => $step, 'slot' => $slot,
                        'count' => count($config['sources']) === 1 ? $config['count'] : 1,
                        'field' => $config['field'] ?? 'value', 'source' => $source,
                        'item_type' => $event['outputs'][0]['type']['items'],
                        'replacement' => $config['replacement'] ?? false,
                    ];
                }
            }
        }
    }

    public function available(): array
    {
        return array_column(array_filter($this->objects[DataPools::KIND] ?? [], function (array $pool): bool {
            return isset($this->uses[$pool['id']]) && !DataPools::contents($pool)->valid();
        }), 'id');
    }

    public function usage(string $pool): array
    {
        return $this->uses[$pool] ?? [];
    }

    public function standard(string $pool): array
    {
        $standard = $this->objects[DataPools::KIND][$pool] ?? null;
        if (!$standard || !isset($this->uses[$pool])) {
            throw new DraftError('pool_unused', '/pool_id', hint: 'Einen Pool wählen, aus dem eine veröffentlichte Mission tatsächlich zieht.');
        }
        self::adaptable($standard);
        return $standard;
    }

    public static function adaptable(array $pool): void
    {
        foreach (DataPools::contents($pool, '/data_pool/' . $pool['id']) as $reference) {
            throw new DraftError('pool_not_adaptable', $reference['path'], hint: 'Nur Aufgaben ohne Inhalts- oder Belohnungsverweise verwenden.');
        }
    }

    public function validate(array $pool): array
    {
        $id = $pool['id'];
        $objects = $this->objects;
        $objects[DataPools::KIND][$id] = $pool;
        [$levels, $cards] = DraftGraph::missionContext($objects, $this->world);
        $missions = array_unique(array_column($this->uses[$id], 'mission_id'));
        $bindings = [];
        foreach ($missions as $mission) {
            $this->bindings($objects['mission'][$mission], $pool, $bindings);
        }
        $warnings = TaskChecks::check($pool, "/data_pool/$id", true, $bindings);
        foreach ($missions as $mission) {
            array_push($warnings, ...MissionFlow::check($objects['mission'][$mission], "/mission/$mission", $objects, array_keys($levels), $cards));
        }
        return $warnings;
    }

    /** Nur direkt zuordenbare Felder vergleichen. Berechnete Zwischenwerte prüft MissionFlow. */
    private function bindings(array $mission, array $pool, array &$bindings): void
    {
        $draws = [];
        foreach ($mission['events'] as $event) {
            $output = $event['outputs'][0] ?? null;
            if ($event['type'] === 'generate') {
                $draws[$output['scope'] . '.' . $output['name']] = $event['config'];
                continue;
            }
            if (!in_array($event['type'], ['multiple_choice', 'text_input', 'number_line', 'platformer'], true)) {
                continue;
            }
            foreach (DataFlow::configs($event, $this->objects, '') as $config) {
                foreach ($config['gates'] ?? [$config] as $item) {
                    $this->solutionFields($item, $pool, $draws, $bindings);
                }
            }
        }
    }

    private function solutionFields(array $item, array $pool, array $draws, array &$bindings): void
    {
        $fields = [
            'options_field' => $item['options'] ?? null,
            'index_field' => $item['correct_index'] ?? null,
            'answer_field' => $item['target'] ?? $item['accepted_answers'] ?? null,
        ];
        if (isset($item['accepted_answers'][0]) && count($item['accepted_answers']) === 1) {
            $fields['answer_field'] = $item['accepted_answers'][0];
        }
        if (is_int($item['correct_index'] ?? null) && isset($item['options'][$item['correct_index']]['label'])) {
            $fields['answer_field'] = $item['options'][$item['correct_index']]['label'];
        }
        if (isset($item['correct_indices'])) {
            foreach ($item['options'] as $i => $option) {
                $fields["label_$i"] = $option['label'] ?? null;
            }
        }
        foreach ($fields as $key => $value) {
            if (!preg_match('/^\$\{(\w+\.\w+)\.(\d+)(\.[\w.]+)?\}$/D', $value['$bind'] ?? '', $match)) {
                continue;
            }
            $draw = $draws[$match[1]] ?? null;
            $source = $draw['sources'][(int) $match[2]] ?? $draw['sources'][0] ?? null;
            if (($source['pool'] ?? null) !== $pool['id']) {
                continue;
            }
            $field = ($draw['field'] ?? 'value') . ($match[3] ?? '');
            $binding = isset($item['correct_indices']) ? ['multiple' => true] : [$key => $field];
            if ($key === 'options_field' && is_int($item['correct_index'] ?? null)) {
                $binding['fixed_index'] = $item['correct_index'];
            }
            foreach (PoolDraws::eligible($pool, $source) as $entry) {
                $bindings[$entry['id']][] = $binding;
            }
        }
    }
}
