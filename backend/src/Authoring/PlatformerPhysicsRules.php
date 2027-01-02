<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Mcp\ContentSchemaCatalog;

final class PlatformerPhysicsRules
{
    private const RESERVED_PREFIXES = ['terrain_', 'platformer_', 'staff_', 'anchor_', 'grip_'];
    private const RESERVED_MATERIALS = ['platformer_terrain', 'platformer_player', 'platformer_staff'];

    public static function check(array $config, string $path): void
    {
        $p = $config['physics_profile'];
        $path .= '/physics_profile';
        $schema = ContentSchemaCatalog::describe('mission', 2)['schema'];
        if (($p['version'] ?? null) === 2) {
            self::checkV2($p, $config, $path, $schema);

            return;
        }
        DefinitionSchema::validate($schema->{'$defs'}, 'platformer_physics_profile_v1', $p, $path);
        $w = $p['world'];
        PhysicsCoreRules::check($w, "$path/world");
        $require = static function (bool $valid) use ($path): void {
            if (!$valid) {
                throw new DraftError('invalid_value', $path);
            }
        };
        $require(empty($config['gates']) && empty($config['spells']) && $w['gravity']['x'] == 0 && $w['gravity']['y'] == 22);
        $rows = $config['level'];
        $width = strlen($rows[0]);
        $height = count($rows);
        foreach ($rows as $row) {
            $require(preg_match('/^[.#STCo*$]+$/D', $row) === 1);
        }
        $bodies = [];
        $dynamic = 0;
        foreach ($w['materials'] as $mat) {
            $require($mat['id'] !== 'platformer_terrain');
        }
        $require(count($w['materials']) < 32);
        $materials = array_column($w['materials'], 'id');
        $materials[] = 'platformer_terrain';
        $soundMaterials = [];
        foreach ($p['contact_sounds'] ?? [] as $sound) {
            $m = $sound['material'];
            $require(in_array($m, $materials, true) && !isset($soundMaterials[$m]) &&
                (isset($sound['impact_sound_asset_id']) || isset($sound['slide_sound_asset_id']) || isset($sound['joint_sound_asset_id'])));
            $soundMaterials[$m] = true;
        }
        foreach ($w['bodies'] as $b) {
            $require($b['kind'] !== 'kinematic' && in_array($b['shape']['kind'], ['box','circle'], true) &&
                !str_starts_with($b['id'], 'terrain_') && $b['position']['x'] >= 0 && $b['position']['x'] <= $width / 2 &&
                $b['position']['y'] >= 0 && $b['position']['y'] <= $height / 2 && (empty($b['sensor']) || $b['kind'] === 'static'));
            $bodies[$b['id']] = $b;
            if ($b['kind'] === 'dynamic') {
                ++$dynamic;
            }
        }
        $require($dynamic > 0);
        $art = [];
        foreach ($p['art'] as $a) {
            $require(isset($bodies[$a['body']]) && !isset($art[$a['body']]));
            $art[$a['body']] = true;
        }
        foreach ($bodies as $id => $b) {
            $require(isset($art[$id]) || ($b['kind'] === 'static' && !empty($b['sensor']) && ($b['collision']['mask'] ?? -1) === 0));
        }
        foreach ($p['exit_sensors'] as $id) {
            $require(isset($bodies[$id],$art[$id]) && !empty($bodies[$id]['sensor']) && ($bodies[$id]['collision']['mask'] ?? -1) !== 0);
        }
        $require(count(array_unique($p['exit_sensors'])) === count($p['exit_sensors']));
        $require(self::rectangles($rows) + count($bodies) <= 96);
    }

