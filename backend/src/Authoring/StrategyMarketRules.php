<?php

declare(strict_types=1);

namespace App\Authoring;

final class StrategyMarketRules
{
    public static function check(array $config, string $path, array $arrivals, array $offers): void
    {
        $market = $config['management']['market'] ?? null;
        if ($market === null) {
            return;
        }
        foreach (['competitors','franchises','managers'] as $kind) {
            $rows = VariantRules::unique($market[$kind] ?? [], 'id', "$path/$kind");
            foreach ($rows as $id => $row) {
                if (in_array($id, ['constructor','prototype'], true)) {
                    throw new DraftError('invalid_value', "$path/$kind");
                }
            }
        }
        foreach ($market['competitors'] ?? [] as $i => $r) {
            if (!isset($arrivals[$r['arrival']])) {
                throw new DraftError('unknown_reference', "$path/competitors/$i/arrival");
            }
        }
        $licensed = [];
        foreach ($market['franchises'] ?? [] as $i => $r) {
            foreach ($r['offers'] as $o) {
                if (!isset($offers[$o]) || isset($licensed[$o])) {
                    throw new DraftError('invalid_definition', "$path/franchises/$i/offers");
                }
                $licensed[$o] = true;
            }
        }
        $branches = array_column($config['operations']['sites'] ?? [], null, 'id');
        $managed = [];
        foreach ($market['managers'] ?? [] as $i => $r) {
            $o = $offers[$r['offer']] ?? null;
            $site = $branches[$r['site']] ?? null;
            if (!$o || !$site || isset($o['ticket_sale']) || !in_array($o['site'], $site['buildings'], true) || isset($managed[$r['offer']]) || $r['max_price'] < $r['min_price']) {
                throw new DraftError('invalid_definition', "$path/managers/$i");
            }
            $managed[$r['offer']] = true;
        }
    }
}
