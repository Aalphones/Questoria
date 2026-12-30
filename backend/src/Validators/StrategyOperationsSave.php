<?php

declare(strict_types=1);

namespace App\Validators;

/** Bounded wire-shape checks, with exact gameplay replay performed by the shared simulator. */
final class StrategyOperationsSave
{
    private static function id(mixed $v): bool
    {
        return is_string($v) && preg_match('/^[a-zA-Z_][a-zA-Z0-9_-]{0,47}$/D', $v) === 1 && !in_array($v, ['constructor','prototype','__proto__'], true);
    }
    private static function n(mixed $v, int $min = 0, int $max = 100000): bool
    {
        return is_int($v) && $v >= $min && $v <= $max;
    }
    private static function rows(mixed $v, int $max): bool
    {
        return is_array($v) && array_is_list($v) && count($v) <= $max && array_all($v, static fn ($row) => is_array($row));
    }
    private static function owner(mixed $v): bool
    {
        return $v === null || is_string($v) && preg_match('/^[a-zA-Z0-9_:.\-]{1,128}$/D', $v) === 1;
    }
    private static function strings(mixed $v, int $max): bool
    {
        return is_array($v) && array_is_list($v) && count($v) <= $max && array_all($v, static fn ($x) => is_string($x) && strlen($x) <= 128);
    }
    private static function point(array $row): bool
    {
        return self::n($row['x'] ?? null, 0, 127) && self::n($row['y'] ?? null, 0, 127);
    }
    private static function path(mixed $v): bool
    {
        return self::rows($v, 16384) && array_all($v, static fn ($p) => self::point($p));
    }
    private static function materials(mixed $v): bool
    {
        return self::rows($v, 96) && array_all($v, static fn ($p) => self::id($p['resource_id'] ?? null) && self::n($p['amount'] ?? null, 1));
    }
    public static function valid(mixed $o): bool
    {
        if (!is_array($o) || array_diff(array_keys($o), ['handovers','branches','workers','tasks','calendar','utility','vehicles','rides','furniture','revision','production','expenses','sales','receipts','drafts','nextId']) !== []
            || !self::rows($o['workers'] ?? null, 64) || !self::rows($o['tasks'] ?? null, 48) || !self::rows($o['calendar'] ?? null, 32)
            || !self::rows($o['vehicles'] ?? null, 24) || !self::rows($o['rides'] ?? null, 128) || !self::rows($o['revision'] ?? null, 24) || !self::rows($o['production'] ?? null, 48)
            || !is_array($o['utility'] ?? null) || !is_array($o['furniture'] ?? null) || count($o['furniture']) > 12
            || !is_array($o['expenses'] ?? null) || count($o['expenses']) > 40 || !is_array($o['sales'] ?? null) || count($o['sales']) > 40
            || !is_array($o['drafts'] ?? null) || count($o['drafts']) > 12 || !self::strings($o['receipts'] ?? null, 128) || !self::n($o['nextId'] ?? null, 1, 100000)) {
            return false;
        }
        if (array_key_exists('branches', $o)) {
            if (!is_array($o['branches']) || count($o['branches']) > 16) {
                return false;
            }
            foreach ($o['branches'] as $id => $r) {
                if (!self::id($id) || !is_array($r) || array_diff(array_keys($r), ['next','spent','staffMoves','orders','purchases','reason']) !== [] || !self::n($r['next'] ?? null, 0, 120000) || !self::n($r['spent'] ?? null, 0, 10000000) || !self::n($r['staffMoves'] ?? null) || !self::n($r['orders'] ?? null) || !self::n($r['purchases'] ?? null) || !array_key_exists('reason', $r) || $r['reason'] !== null && (!is_string($r['reason']) || strlen($r['reason']) > 48)) {
                    return false;
                }
            }
        }
        if (array_key_exists('handovers', $o)) {
            if (!self::rows($o['handovers'], 64)) {
                return false;
            }
            $owners = [];
            $workers = array_column($o['workers'], null, 'id');
            foreach ($o['handovers'] as $h) {
                if (!self::owner($h['owner'] ?? null) || empty($h['owner']) || isset($owners[$h['owner']]) || !self::id($h['site'] ?? null) || !self::n($h['remaining'] ?? null, 1, 600) || !self::strings($h['outgoing'] ?? null, 64) || !self::strings($h['incoming'] ?? null, 64) || count($h['outgoing']) !== count(array_unique($h['outgoing'])) || count($h['incoming']) !== count(array_unique($h['incoming']))) {
                    return false;
                }
                foreach ([...$h['incoming'],...$h['outgoing']] as $id) {
                    if (($workers[$id]['reservedBy'] ?? null) !== $h['owner']) {
                        return false;
                    }
                }$owners[$h['owner']] = true;
            }
        }
        foreach ($o['workers'] as $w) {
            if (!self::id($w['id'] ?? null) || !self::id($w['site'] ?? null) || !self::id($w['home'] ?? null) || !self::point($w)
                || !self::strings($w['qualifications'] ?? null, 32) || !self::owner($w['reservedBy'] ?? null) || (($w['carriedBy'] ?? null) !== null && !self::id($w['carriedBy'])) || !self::n($w['fatigue'] ?? null, 0, 1000)
                || !is_bool($w['paid'] ?? null) || !self::n($w['payDue'] ?? null, 0, 1000000) || !self::path($w['path'] ?? null) || !self::n($w['nextMove'] ?? null, 0, 1000000)) {
                return false;
            }
            if (($w['training'] ?? null) !== null && (!is_array($w['training']) || !self::id($w['training']['qualification'] ?? null) || !self::n($w['training']['remaining'] ?? null, 1))) {
                return false;
            }
        }
        foreach ($o['tasks'] as $t) {
            if (array_key_exists('waitSince', $t) && !self::n($t['waitSince'], 0, 100000) || array_key_exists('escalated', $t) && !is_bool($t['escalated'])) {
                return false;
            }
            if (!self::id($t['id'] ?? null) || !in_array($t['phase'] ?? '', ['pending','open','reserved','travel','onsite','work','blocked','done','cancelled'], true)
                || !self::strings($t['workers'] ?? null, 64) || !self::materials($t['materials'] ?? null) || !self::n($t['remaining'] ?? null) || !self::path($t['path'] ?? null)
                || !self::n($t['nextMove'] ?? null, 0, 1000000) || (($t['vehicle'] ?? null) !== null && !self::id($t['vehicle']))) {
                return false;
            }
        }
        foreach ($o['calendar'] as $e) {
            if (array_key_exists('prepared', $e) && !is_bool($e['prepared']) || array_key_exists('completedRuns', $e) && (!self::rows($e['completedRuns'], 32) || !array_all($e['completedRuns'], static fn ($r) => self::n($r['occurrence'] ?? null, 0, 31) && self::n($r['end'] ?? null, 0, 100000)) || count($e['completedRuns']) !== count(array_unique(array_column($e['completedRuns'], 'occurrence'))))) {
                return false;
            }
            if (!self::id($e['id'] ?? null) || !self::n($e['occurrence'] ?? null, 0, 31) || !self::n($e['planned'] ?? null, 0, 3200000)
                || !in_array($e['phase'] ?? '', ['scheduled','setup','open','teardown','followup','done','conflict','blocked','cancelled'], true)
                || !self::strings($e['workers'] ?? null, 64) || !self::materials($e['materials'] ?? null) || !self::n($e['remaining'] ?? null, -1, 100000)) {
                return false;
            }
        }
        foreach ($o['vehicles'] as $v) {
            if (array_key_exists('segment', $v) && (!self::n($v['segment'], 0, 19) || empty($v['track'])) || array_key_exists('clearanceUntil', $v) && !self::n($v['clearanceUntil'], 0, 1000000) || array_key_exists('track', $v) && !self::path($v['track']) || array_key_exists('trail', $v) && (!self::rows($v['trail'], 6) || !array_all($v['trail'], static fn ($p) => self::point($p)))) {
                return false;
            }
            if (!self::id($v['id'] ?? null) || !self::id($v['station'] ?? null) || !self::point($v) || !self::n($v['stationIndex'] ?? null, 0, 19) || !in_array($v['direction'] ?? null, [-1,1], true)
                || !in_array($v['phase'] ?? '', ['idle','dwell','moving','blocked','maintenance','reserved','returning'], true) || !self::owner($v['reservedBy'] ?? null) || !self::path($v['path'] ?? null)
                || !self::n($v['distance'] ?? null, 0, 1000000) || !self::n($v['nextMove'] ?? null, 0, 1000000) || !self::n($v['due'] ?? null, 0, 1000000) || !self::rows($v['cargo'] ?? null, 16) || !self::strings($v['rides'] ?? null, 128)) {
                return false;
            }
            foreach ($v['cargo'] as $p) {
                if (!self::id($p['source'] ?? null) || !self::id($p['target'] ?? null) || !self::id($p['resource_id'] ?? null) || !self::n($p['amount'] ?? null, 1)) {
                    return false;
                }
            }
        }
        $people = [];
        foreach ($o['rides'] as $r) {
            if (!self::id($r['id'] ?? null) || !self::owner($r['owner'] ?? null) || !self::id($r['route'] ?? null) || !self::id($r['from'] ?? null) || !self::id($r['to'] ?? null)
                || !self::strings($r['passengers'] ?? null, 40) || !in_array($r['state'] ?? '', ['waiting','onboard','arrived','cancelled'], true)) {
                return false;
            }
            if ($r['state'] === 'onboard' || $r['state'] === 'waiting') {
                foreach ($r['passengers'] as $p) {
                    if (isset($people[$p])) {
                        return false;
                    }$people[$p] = true;
                }
            }
        }
        foreach ($o['furniture'] as $site => $rows) {
            if (!self::id((string)$site) || !self::rows($rows, 48)) {
                return false;
            }
            foreach ($rows as $p) {
                if (!self::id($p['id'] ?? null) || !self::id($p['type'] ?? null) || !self::id($p['floor'] ?? null) || !self::point($p) || !in_array($p['rotation'] ?? null, [0,90,180,270], true) || !self::rows($p['uses'] ?? null, 100) || !self::n($p['cleanUntil'] ?? null, 0, 1000000)) {
                    return false;
                }
                foreach ($p['uses'] as $u) {
                    if (!self::owner($u['owner'] ?? null) || !self::n($u['count'] ?? null, 1, 100)) {
                        return false;
                    }
                }
            }
        }
        foreach ($o['revision'] as $r) {
            if (isset($r['source']) && (!is_array($r['source']) || count($r['source']) !== 2 || !self::projectSlot($r['source']['slot'] ?? null) || !self::n($r['source']['revision'] ?? null, 1, 1000000000))) {
                return false;
            }
            if (!self::id($r['product'] ?? null) || !self::n($r['revision'] ?? null, 1, 24) || !is_string($r['result'] ?? null) || strlen($r['result']) > 16000 || !self::materials($r['materials'] ?? null) || !self::n($r['unitCost'] ?? null, 0, 1000000) || !self::n($r['price'] ?? null)) {
                return false;
            }
        }
        foreach ($o['production'] as $p) {
            if (!self::id($p['id'] ?? null) || !self::id($p['product'] ?? null) || !self::n($p['revision'] ?? null, 1, 24) || !self::n($p['remaining'] ?? null) || !self::materials($p['materials'] ?? null) || !self::n($p['price'] ?? null) || !in_array($p['state'] ?? '', ['running','done','sold','cancelled'], true)) {
                return false;
            }
        }
        foreach (['expenses','sales'] as $field) {
            foreach ($o[$field] as $key => $v) {
                if (!self::id((string)$key) || !self::n($v, 0, 1000000000)) {
                    return false;
                }
            }
        }
        foreach ($o['drafts'] as $key => $v) {
            if (!self::id((string)$key) || !is_string($v) || strlen($v) > 16000) {
                return false;
            }
        }
        $u = $o['utility'];
        foreach (['links','enabled','stored','supplied','flow'] as $field) {
            if (!is_array($u[$field] ?? null) || count($u[$field]) > 160) {
                return false;
            }
        }
        foreach (['links','enabled'] as $field) {
            foreach ($u[$field] as $key => $v) {
                if (!self::id((string)$key) || !is_bool($v)) {
                    return false;
                }
            }
        }
        foreach (['stored','supplied','flow'] as $field) {
            foreach ($u[$field] as $key => $v) {
                if (!self::owner((string)$key) || !self::n($v, -100000, 100000)) {
                    return false;
                }
            }
        }
        return true;
    }
    private static function projectSlot(mixed $slot): bool
    {
        return is_string($slot) && preg_match('/^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/D', $slot) === 1 && !in_array($slot, ['__proto__', 'constructor', 'prototype'], true);
    }

