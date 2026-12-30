<?php

declare(strict_types=1);

namespace App\Authoring;

final class CardDuelRules
{
    /** Die strukturellen Grenzen kommen aus dem v2-Schema, hier gelten die Querverweise. */
    public static function check(array $config, string $path): void
    {
        $cards = array_column($config['cards'], 'id');
        $rows = array_column($config['rows'], 'id');
        if (count($cards) !== count(array_unique($cards)) || count($rows) !== count(array_unique($rows))) {
            throw new DraftError('invalid_value', $path, hint: 'Karten- und Reihen-IDs müssen eindeutig sein.');
        }
        foreach (['player_deck', 'opponent_deck'] as $name) {
            $deck = $config[$name];
            if (count($deck) < $config['initial_hand'] || array_diff($deck, $cards) !== [] || max(array_count_values($deck)) > $config['max_copies']) {
                throw new DraftError('invalid_value', "$path/$name", hint: 'Deckgröße, Karten-IDs und Kopiengrenze prüfen.');
            }
        }
        if ($config['rounds_to_win'] > $config['max_rounds']) {
            throw new DraftError('invalid_value', "$path/rounds_to_win", hint: 'Das Rundenziel muss in der maximalen Rundenzahl erreichbar sein.');
        }
        $matching = $config['profile'] === 'matching';
        $rowsGame = $config['profile'] === 'rows';
        if ((!$matching && $config['max_turns'] > 24)
            || (!$rowsGame && (isset($config['row_play_limit']) || isset($config['round_draw'])))
            || ($config['profile'] !== 'endurance' && (isset($config['charge_from_hand']) || isset($config['quest_goal'])))
            || ($matching && (count($rows) < 2 || count($config['player_deck']) + count($config['opponent_deck']) <= 2 * $config['initial_hand']))) {
            throw new DraftError('invalid_value', $path, hint: 'Regeloptionen und Kartenvorrat müssen zum Profil passen.');
        }
        $neutral = false;
        $quest = false;
        foreach ($config['cards'] as $i => $card) {
            $action = $card['match_action'] ?? null;
            if ($matching) {
                if (!empty($card['effects']) || isset($card['unlock_item_id']) || isset($card['quest_points'])
                    || ($action === 'wild' ? isset($card['seal']) : !isset($card['rank']) || !in_array($card['seal'] ?? '', $rows, true))) {
                    throw new DraftError('invalid_value', "$path/cards/$i", hint: 'Ablagekarten brauchen Siegel/Zahl oder eine freie Siegelwahl. Keine Kampfeffekte.');
                }
                $neutral = $neutral || ($action === null && in_array($card['id'], [...$config['player_deck'], ...$config['opponent_deck']], true));
            } elseif (isset($card['seal']) || isset($card['rank']) || isset($card['match_action'])) {
                throw new DraftError('invalid_value', "$path/cards/$i", hint: 'Siegelkarten sind nur im Ablageprofil verfügbar.');
            }
            if (isset($card['quest_points'])) {
                if ($config['profile'] !== 'endurance') {
                    throw new DraftError('invalid_value', "$path/cards/$i/quest_points");
                }
                $quest = true;
            }
            if (isset($card['unlock_item_id']) && in_array($card['id'], $config['player_deck'], true)) {
                throw new DraftError('invalid_value', "$path/cards/$i/unlock_item_id", hint: 'Startdecks enthalten nur von Anfang an verfügbare Karten.');
            }
            if (array_diff($card['rows'] ?? [], $rows) !== []) {
                throw new DraftError('invalid_value', "$path/cards/$i/rows", hint: 'Nur definierte Reihen verwenden.');
            }
            foreach ($card['effects'] ?? [] as $j => $effect) {
                $target = $effect['target'];
                $kind = $effect['kind'];
                if ((str_starts_with($target, 'selected_') && $effect['trigger'] !== 'play')
                    || (in_array($kind, ['draw', 'energy'], true) && $target !== 'own_player')
                    || (in_array($kind, ['boost', 'stun', 'shield'], true) && str_ends_with($target, '_player'))) {
                    throw new DraftError('invalid_value', "$path/cards/$i/effects/$j", hint: 'Wirkung, Ziel und Auslöser müssen zusammenpassen.');
                }
            }
        }
        if (($matching && !$neutral) || (isset($config['quest_goal']) && !$quest)) {
            throw new DraftError('invalid_value', $path, hint: 'Mindestens eine neutrale Ablagekarte bzw. Sternpunkte-Karte erforderlich.');
        }
    }
}