    private static function checkV2(array $p, array $config, string $path, \stdClass $schema): void
    {
        DefinitionSchema::validate($schema->{'$defs'}, 'platformer_physics_profile_v2', $p, $path);
        $w = $p['world'];
        PhysicsCoreRules::check($w, "$path/world");
        $require = static function (bool $valid, string $suffix = '') use ($path): void {
            if (!$valid) {
                throw new DraftError('invalid_value', $path . $suffix);
            }
        };
        $require(empty($config['gates']) && empty($config['spells']) && $w['gravity']['x'] == 0 && $w['gravity']['y'] == 22);
        $rows = $config['level'];
        $width = strlen($rows[0]);
        $height = count($rows);
        foreach ($rows as $row) {
            $require(preg_match('/^[.#STCo*$]+$/D', $row) === 1, '/level');
        }
        $halfWidth = $width / 2;
        $halfHeight = $height / 2;
        $require(count($w['materials']) < 32, '/world/materials');
        $materials = array_column($w['materials'], 'id');
        foreach ($materials as $id) {
            $require(!in_array($id, self::RESERVED_MATERIALS, true), '/world/materials');
        }
        $soundMaterials = [];
        $allowedSoundMaterials = array_merge($materials, ['platformer_terrain', 'platformer_player', 'platformer_staff']);
        foreach ($p['contact_sounds'] ?? [] as $index => $sound) {
            $m = $sound['material'];
            $require(in_array($m, $allowedSoundMaterials, true) && !isset($soundMaterials[$m]) &&
                (isset($sound['impact_sound_asset_id']) || isset($sound['slide_sound_asset_id']) || isset($sound['joint_sound_asset_id'])), "/contact_sounds/$index");
            $soundMaterials[$m] = true;
        }
        $bodies = [];
        foreach ($w['bodies'] as $index => $b) {
            $id = $b['id'];
            $reserved = false;
            foreach (self::RESERVED_PREFIXES as $prefix) {
                $reserved = $reserved || str_starts_with($id, $prefix);
            }
            $require(!$reserved && in_array($b['kind'], ['static','dynamic','kinematic'], true) &&
                in_array($b['shape']['kind'], ['box','circle'], true) &&
                $b['position']['x'] >= 0 && $b['position']['x'] <= $halfWidth &&
                $b['position']['y'] >= 0 && $b['position']['y'] <= $halfHeight &&
                (empty($b['sensor']) || $b['kind'] === 'static'), "/world/bodies/$index");
            $bodies[$id] = $b;
        }
        $art = [];
        foreach ($p['art'] as $index => $a) {
            $require(isset($bodies[$a['body']]) && !isset($art[$a['body']]), "/art/$index");
            $art[$a['body']] = true;
        }
        foreach ($bodies as $id => $b) {
            $require(isset($art[$id]) || ($b['kind'] === 'static' && !empty($b['sensor']) && ($b['collision']['mask'] ?? -1) === 0), '/art');
        }
        $movement = $p['movement'];
        $actions = $movement['actions'];
        $require(in_array('move', $actions, true) && in_array('jump', $actions, true), '/movement/actions');
        $require(($movement['tool'] === 'none') === !in_array('tool', $actions, true), '/movement/actions');
        if ($movement['tool'] === 'rope') {
            $require(isset($movement['rope']) && !isset($movement['staff']), '/movement');
        } elseif ($movement['tool'] === 'staff') {
            $require(isset($movement['staff']) && !isset($movement['rope']) && $movement['staff']['min_length'] <= $movement['staff']['max_length'], '/movement');
        } else {
            $require(!isset($movement['rope']) && !isset($movement['staff']), '/movement');
        }
        $gripIds = [];
        foreach ($p['grips'] as $index => $grip) {
            $require(!isset($gripIds[$grip['id']]), "/grips/$index/id");
            $gripIds[$grip['id']] = true;
            self::checkLocalOrWorld($grip, $bodies, $halfWidth, $halfHeight, $require, "/grips/$index");
        }
        $anchors = [];
        $injected = 1;
        foreach ($p['anchors'] as $index => $anchor) {
            $require(!isset($anchors[$anchor['id']]), "/anchors/$index/id");
            self::checkLocalOrWorld($anchor, $bodies, $halfWidth, $halfHeight, $require, "/anchors/$index");
            if (isset($anchor['position'])) {
                ++$injected;
                $require(!in_array($anchor['mode'], ['pull','push','carry'], true), "/anchors/$index/mode");
            } else {
                $body = $bodies[$anchor['body']] ?? null;
                $require($body !== null, "/anchors/$index/body");
                if (in_array($anchor['mode'], ['pull','push'], true)) {
                    $require($body['kind'] === 'dynamic', "/anchors/$index/mode");
                }
                if ($anchor['mode'] === 'carry') {
                    $require($body['kind'] !== 'static', "/anchors/$index/mode");
                }
            }
            $anchors[$anchor['id']] = $anchor;
        }
        foreach ($p['grips'] as $grip) {
            if (isset($grip['position'])) {
                ++$injected;
            }
        }
        foreach ($p['one_way_bodies'] ?? [] as $i => $id) {
            $body = $bodies[$id] ?? null;
            $slide = false;
            foreach ($w['joints'] as $joint) {
                if ($joint['kind'] === 'slider' && in_array($id, [$joint['a'], $joint['b']], true)) {
                    $other = $bodies[$joint['a'] === $id ? $joint['b'] : $joint['a']] ?? null;
                    $slide = $slide || ($other['kind'] ?? '') === 'static';
                }
            }
            $require($body !== null && ($body['kind'] !== 'dynamic' || $slide) && empty($body['sensor']) && $body['shape']['kind'] === 'box' && abs($body['rotation'] ?? 0) < 1e-6, "/one_way_bodies/$i");
        }
        foreach ($p['rotating_rider_bodies'] ?? [] as $i => $id) {
            $body = $bodies[$id] ?? null;
            $require($body !== null && $body['kind'] !== 'static' && empty($body['sensor']) && $body['shape']['kind'] === 'box' && !in_array($id, $p['one_way_bodies'] ?? [], true), "/rotating_rider_bodies/$i");
        }
        $pathIds = [];
        $pathBodies = [];
        foreach ($p['paths'] as $index => $path) {
            $require(!isset($pathIds[$path['id']]), "/paths/$index/id");
            $pathIds[$path['id']] = true;
            $require(!isset($pathBodies[$path['body']]), "/paths/$index/body");
            $pathBodies[$path['body']] = true;
            $body = $bodies[$path['body']] ?? null;
            $require($body !== null && $body['kind'] === 'kinematic', "/paths/$index/body");
            $points = $path['points'];
            $first = $points[0];
            $require(abs($body['position']['x'] - $first['x']) < 1e-6 && abs($body['position']['y'] - $first['y']) < 1e-6, "/paths/$index/points/0");
            for ($i = 0;$i < count($points);++$i) {
                $point = $points[$i];
                $require($point['x'] >= 0 && $point['x'] <= $halfWidth && $point['y'] >= 0 && $point['y'] <= $halfHeight, "/paths/$index/points/$i");
                if ($i > 0) {
                    $previous = $points[$i - 1];
                    $require(hypot($point['x'] - $previous['x'], $point['y'] - $previous['y']) > 0.01, "/paths/$index/points/$i");
                }
            }
        }
        $switchIds = [];
        foreach ($p['switches'] as $index => $switch) {
            $require(!isset($switchIds[$switch['id']]), "/switches/$index/id");
            $switchIds[$switch['id']] = true;
            $anchor = $anchors[$switch['anchor']] ?? null;
            $require($anchor !== null && $anchor['mode'] === 'pull', "/switches/$index/anchor");
        }
        $plateSensors = [];
        foreach ($p['plates'] ?? [] as $index => $plate) {
            $require(!isset($switchIds[$plate['id']]) && !isset($plateSensors[$plate['sensor']]), "/plates/$index/id");
            $sensor = $bodies[$plate['sensor']] ?? null;
            $require($sensor !== null && !empty($sensor['sensor']) && ($sensor['collision']['mask'] ?? -1) !== 0 && isset($art[$plate['sensor']]), "/plates/$index/sensor");
            $switchIds[$plate['id']] = true;
            $plateSensors[$plate['sensor']] = true;
        }
        foreach ($p['paths'] as $index => $path) {
            if (!isset($path['requires'])) {
                continue;
            }
            $condition = $path['requires'];
            $listedSwitches = $condition['switches'] ?? [];
            $listedTargets = $condition['targets'] ?? [];
            $require(count($listedSwitches) + count($listedTargets) >= 1, "/paths/$index/requires");
            foreach ($listedSwitches as $switchId) {
                $require(isset($switchIds[$switchId]), "/paths/$index/requires/switches");
            }
            foreach ($listedTargets as $target) {
                $body = $bodies[$target] ?? null;
                $require($body !== null && !empty($body['sensor']) && ($body['collision']['mask'] ?? -1) !== 0 && isset($art[$target]), "/paths/$index/requires/targets");
            }
        }
        $exitIds = [];
        $exitSensors = [];
        foreach ($p['exits'] as $index => $exit) {
            $require(!isset($exitIds[$exit['id']]) && !isset($exitSensors[$exit['sensor']]), "/exits/$index/id");
            $exitIds[$exit['id']] = true;
            $exitSensors[$exit['sensor']] = true;
            $sensor = $bodies[$exit['sensor']] ?? null;
            $require($sensor !== null && !empty($sensor['sensor']) && ($sensor['collision']['mask'] ?? -1) !== 0 && isset($art[$exit['sensor']]), "/exits/$index/sensor");
        }
        foreach ($p['exits'] as $index => $exit) {
            foreach ($exit['alternatives'] ?? [] as $altIndex => $alternative) {
                $listedSwitches = $alternative['switches'] ?? [];
                $listedTargets = $alternative['targets'] ?? [];
                $require(count($listedSwitches) + count($listedTargets) >= 1 && count($listedSwitches) <= 8 && count($listedTargets) <= 8, "/exits/$index/alternatives/$altIndex");
                $require(count(array_unique($listedSwitches)) === count($listedSwitches) && count(array_unique($listedTargets)) === count($listedTargets), "/exits/$index/alternatives/$altIndex");
                foreach ($listedSwitches as $switchId) {
                    $require(isset($switchIds[$switchId]), "/exits/$index/alternatives/$altIndex/switches");
                }
                foreach ($listedTargets as $target) {
                    $body = $bodies[$target] ?? null;
                    $require($body !== null && !empty($body['sensor']) && ($body['collision']['mask'] ?? -1) !== 0 && isset($art[$target]), "/exits/$index/alternatives/$altIndex/targets");
                }
            }
        }
        $breakIds = [];
        $breakJoints = [];
        $jointIds = array_column($w['joints'], 'id');
        foreach ($p['breaks'] ?? [] as $index => $break) {
            $require(!isset($breakIds[$break['id']]) && !isset($breakJoints[$break['joint']]) && in_array($break['joint'], $jointIds, true) &&
                is_int($break['at_tick']) && $break['at_tick'] >= 1 && $break['at_tick'] <= 54000, "/breaks/$index");
            $breakIds[$break['id']] = true;
            $breakJoints[$break['joint']] = true;
        }
        $jointsById = array_column($w['joints'], null, 'id');
        $require(count($breakIds) + count($p['contact_breaks'] ?? []) <= 4, '/contact_breaks');
        foreach ($p['contact_breaks'] ?? [] as $index => $break) {
            $joint = $jointsById[$break['joint']] ?? null;
            $body = $bodies[$break['body']] ?? null;
            $other = $bodies[$break['other'] ?? ''] ?? null;
            $require(!isset($breakIds[$break['id']]) && !isset($breakJoints[$break['joint']]) && $joint !== null && $body !== null && $body['kind'] === 'dynamic' && empty($body['sensor']) && in_array($body['id'], [$joint['a'], $joint['b']], true), "/contact_breaks/$index");
            $require(!isset($break['other']) || ($other !== null && $other['id'] !== $body['id'] && empty($other['sensor'])), "/contact_breaks/$index/other");
            $breakIds[$break['id']] = true;
            $breakJoints[$break['joint']] = true;
        }
        $brakeIds = [];
        $brakeJoints = [];
        foreach ($p['motor_brakes'] ?? [] as $index => $brake) {
            $joint = $jointsById[$brake['joint']] ?? null;
            $lever = $bodies[$brake['lever']] ?? null;
            $anchored = false;
            foreach ($w['joints'] as $pivot) {
                if ($pivot['kind'] === 'hinge' && in_array($brake['lever'], [$pivot['a'], $pivot['b']], true)) {
                    $frame = $bodies[$pivot['a'] === $brake['lever'] ? $pivot['b'] : $pivot['a']] ?? null;
                    $anchored = $anchored || ($frame['kind'] ?? '') === 'static';
                }
            }
            $require(!isset($brakeIds[$brake['id']]) && !isset($brakeJoints[$brake['joint']]) && !isset($breakJoints[$brake['joint']]) && $joint !== null && $joint['kind'] === 'hinge' && isset($joint['motor']) && $lever !== null && $lever['kind'] === 'dynamic' && empty($lever['sensor']) && $anchored && !in_array($lever['id'], [$joint['a'], $joint['b']], true), "/motor_brakes/$index");
            $require($brake['direction'] === 'positive' ? $brake['engage_angle'] > $brake['release_angle'] : $brake['engage_angle'] < $brake['release_angle'], "/motor_brakes/$index/engage_angle");
            $brakeIds[$brake['id']] = true;
            $brakeJoints[$brake['joint']] = true;
        }
        if (isset($p['fluid'])) {
            $water = $p['fluid']['water'];
            $lastTick = -1;
            foreach ($water['level'] ?? [] as $levelIndex => $point) {
                $require(is_int($point['tick']) && $point['tick'] > $lastTick, "/fluid/water/level/$levelIndex/tick");
                $lastTick = $point['tick'];
            }
            if (isset($water['waves'])) {
                $waveIds = [];
                $hasPhysical = false;
                foreach ($water['waves'] as $waveIndex => $wave) {
                    $require(!isset($waveIds[$wave['id']]), "/fluid/water/waves/$waveIndex/id");
                    $waveIds[$wave['id']] = true;
                    $hasPhysical = $hasPhysical || $wave['physical'];
                }
                $require($hasPhysical, '/fluid/water/waves');
            }
            $right = -INF;
            $flowIds = [];
            foreach ($water['flows'] ?? [] as $flowIndex => $flow) {
                $require(!isset($flowIds[$flow['id']]) && $flow['from_x'] < $flow['to_x'] && $flow['from_x'] >= $right, "/fluid/water/flows/$flowIndex");
                $flowIds[$flow['id']] = true;
                $right = $flow['to_x'];
            }
            $floaterBodies = [];
            foreach ($p['fluid']['floaters'] ?? [] as $floaterIndex => $floater) {
                $body = $bodies[$floater['body']] ?? null;
                $require(!isset($floaterBodies[$floater['body']]) && $body !== null && $body['kind'] === 'dynamic' && empty($body['sensor']), "/fluid/floaters/$floaterIndex/body");
                $floaterBodies[$floater['body']] = true;
            }
        }
        if ($movement['tool'] === 'staff') {
            $injected += 2;
        }
        $require(self::rectangles($rows) + count($bodies) + $injected <= 96, '/world/bodies');
    }

