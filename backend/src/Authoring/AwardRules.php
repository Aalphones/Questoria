<?php

declare(strict_types=1);

namespace App\Authoring;

/**
 * Statische Prüfung der Vergabe eines `reward`-Schritts in Version 2. Der Browser wählt aus einer Auswahl vor der
 * Anzeige, merkt die Vergabe vor und bucht sie beim erfolgreichen Abschluss. Bestand und Reihenfolge kennt erst
 * das Spiel, hier zählen nur Verweise und Grenzen.
 */
final class AwardRules
{
    /** Höchstens so viele Kandidaten insgesamt. Eine längere Liste lässt sich nicht mehr überblicken. */
    public const MAX_CANDIDATES = 50;

    /**
     * @param array<string, array> $cards Karten der Welt nach ID
     * @param array<string, array> $rewards Pakete der Welt nach ID
     */
    public static function check(array $config, string $path, array $cards, array $rewards): void
    {
        if (is_string($config['card_id'] ?? null) && !isset($cards[$config['card_id']])) {
            throw new DraftError('missing_card', "$path/card_id", hint: "Karte {$config['card_id']} gehört nicht zu dieser Welt.");
        }
        if (is_string($config['reward_id'] ?? null) && !isset($rewards[$config['reward_id']])) {
            throw new DraftError('missing_reward', "$path/reward_id", hint: "Paket {$config['reward_id']} gehört nicht zu dieser Welt.");
        }
        $choice = $config['choice'] ?? null;
        if ($choice === null) {
            return;
        }
        $total = count($choice['card_ids'] ?? []) + count($choice['reward_ids'] ?? []);
        if ($total === 0) {
            throw new DraftError('invalid_count', "$path/choice", hint: 'Mindestens eine Karte oder ein Paket zur Auswahl nennen.');
        }
        if ($total > self::MAX_CANDIDATES) {
            throw new DraftError('invalid_count', "$path/choice", hint: 'Höchstens ' . self::MAX_CANDIDATES . ' Kandidaten insgesamt auswählen.');
        }
        foreach (['card_ids' => [$cards, 'missing_card'], 'reward_ids' => [$rewards, 'missing_reward']] as $field => [$known, $code]) {
            $seen = [];
            foreach ($choice[$field] ?? [] as $index => $id) {
                if (isset($seen[$id])) {
                    throw new DraftError('duplicate', "$path/choice/$field/$index", hint: 'Jede ID nur einmal nennen.');
                }
                $seen[$id] = true;
                if (!isset($known[$id])) {
                    throw new DraftError($code, "$path/choice/$field/$index", hint: 'Eine ID aus dieser Welt einsetzen.');
                }
            }
        }
    }
}
