<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Mcp\ContentSchemaCatalog;

final class PlatformerPhysicsRules
{
    public static function check(array $config, string $path): void
    {
        $p = $config['physics_profile'];
        $path .= '/physics_profile';
        $schema = ContentSchemaCatalog::describe('mission', 2)['schema'];
        DefinitionSchema::validate($schema->{'$defs'}, 'platformer_physics_profile', $p, $path);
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
        $require($rects + count($bodies) <= 96);
    }

    public static function validReplay(mixed $raw): bool
    {
        if (!is_string($raw) || strlen($raw) > 96000) {
            return false;
        }
        $r = json_decode($raw, true);
        if (!is_array($r) || count($r) !== 4 || ($r['version'] ?? null) !== 1 ||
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
}
