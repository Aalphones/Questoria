<?php

declare(strict_types=1);

namespace App\Authoring;

/** Was ein Missionsabschluss sicher einbringt, gleich für Nachweis und Mengenprüfung. */
final class MissionYield
{
    /**
     * Garantierte Pakete eines Abschlusses: Erst- oder Wiederholungspakete, feste Pakete aus reward-Schritten und
     * als eigenes Paket, was in den Kletterleveln erreichbar ist. Auswahl und gezogene Werte gelten als Zufall und zählen nie,
     * Trophäenpakete als Zugabe ebenfalls nicht.
     *
     * @return list<array>
     */
    public static function packages(array $mission, array $objects, bool $isFirst): array
    {
        $ids = $mission[$isFirst ? 'first_clear_reward_ids' : 'repeat_reward_ids'] ?? [];
        $climbed = [];
        foreach ($mission['events'] as $event) {
            $reward = $event['type'] === 'reward' ? ($event['config']['reward_id'] ?? null) : null;
            if (is_string($reward)) {
                $ids[] = $reward;
            }
            if ($event['type'] === 'runner') {
                foreach (RunnerRules::guaranteed($event['config']) as $id => $amount) {
                    $climbed[] = ['resource_id' => (string) $id, 'amount' => $amount];
                }
            }
            if ($event['type'] === ClimbRules::TYPE) {
                foreach (ClimbRules::guaranteed($event, $objects, $isFirst, MissionPowers::required($mission, $objects)) as $id => $amount) {
                    $climbed[] = ['resource_id' => (string) $id, 'amount' => $amount];
                }
            }
        }
        $packages = array_map(static fn (string $id): array => $objects['reward'][$id]['package'], $ids);

        return $climbed ? [...$packages, ['resources' => $climbed]] : $packages;
    }
}
