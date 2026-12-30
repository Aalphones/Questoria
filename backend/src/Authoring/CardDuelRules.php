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
        $profile = $config['profile'];
        $rowsGame = in_array($profile, ['rows', 'gwent'], true);
        if ((!in_array($profile, ['matching', 'pokemon', 'lorcana'], true) && $config['max_turns'] > 24)
            || (!$rowsGame && (isset($config['row_play_limit']) || isset($config['round_draw'])))
            || (!in_array($profile, ['endurance', 'lorcana'], true) && (isset($config['charge_from_hand']) || isset($config['quest_goal'])))
            || ($matching && (count($rows) < 2 || count($config['player_deck']) + count($config['opponent_deck']) <= 2 * $config['initial_hand']))) {
            throw new DraftError('invalid_value', $path, hint: 'Regeloptionen und Kartenvorrat müssen zum Profil passen.');
        }
        self::profile($config, $path);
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
                if (!in_array($profile, ['endurance', 'lorcana'], true)) {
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

    /** Separate profiles cannot opt into contradictory generic victory or turn mechanics. */
    private static function profile(array $c, string $path): void
    {
        $profile = $c['profile'];
        $bad = static fn (string $field): never => throw new DraftError('invalid_value', "$path/$field", hint: 'Die Profilregeln, Kartentypen und Zonen müssen zusammenpassen.');
        $cards = array_column($c['cards'], null, 'id');
        foreach ($c['rows'] as $i => $row) {
            if (isset($row['rule']) && ($profile !== 'snap' || !isset($row['amount'])) || isset($row['amount']) && !isset($row['rule'])) {
                $bad("rows/$i/rule");
            }
        }
        foreach ($c['cards'] as $i => $card) {
            foreach ($card['effects'] ?? [] as $effect) {
                if (in_array($profile, ['gwent', 'lorcana', 'snap'], true)
                    && (in_array($effect['kind'], ['damage', 'heal'], true) && str_ends_with($effect['target'], '_player')
                        || in_array($profile, ['gwent', 'snap'], true) && $effect['kind'] === 'stun'
                        || $profile === 'gwent' && $effect['kind'] === 'energy')) {
                    $bad("cards/$i/effects");
                }
            }
            if (isset($card['inkable']) && $profile !== 'lorcana'
                || $profile !== 'pokemon' && (isset($card['creature_kind']) || isset($card['element']) || isset($card['evolves_from']) || isset($card['attack_energy']))) {
                $bad("cards/$i");
            }
        }
        if ($profile !== 'pokemon' && isset($c['prize_goal'])) {
            $bad('prize_goal');
        }
        if ($profile === 'gwent') {
            if ($c['rounds_to_win'] !== 2 || $c['max_rounds'] !== 3 || count($c['rows']) < 2 || $c['initial_hand'] < 4
                || ($c['carry_deck'] ?? true) !== true || ($c['row_play_limit'] ?? 1) !== 1 || $c['draw_per_turn'] !== 0
                || ($c['round_draw'] ?? 0) !== 0 || count(array_filter($c['cards'], static fn (array $a): bool => $a['cost'] !== 0))) {
                $bad('profile');
            }
        } elseif ($profile === 'lorcana') {
            if (count($c['rows']) !== 1 || $c['rounds_to_win'] !== 1 || $c['max_rounds'] !== 1 || !isset($c['quest_goal'])
                || !count(array_filter($c['cards'], static fn (array $a): bool => ($a['inkable'] ?? false) === true))) {
                $bad('profile');
            }
            foreach ($c['cards'] as $i => $card) {
                if (!isset($card['quest_points'], $card['inkable'])) {
                    $bad("cards/$i");
                }
            }
        } elseif ($profile === 'snap') {
            if (count($c['rows']) !== 3 || $c['rounds_to_win'] !== 1 || $c['max_rounds'] !== 1 || $c['max_turns'] !== 6
                || $c['energy'] !== 1 || $c['energy_growth'] !== 1 || $c['draw_per_turn'] !== 1
                || count(array_filter($c['rows'], static fn (array $r): bool => $r['capacity'] !== 4))) {
                $bad('profile');
            }
            foreach ($c['cards'] as $i => $card) {
                if ($card['cost'] > 6 || count(array_filter($card['effects'] ?? [], static fn (array $e): bool => str_starts_with($e['target'], 'selected_')))) {
                    $bad("cards/$i");
                }
            }
        } elseif ($profile === 'pokemon') {
            $rows = array_column($c['rows'], null, 'id');
            if (count($rows) !== 2 || ($rows['active']['capacity'] ?? 0) !== 1 || !isset($rows['bench'], $c['prize_goal'])
                || $c['rounds_to_win'] !== 1 || $c['max_rounds'] !== 1 || ($c['deckbuilding'] ?? false)) {
                $bad('profile');
            }
            foreach ($cards as $id => $card) {
                $kind = $card['creature_kind'] ?? '';
                if (!in_array($kind, ['basic', 'evolution', 'energy'], true) || !isset($card['element']) || !empty($card['effects'])) {
                    $bad("cards/$id");
                }
                if ($kind === 'energy') {
                    if (isset($card['evolves_from']) || isset($card['attack_energy'])) {
                        $bad("cards/$id");
                    }
                } elseif (!isset($card['attack_energy']) || ($kind === 'basic' && isset($card['evolves_from']))
                    || ($kind === 'evolution' && (($cards[$card['evolves_from'] ?? '']['creature_kind'] ?? '') !== 'basic'
                        || $card['health'] < $cards[$card['evolves_from']]['health']))) {
                    $bad("cards/$id");
                }
            }
            foreach (['player_deck', 'opponent_deck'] as $name) {
                $deck = array_map(static fn (string $id): array => $cards[$id], $c[$name]);
                $energy = array_column(array_filter($deck, static fn (array $a): bool => $a['creature_kind'] === 'energy'), 'element');
                if (count($deck) < $c['initial_hand'] + $c['prize_goal'] + 1
                    || !count(array_filter($deck, static fn (array $a): bool => $a['creature_kind'] === 'basic'))) {
                    $bad($name);
                }
                foreach ($deck as $a) {
                    if (array_diff($a['attack_energy'] ?? [], $energy)) {
                        $bad($name);
                    }
                }
            }
        }
        if (in_array($profile, ['gwent', 'lorcana', 'snap', 'pokemon'], true)
            && (isset($c['point_goal']) || ($c['win_condition'] ?? '') === 'deck_empty')) {
            $bad('win_condition');
        }
    }
}
