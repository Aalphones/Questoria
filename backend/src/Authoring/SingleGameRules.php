<?php

declare(strict_types=1);

namespace App\Authoring;

final class SingleGameRules
{
    /** Nur echte Weltobjekte: Karten, Belohnungspakete und Gegenstände bleiben getrennt. */
    public static function check(array $objects, string $world): void
    {
        $path = "/world/$world/single_game";
        $game = $objects['world'][$world]['single_game'] ?? throw new DraftError('missing_definition', $path);
        if (!in_array($game['kind'] ?? '', ['card_duel', 'micro_rally', 'hill_climb', 'strategy_simulation'], true)) {
            throw new DraftError('invalid_value', "$path/kind");
        }
        if ($game['kind'] === 'card_duel') {
            CardDuelRules::check($game['config'], "$path/config");
        } elseif ($game['kind'] === 'strategy_simulation') {
            StrategyRules::check($game['config'], "$path/config");
        } elseif ($game['kind'] === 'hill_climb') {
            HillRules::check($game['config'], "$path/config");
            self::hillTracks($game, $path);
        } else {
            RallyRules::check($game['config'], "$path/config");
            if ($game['config']['mode'] === 'training') {
                throw new DraftError('invalid_value', "$path/config/mode", hint: 'Single-Game-Rennen verwenden Zeitfahrt oder Rennen, kein unbelohntes Training.');
            }
        }
        $sandbox = $game['kind'] === 'strategy_simulation' && ($game['config']['sandbox'] ?? false);
        if ($sandbox && (($game['rewards']['win'] ?? null) !== [] || ($game['rewards']['loss'] ?? null) !== [] || isset($game['rewards']['draw']))) {
            throw new DraftError('invalid_value', "$path/rewards", hint: 'Sandboxpartien haben keine Abschlussbelohnung.');
        }
        foreach ($sandbox ? [] : ['win', 'loss', 'draw'] as $outcome) {
            $ids = $game['rewards'][$outcome] ?? null;
            if ($ids === null && $outcome === 'draw') {
                continue;
            }
            if (!is_array($ids) || count($ids) < 1 || count($ids) !== count(array_unique($ids))) {
                throw new DraftError('invalid_value', "$path/rewards/$outcome");
            }
            $hasResource = false;
            foreach ($ids as $i => $id) {
                $package = $objects['reward'][$id]['package'] ?? throw new DraftError('missing_reward', "$path/rewards/$outcome/$i");
                foreach ($package['resources'] ?? [] as $resource) {
                    if (($resource['amount'] ?? 0) > 0) {
                        $hasResource = true;
                    }
                }
            }
            if (!$hasResource) {
                throw new DraftError('invalid_value', "$path/rewards/$outcome", hint: 'Jede abgeschlossene Partie muss einen Stadtrohstoff als Belohnung bieten.');
            }
        }
        VariantRules::unique($game['cosmetics'] ?? [], 'id', "$path/cosmetics");
        foreach ($game['cosmetics'] ?? [] as $i => $cosmetic) {
            if (isset($cosmetic['unlock_item_id']) && !isset($objects['item'][$cosmetic['unlock_item_id']])) {
                throw new DraftError('missing_item', "$path/cosmetics/$i/unlock_item_id");
            }
        }
        foreach ($game['config']['cards'] ?? [] as $i => $card) {
            if (isset($card['unlock_item_id'])) {
                throw new DraftError('invalid_value', "$path/config/cards/$i/unlock_item_id", hint: 'Faire Single-Game-Partien haben für alle denselben Kartenpool. Nur Kosmetik darf über Weltgegenstände freigeschaltet werden.');
            }
        }
    }
    private static function hillTracks(array $game, string $path): void
    {
        if (($game['config']['mode'] ?? 'distance') !== 'endless') {
            throw new DraftError('invalid_value', "$path/config/mode", hint: 'Die direkte Bergfahrt ist endlos.');
        }
        $seen = ['default' => true];
        foreach ($game['tracks'] ?? [] as $i => $track) {
            $where = "$path/tracks/$i";
            $id = $track['id'];
            if (isset($seen[$id])) {
                throw new DraftError('duplicate', "$where/id");
            }
            HillRules::check($track['config'], "$where/config");
            if (($track['config']['mode'] ?? 'distance') !== 'endless' || $track['config']['garage_id'] !== $game['config']['garage_id']) {
                throw new DraftError('invalid_value', "$where/config", hint: 'Alle Strecken nutzen denselben Fahrzeugbestand und Endlosmodus.');
            }
            if (isset($track['unlock']) && !isset($seen[$track['unlock']['track_id']])) {
                throw new DraftError('invalid_value', "$where/unlock/track_id", hint: 'Eine Strecke darf nur eine vorherige Strecke als Freischaltziel verwenden.');
            }
            $seen[$id] = true;
        }
    }

}