    private static function checkLocalOrWorld(array $entry, array $bodies, float $halfWidth, float $halfHeight, callable $require, string $suffix): void
    {
        $hasPosition = isset($entry['position']);
        $hasBody = isset($entry['body']) && isset($entry['local']);
        $require($hasPosition !== $hasBody && (!isset($entry['body']) === !isset($entry['local'])), "$suffix/position");
        if ($hasPosition) {
            $require($entry['position']['x'] >= 0 && $entry['position']['x'] <= $halfWidth &&
                $entry['position']['y'] >= 0 && $entry['position']['y'] <= $halfHeight, "$suffix/position");
        } else {
            $require(isset($bodies[$entry['body']]), "$suffix/body");
        }
    }

    private static function rectangles(array $rows): int
    {
        $width = strlen($rows[0]);
        $height = count($rows);
        $used = [];
        $rects = 0;
        $solid = static function (int $x, int $y) use (&$used, $rows, $width): bool {
            return ($rows[$y][$x] ?? '') === '#' && !isset($used[$y * $width + $x]);
        };
        for ($y = 0;$y < $height;$y++) {
            for ($x = 0;$x < $width;$x++) {
                if (!$solid($x, $y)) {
                    continue;
                }
                $rw = 1;
                $rh = 1;
                while ($rw < 200 && $solid($x + $rw, $y)) {
                    ++$rw;
                }
                while ($rh < 200) {
                    for ($i = 0;$i < $rw;$i++) {
                        if (!$solid($x + $i, $y + $rh)) {
                            break 2;
                        }
                    }
                    ++$rh;
                }
                for ($j = 0;$j < $rh;$j++) {
                    for ($i = 0;$i < $rw;$i++) {
                        $used[($y + $j) * $width + $x + $i] = true;
                    }
                }
                ++$rects;
            }
        }

        return $rects;
    }

