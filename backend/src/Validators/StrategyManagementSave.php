<?php

declare(strict_types=1);

namespace App\Validators;

/** Bounded management checkpoint format; replay verifies actual gameplay and balances. */
final class StrategyManagementSave
{
    private static function id(mixed $v): bool
    {
        return is_string($v) && preg_match('/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/D', $v) === 1 && !in_array($v, ['constructor','prototype'], true);
    }
    private static function n(mixed $v, int $min = 0, int $max = 1000000000): bool
    {
        return is_int($v) && $v >= $min && $v <= $max;
    }
    private static function keys(array $v, array $fields): bool
    {
        return array_diff(array_keys($v), $fields) === [];
    }
    private static function rows(mixed $v, int $max, callable $guard): bool
    {
        return is_array($v) && array_is_list($v) && count($v) <= $max && array_all($v, $guard);
    }
    private static function map(mixed $v, int $max, callable $guard): bool
    {
        return is_array($v) && count($v) <= $max && array_all(array_keys($v), static fn ($k) => self::id((string)$k)) && array_all($v, $guard);
    }
    private static function fields(array $v, array $keys, int $max = 1000000000): bool
    {
        return array_all($keys, static fn ($k) => self::n($v[$k] ?? null, 0, $max));
    }
    private static function materials(mixed $v): bool
    {
        return self::rows($v, 6, static fn ($r) => is_array($r) && self::keys($r, ['resource_id','amount']) && self::id($r['resource_id'] ?? null) && self::n($r['amount'] ?? null, 1, 10000000));
    }
    public static function valid(mixed $m): bool
    {
        if (!is_array($m) || !self::keys($m, ['version','analytics','market','cohorts','nextId','nextGroup','nextJob','arrivals','visitors','jobs','offers','tickets','reservations','contracts','refunds','ledger','arrived','departed','denied','served','revenue','expenses','refunded','satisfaction','ledgerCount']) || ($m['version'] ?? null) !== 1 || !self::fields($m, ['arrived','departed','denied','served','revenue','expenses','refunded','satisfaction','ledgerCount']) || $m['departed'] > $m['arrived'] || !array_all(['nextId','nextGroup','nextJob'], static fn ($k) => self::n($m[$k] ?? null, 1, 10000000))) {
            return false;
        }
        if (!self::map($m['arrivals'] ?? null, 24, static fn ($n) => self::n($n, 0, 10000)) || !self::map($m['reservations'] ?? null, 24, static fn ($n) => self::n($n, 0, 1000)) || !self::map($m['contracts'] ?? null, 24, static fn ($v) => in_array($v, ['open','done','blocked'], true)) || !self::map($m['offers'] ?? null, 24, static fn ($o) => is_array($o) && self::keys($o, ['open','price','served','lastWait','blocked']) && is_bool($o['open'] ?? null) && self::n($o['price'] ?? null, 0, 100000) && self::n($o['served'] ?? null) && self::n($o['lastWait'] ?? null, 0, 6000) && array_key_exists('blocked', $o) && ($o['blocked'] === null || is_string($o['blocked']) && strlen($o['blocked']) <= 48)) || !self::map($m['tickets'] ?? null, 24, static fn ($t) => is_array($t) && self::keys($t, ['sold','used']) && self::fields($t, ['sold','used'], 10000) && $t['used'] <= $t['sold'])) {
            return false;
        }
        if (!self::rows($m['visitors'] ?? null, 160, static function ($v) {
            if (!is_array($v) || !self::keys($v, ['id','group','profile','size','x','y','budget','needs','phase','target','queuedAt','nextMove','nextDecision','boundUntil','visits','idleSince','tickets','zones','reservation','avoidOffer','reason','counter','decision']) || !self::n($v['id'] ?? null, 1, 10000000) || !self::n($v['group'] ?? null, 1, 10000000) || !self::id($v['profile'] ?? null) || !self::n($v['size'] ?? null, 1, 20) || !self::fields($v, ['x','y'], 19) || (array_key_exists('counter', $v) && !self::n($v['counter'], 0, 11)) || !self::n($v['budget'] ?? null, 0, 20000000) || !self::fields($v, ['queuedAt','nextMove','nextDecision','boundUntil','idleSince'], 12000) || !self::n($v['visits'] ?? null, 0, 30) || !in_array($v['phase'] ?? null, ['seek','walk','queue','serving','exit','reunion'], true) || !is_string($v['reason'] ?? null) || strlen($v['reason']) > 160) {
                return false;
            }
            if (array_key_exists('decision', $v)) {
                $d = $v['decision'];
                $pos = ['needs','preference','reservation','ticket','quality','ambience'];
                $neg = ['price','distance','wait'];
                $all = [...$pos,...$neg];
                if (!is_array($d) || count($d) !== 11 || !self::keys($d, ['offer','score',...$all]) || !self::id($d['offer'] ?? null) || !self::n($d['score'] ?? null, -1000000000, 1000000000) || !self::fields($d, $all) ||
                    $d['score'] !== array_sum(array_map(static fn ($k) => $d[$k], $pos)) - array_sum(array_map(static fn ($k) => $d[$k], $neg))) {
                    return false;
                }
            }
            return array_all(['target' ,'reservation','avoidOffer'], static fn ($k) => array_key_exists($k, $v) && ($v[$k] === null || self::id($v[$k]))) && self::rows($v['needs'] ?? null, 6, static fn ($n) => self::n($n, 0, 1000)) && self::rows($v['zones'] ?? null, 24, self::id(...)) && self::rows($v['tickets'] ?? null, 24, static fn ($t) => is_array($t) && self::keys($t, ['id','expires','used','ref']) && self::id($t['id'] ?? null) && self::n($t['expires'] ?? null, 0, 12000) && is_bool($t['used'] ?? null) && (!array_key_exists('ref', $t) || is_string($t['ref']) && preg_match('/^ticket-[1-9]\d{0,7}-[1-9]\d{0,7}$/D', $t['ref']) === 1));
        })) {
            return false;
        }
        $ids = array_column($m['visitors'], null, 'id');
        $cohorts = array_key_exists('cohorts', $m) ? $m['cohorts'] : [];
        if (!self::rows($cohorts, 512, static fn ($r) => is_array($r) && self::keys($r, ['arrival','tick','groups','firstId','firstGroup','size']) &&
            count($r) === 6 && self::id($r['arrival'] ?? null) && self::n($r['tick'] ?? null, 0, 6000) && self::n($r['groups'] ?? null, 1, 10000) &&
            self::n($r['firstId'] ?? null, 1, 10000000) && self::n($r['firstGroup'] ?? null, 1, 10000000) && self::n($r['size'] ?? null, 1, 20))) {
            return false;
        }
        if (array_sum(array_column($cohorts, 'groups')) > 10000) {
            return false;
        }
        foreach (['firstId' => 'id','firstGroup' => 'group'] as $start => $field) {
            $ranges = $cohorts;
            usort($ranges, static fn ($a, $b) => $a[$start] <=> $b[$start]);
            $end = 0;
            foreach ($ranges as $r) {
                $last = $r[$start] + $r['groups'] - 1;
                if ($r[$start] <= $end || $last >= ($field === 'id' ? $m['nextId'] : $m['nextGroup'])) {
                    return false;
                }
                foreach ($m['visitors'] as $v) {
                    if ($v[$field] >= $r[$start] && $v[$field] <= $last) {
                        return false;
                    }
                }
                $end = $last;
            }
        }
        $ticketRefs = [];
        foreach ($m['visitors'] as $v) {
            foreach ($v['tickets'] as $t) {
                if (isset($t['ref'])) {
                    if (isset($ticketRefs[$t['ref']])) {
                        return false;
                    }$ticketRefs[$t['ref']] = true;
                }
            }
        }
        $aggregateGuests = array_sum(array_map(static fn ($r) => $r['groups'] * $r['size'], $cohorts));
        if (count($ids) !== count($m['visitors']) || $m['arrived'] - $m['departed'] !== array_sum(array_column($m['visitors'], 'size')) + $aggregateGuests) {
            return false;
        }
        if (!self::rows($m['jobs'] ?? null, 160, static fn ($j) => is_array($j) && self::keys($j, ['id','offer','visitors','places','remaining','step','paid','materials','paused','counter']) && self::n($j['id'] ?? null, 1, 10000000) && self::id($j['offer'] ?? null) && self::rows($j['visitors'] ?? null, 100, static fn ($n) => self::n($n, 1, 10000000)) && count($j['visitors']) > 0 && self::n($j['places'] ?? null, 1, 100) && self::n($j['remaining'] ?? null, 0, 6000) && self::n($j['step'] ?? null, 0, 12) && self::n($j['paid'] ?? null, 0, 10000000) && self::materials($j['materials'] ?? null) && is_bool($j['paused'] ?? null) && (!array_key_exists('counter', $j) || self::n($j['counter'], 0, 11)))) {
            return false;
        }
        $booked = [];
        $jobIds = [];
        $counterJobs = [];
        foreach ($m['jobs'] as $j) {
            if (isset($jobIds[$j['id']])) {
                return false;
            }$jobIds[$j['id']] = true;
            if (isset($j['counter'])) {
                $key = $j['offer'].':'.$j['counter'];
                if (isset($counterJobs[$key])) {
                    return false;
                }$counterJobs[$key] = true;
            }
            $places = 0;
            foreach ($j['visitors'] as $v) {
                if (isset($booked[$v]) || ($ids[$v]['phase'] ?? null) !== 'serving' || $ids[$v]['target'] !== $j['offer']) {
                    return false;
                }$booked[$v] = true;
                $places += $ids[$v]['size'];
            }if ($places !== $j['places']) {
                return false;
            }
        }
        foreach ($ids as $v) {
            if ($v['phase'] === 'serving' && !isset($booked[$v['id']])) {
                return false;
            }
        }
        if (!self::rows($m['ledger'] ?? null, 120, static fn ($r) => is_array($r) && self::keys($r, ['ref','tick','kind','amount','site']) && is_string($r['ref'] ?? null) && strlen($r['ref']) <= 100 && self::n($r['tick'] ?? null, 0, 6000) && in_array($r['kind'] ?? null, ['income','expense','refund','obligation','release'], true) && self::n($r['amount'] ?? null, 0, 10000000) && self::id($r['site'] ?? null)) || $m['ledgerCount'] < count($m['ledger']) || !self::rows($m['refunds'] ?? null, 160, static fn ($r) => is_array($r) && self::keys($r, ['site','materials']) && self::id($r['site'] ?? null) && self::materials($r['materials'] ?? null) && count($r['materials']) > 0)) {
            return false;
        }
        if (array_key_exists('market', $m)) {
            $market = $m['market'];
            if (!is_array($market) || !self::keys($market, ['period','ordinal','player','external','competitors','franchises','managers']) || !self::fields($market, ['ordinal','player','external']) || !self::n($market['period'] ?? null, 0, 300)) {
                return false;
            }
            foreach (['competitors' => ['served','periodServed','capital','revenue','costs'],'franchises' => ['gross','remainder','due','paid','period'],'managers' => ['spent','changes','next']] as $type => $fields) {
                if (!self::map($market[$type] ?? null, 12, static fn ($r) => is_array($r) && self::keys($r, $fields) && self::fields($r, $fields))) {
                    return false;
                }
            }
            if (array_sum(array_column($market['competitors'], 'served')) !== $market['external'] || !array_all($market['competitors'], static fn ($r) => $r['periodServed'] <= $r['served']) || !array_all($market['franchises'], static fn ($r) => $r['remainder'] < 100 && $r['period'] <= 300)) {
                return false;
            }
        }
        if (array_key_exists('analytics', $m)) {
            $a = $m['analytics'];
            if (!is_array($a) || !self::keys($a, ['credit','active','periods','offers','planned','demand','reputation','pending']) || !self::fields($a, ['planned','demand']) || !self::n($a['reputation'] ?? null, 0, 100) || !self::map($a['credit'] ?? null, 24, static fn ($n) => self::n($n, 0, 99)) || !self::map($a['active'] ?? null, 12, static fn ($n) => self::n($n, 0, 12000)) || !self::map($a['offers'] ?? null, 24, static fn ($r) => is_array($r) && self::keys($r, ['intent','budget','queue','served','revenue']) && self::fields($r, ['intent','budget','queue','served','revenue'])) || !self::rows($a['periods'] ?? null, 24, static fn ($r) => is_array($r) && self::keys($r, ['start','planned','demand','admitted','denied','served','revenue','expense','refund']) && self::n($r['start'] ?? null, 0, 6000) && self::fields($r, ['planned','demand','admitted','denied','served','revenue','expense','refund'])) || !self::rows($a['pending'] ?? null, 64, static fn ($r) => is_array($r) && self::keys($r, ['arrival','tick','groups']) && self::id($r['arrival'] ?? null) && self::n($r['tick'] ?? null, 0, 6000) && self::n($r['groups'] ?? null, 1, 10000))) {
                return false;
            }
            if (array_sum(array_column($a['pending'], 'groups')) > 10000 || $a['demand'] < $m['arrived'] + $m['denied'] + ($m['market']['external'] ?? 0)) {
                return false;
            }
            $prior = -1;
            foreach ($a['periods'] as $p) {
                if ($p['start'] <= $prior) {
                    return false;
                }$prior = $p['start'];
            }
        }
        return true;
    }
    public static function command(array $entry): bool
    {
        $kind = $entry['kind'] ?? null;
        $keys = ['kind','seq','tick'];
        return match($kind) {
            'management_offer' => self::keys($entry, [...$keys,'offer','open','price']) && self::id($entry['offer'] ?? null) && is_bool($entry['open'] ?? null) && self::n($entry['price'] ?? null, 0, 100000),
            'management_cancel' => self::keys($entry, [...$keys,'job']) && self::n($entry['job'] ?? null, 1, 10000000),
            'management_contract' => self::keys($entry, [...$keys,'contract']) && self::id($entry['contract'] ?? null),
            'management_campaign' => self::keys($entry, [...$keys,'campaign']) && self::id($entry['campaign'] ?? null),
            default => false,
        };
    }
}
