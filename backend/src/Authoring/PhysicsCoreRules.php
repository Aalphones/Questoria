<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Mcp\ContentSchemaCatalog;

/** Shared 2D authoring contract, enabled only by a real implementing event profile. */
final class PhysicsCoreRules
{
    public static function check(array $config, string $path): void
    {
        $schema = ContentSchemaCatalog::describe('mission', 2)['schema'];
        DefinitionSchema::validate($schema->{'$defs'}, 'physics_world2d', $config, $path);
        $materials = [];
        foreach ($config['materials'] as $i => $material) {
            $id = $material['id'];
            if (isset($materials[$id])) {
                throw new DraftError('duplicate_id', "$path/materials/$i/id");
            }
            $materials[$id] = true;
        }
        $bodies = [];
        $active = 0;
        foreach ($config['bodies'] as $i => $body) {
            $id = $body['id'];
            if (isset($bodies[$id])) {
                throw new DraftError('duplicate_id', "$path/bodies/$i/id");
            }
            if (!isset($materials[$body['material']])) {
                throw new DraftError('invalid_value', "$path/bodies/$i/material");
            }
            if ($body['kind'] !== 'static') {
                ++$active;
            }
            if ($body['kind'] !== 'dynamic' && isset($body['mass'])) {
                throw new DraftError('invalid_value', "$path/bodies/$i/mass");
            }
            if ($body['shape']['kind'] === 'polyline') {
                if ($body['kind'] !== 'static' || ($body['sensor'] ?? false)) {
                    throw new DraftError('invalid_value', "$path/bodies/$i/shape");
                }
                $vertices = $body['shape']['vertices'];
                for ($v = 1; $v < count($vertices); ++$v) {
                    $dx = $vertices[$v]['x'] - $vertices[$v - 1]['x'];
                    $dy = $vertices[$v]['y'] - $vertices[$v - 1]['y'];
                    if ($dx * $dx + $dy * $dy < 0.000025) {
                        throw new DraftError('invalid_value', "$path/bodies/$i/shape/vertices/$v");
                    }
                }
            }
            $bodies[$id] = $body['kind'];
        }
        if ($active > 64) {
            throw new DraftError('out_of_bounds', "$path/bodies");
        }
        $joints = [];
        $pulleys = 0;
        foreach ($config['joints'] as $i => $joint) {
            $id = $joint['id'];
            if (isset($joints[$id])) {
                throw new DraftError('duplicate_id', "$path/joints/$i/id");
            }
            $joints[$id] = true;
            $a = $joint['a'];
            $b = $joint['b'];
            if (!isset($bodies[$a], $bodies[$b]) || $a === $b || ($bodies[$a] !== 'dynamic' && $bodies[$b] !== 'dynamic')) {
                throw new DraftError('invalid_value', "$path/joints/$i");
            }
            if ($joint['kind'] === 'pulley') {
                if (++$pulleys > 4) {
                    throw new DraftError('out_of_bounds', "$path/joints/$i");
                }
                if ($bodies[$a] !== 'dynamic' || $bodies[$b] !== 'dynamic' || $joint['collide'] !== true) {
                    throw new DraftError('invalid_value', "$path/joints/$i");
                }
            }
            if ($joint['kind'] === 'slider') {
                $axis = $joint['axis'];
                if (abs($axis['x'] * $axis['x'] + $axis['y'] * $axis['y'] - 1) > 0.0001) {
                    throw new DraftError('invalid_value', "$path/joints/$i/axis");
                }
            }
            if (isset($joint['limits']) && $joint['limits'][0] > $joint['limits'][1]) {
                throw new DraftError('invalid_value', "$path/joints/$i/limits");
            }
        }
    }

    /** Generic save shape check: actual body references and configuration identity are checked during frontend reconstruction. */
    public static function validReplay(mixed $raw): bool
    {
        if (!is_string($raw) || strlen($raw) > 100_000) {
            return false;
        }
        try {
            $r = json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
            if (!is_array($r)) {
                return false;
            }
            $schema = ContentSchemaCatalog::describe('mission', 2)['schema'];
            DefinitionSchema::validate($schema->{'$defs'}, 'physics_replay2d', $r, '/physicsReplay');
            $prev = 0;
            $count = 0;
            $bytes = 0;
            foreach ($r['batches'] as $batch) {
                if ($batch['tick'] <= $prev || $batch['tick'] > $r['ticks']) {
                    return false;
                }
                $prev = $batch['tick'];
                $count += count($batch['actions']);
                $bytes += strlen(json_encode($batch, JSON_THROW_ON_ERROR)) + 1;
                if ($count > 8192 || $bytes > 99_744) {
                    return false;
                }
            }

            return true;
        } catch (DraftError|\JsonException) {
            return false;
        }
    }
}