    public static function validReplay(mixed $raw): bool
    {
        if (!is_string($raw) || strlen($raw) > 96000) {
            return false;
        }
        $r = json_decode($raw, true);
        if (!is_array($r)) {
            return false;
        }
        if (($r['version'] ?? null) === 2) {
            return self::validReplayV2($r);
        }
        if (count($r) !== 4 || ($r['version'] ?? null) !== 1 ||
           !is_string($r['hash'] ?? null) || preg_match('/^[a-f0-9]{64}$/D', $r['hash']) !== 1 ||
           !is_int($r['ticks'] ?? null) || $r['ticks'] < 0 || $r['ticks'] > 54000 ||
           !is_array($r['pushes'] ?? null) || !array_is_list($r['pushes']) || count($r['pushes']) > 1000) {
            return false;
        }
        $last = -1;
        foreach ($r['pushes'] as $a) {
            if (!is_array($a) || !array_is_list($a) || count($a) !== 6 || !is_int($a[0]) || $a[0] <= $last || $a[0] >= $r['ticks'] || $a[0] % 3 !== 0 ||
               !is_string($a[1]) || preg_match('/^[a-zA-Z0-9_-]{1,48}$/D', $a[1]) !== 1 ||
               !in_array($a[2], [-1,1,2], true) || !is_int($a[3]) || $a[3] < 1 || $a[3] > 100 ||
               !is_int($a[4]) || abs($a[4]) > 512000 || !is_int($a[5]) || abs($a[5]) > 512000) {
                return false;
            }
            $last = $a[0];
        }

        return count($r['pushes']) < 1000 || $last + 1 === $r['ticks'];
    }