    public static function command(mixed $a): bool
    {
        if (!is_array($a) || !is_string($a['type'] ?? null)) {
            return false;
        }
        $id = static fn (string $k): bool => self::id($a[$k] ?? null);
        $n = static fn (string $k, int $min = 0, int $max = 100000): bool => self::n($a[$k] ?? null, $min, $max);
        return match($a['type']) {
            'dispatch' => $id('task') && (!isset($a['workers']) || self::strings($a['workers'], 64)),
            'cancel_task' => $id('task'),
            'staff_site' => $id('worker') && $id('site'),
            'train' => $id('worker') && $id('qualification'),
            'calendar_delay' => $id('event') && $n('tick'),
            'calendar_cancel' => $id('event'),
            'utility_link' => $id('link') && is_bool($a['enabled'] ?? null),
            'utility_source' => $id('node') && is_bool($a['enabled'] ?? null),
            'vehicle_hold' => $id('vehicle') && is_bool($a['held'] ?? null),
            'furniture_place','furniture_move' => $id('building') && $id('part') && $id('floor') && $n('x', 0, 19) && $n('y', 0, 19) && in_array($a['rotation'] ?? null, [0,90,180,270], true),
            'furniture_remove' => $id('building') && $id('part'),
            'product_draft','product_revision' => $id('product') && is_string($a['result'] ?? null) && strlen($a['result']) <= 16000 && ($a['type'] === 'product_draft' || $n('price')),
            'product_import' => $id('product') && self::projectSlot($a['slot'] ?? null) && $n('revision', 1, 1000000000) && is_string($a['result'] ?? null) && strlen($a['result']) <= 16000 && $n('price'),
            'produce' => $id('product') && $n('revision', 1, 24),
            'cancel_production','sell' => $id('id'),
            default => false
        };
    }
}