    private static function validReplayV2(array $r): bool
    {
        $keys = array_keys($r);
        sort($keys);
        if ($keys !== ['hash','inputs','start','ticks','version'] ||
           !is_string($r['hash'] ?? null) || preg_match('/^[a-f0-9]{64}$/D', $r['hash']) !== 1 ||
           !is_int($r['ticks'] ?? null) || $r['ticks'] < 0 || $r['ticks'] > 54000) {
            return false;
        }
        $start = $r['start'] ?? null;
        if (!is_array($start) || !array_is_list($start) || count($start) !== 2 ||
           !is_int($start[0]) || !is_int($start[1]) || $start[0] < 0 || $start[0] > 159 || $start[1] < 0 || $start[1] > 39) {
            return false;
        }
        $inputs = $r['inputs'] ?? null;
        if (!is_array($inputs) || !array_is_list($inputs) || count($inputs) > 4000) {
            return false;
        }
        $last = 0;
        foreach ($inputs as $item) {
            if (!is_array($item) || !array_is_list($item) || count($item) !== 5 ||
               !is_int($item[0]) || !is_int($item[1]) || !is_int($item[2]) || !is_int($item[3]) || !is_int($item[4])) {
                return false;
            }
            [$tick, $qx, $qy, $mode, $flags] = $item;
            if ($tick <= $last || $tick > $r['ticks'] || abs($qx) > 8 || abs($qy) > 8 || $mode < 0 || $mode > 8 || $flags < 0 || $flags > 7) {
                return false;
            }
            $last = $tick;
        }

        return true;
    }
}
