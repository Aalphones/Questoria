<?php

declare(strict_types=1);

namespace App\Authoring;

/** Declarative, media-free local-coordinate fragments. Only known shared platformer primitives can be composed. */
final class RegisteredPhysicsComponents
{
    private const ARRAYS = ['art', 'contact_sounds', 'rotating_rider_bodies', 'one_way_bodies', 'contact_breaks', 'motor_brakes', 'paths', 'plates', 'floaters'];

    public static function format(): array
    {
        return [
            'world' => 'materials, bodies, joints as in physics_world2d; body positions, pulley guides and path points local to instance origin',
            'art' => '[{body,slot,reaction_slot?}]; named media slots, never media IDs',
            'contact_sounds' => '[{material,impact?,slide?,joint?}]; named sound slots',
            'optional' => array_values(array_diff(self::ARRAYS, ['art', 'contact_sounds'])),
            'limits' => ['bodies' => 24, 'joints' => 12, 'materials' => 8, 'local_id_length' => 20, 'recipe_bytes' => 22000],
            'example' => ['world' => ['materials' => [['id' => 'wood', 'density' => 0.6, 'friction' => 0.8, 'restitution' => 0]],
                'bodies' => [['id' => 'beam', 'kind' => 'dynamic', 'position' => ['x' => 0, 'y' => 0], 'rotation' => 0, 'shape' => ['kind' => 'box', 'half' => ['x' => 1.1, 'y' => 0.15]], 'material' => 'wood']], 'joints' => []],
                'art' => [['body' => 'beam', 'slot' => 'beam_image']], 'rotating_rider_bodies' => ['beam'],
                'contact_sounds' => [['material' => 'wood', 'impact' => 'wood_impact']]],
        ];
    }

    private static function slot(mixed $value, string $path): string
    {
        if (!is_string($value) || !preg_match('/^[a-zA-Z0-9_-]{1,20}$/D', $value)) {
            throw new DraftError('invalid_mechanism', $path, hint: 'Kurzer lokaler Name (keine Medien-ID oder Dateipfade).');
        }
        return $value;
    }

    public static function validate(array $fragment): array
    {
        $path = '/recipe/fragment';
        if (array_diff(array_keys($fragment), ['world', ...self::ARRAYS]) || !is_array($fragment['world'] ?? null)
            || array_diff(array_keys($fragment['world']), ['materials', 'bodies', 'joints'])) {
            throw new DraftError('invalid_mechanism', $path);
        }
        foreach (['materials' => 8, 'bodies' => 24, 'joints' => 12] as $key => $limit) {
            $items = $fragment['world'][$key] ?? null;
            if (!is_array($items) || !array_is_list($items) || count($items) > $limit || ($key !== 'joints' && $items === [])) {
                throw new DraftError('invalid_mechanism', "$path/world/$key");
            }
            foreach ($items as $i => $item) {
                if (!is_array($item)) {
                    throw new DraftError('invalid_mechanism', "$path/world/$key/$i");
                }
                self::slot($item['id'] ?? null, "$path/world/$key/$i/id");
            }
        }
        foreach (self::ARRAYS as $key) {
            $items = $fragment[$key] ?? [];
            if (!is_array($items) || !array_is_list($items) || count($items) > 24) {
                throw new DraftError('invalid_mechanism', "$path/$key");
            }
        }
        $media = $sounds = [];
        foreach ($fragment['art'] ?? [] as $i => $entry) {
            if (!is_array($entry) || array_diff(array_keys($entry), ['body', 'slot', 'reaction_slot'])) {
                throw new DraftError('invalid_mechanism', "$path/art/$i");
            }
            self::slot($entry['body'] ?? null, "$path/art/$i/body");
            $media[self::slot($entry['slot'] ?? null, "$path/art/$i/slot")] = true;
            if (isset($entry['reaction_slot'])) {
                $media[self::slot($entry['reaction_slot'], "$path/art/$i/reaction_slot")] = true;
            }
        }
        foreach ($fragment['contact_sounds'] ?? [] as $i => $entry) {
            if (!is_array($entry) || array_diff(array_keys($entry), ['material', 'impact', 'slide', 'joint']) || count($entry) < 2) {
                throw new DraftError('invalid_mechanism', "$path/contact_sounds/$i");
            }
            self::slot($entry['material'] ?? null, "$path/contact_sounds/$i/material");
            foreach (array_diff_key($entry, ['material' => true]) as $slot) {
                $sounds[self::slot($slot, "$path/contact_sounds/$i")] = true;
            }
        }
        // Validate the same core schema and cross-reference rules used by authored levels. Local coordinates are
        // translated into the centre of a maximum-size synthetic room, with one mandatory ordinary exit sensor.
        $profile = ['version' => 2, 'world' => ['version' => 1, 'dimension' => 2, 'gravity' => ['x' => 0, 'y' => 22],
            'materials' => [['id' => 'sample_mat', 'density' => 1, 'friction' => 0.5, 'restitution' => 0]],
            'bodies' => [['id' => 'sample_exit', 'kind' => 'static', 'position' => ['x' => 79, 'y' => 10], 'rotation' => 0, 'shape' => ['kind' => 'box', 'half' => ['x' => 0.1, 'y' => 0.1]], 'material' => 'sample_mat', 'sensor' => true]], 'joints' => []],
            'art' => [['body' => 'sample_exit', 'sprite' => 'example.webp']], 'movement' => ['tool' => 'none', 'actions' => ['move', 'jump']],
            'grips' => [], 'anchors' => [], 'paths' => [], 'switches' => [], 'exits' => [['id' => 'sample_exit', 'sensor' => 'sample_exit']],
            'fluid' => ['water' => ['baseline' => 10], 'floaters' => []]];
        $fakeMedia = array_map(static fn (string $slot): string => $slot . '.webp', array_combine(array_keys($media), array_keys($media)));
        $fakeSounds = array_map(static fn (string $slot): string => $slot . '.wav', array_combine(array_keys($sounds), array_keys($sounds)));
        // Validate primitives before structural translation to give safe errors for malformed vectors.
        PhysicsCoreRules::check(['version' => 1, 'dimension' => 2, 'gravity' => ['x' => 0, 'y' => 22], ...$fragment['world']], "$path/world");
        self::append($profile, $fragment, 'component', ['x' => 40, 'y' => 10], $fakeMedia, $fakeSounds, $path);
        PlatformerPhysicsRules::check(['physics_profile' => $profile, 'level' => array_fill(0, 40, str_repeat('.', 160))], '/recipe/example');
        return ['media_slots' => array_keys($media), 'sound_slots' => array_keys($sounds)];
    }

    public static function append(array &$profile, array $fragment, string $prefix, array $position, array $media, array $sounds, string $path): void
    {
        $id = static fn (mixed $value): string => $prefix . '_' . self::slot($value, $path);
        $point = static function (mixed $value) use ($position, $path): array {
            if (!is_array($value) || array_keys($value) === [] || array_diff(array_keys($value), ['x', 'y']) || !is_numeric($value['x'] ?? null) || !is_numeric($value['y'] ?? null)) {
                throw new DraftError('invalid_mechanism', $path);
            }
            return ['x' => $position['x'] + $value['x'], 'y' => $position['y'] + $value['y']];
        };
        foreach ($fragment['world']['materials'] as $entry) {
            $profile['world']['materials'][] = [...$entry, 'id' => $id($entry['id'])];
        }
        foreach ($fragment['world']['bodies'] as $entry) {
            $profile['world']['bodies'][] = [...$entry, 'id' => $id($entry['id']), 'material' => $id($entry['material']), 'position' => $point($entry['position'])];
        }
        foreach ($fragment['world']['joints'] as $entry) {
            $joint = [...$entry, 'id' => $id($entry['id']), 'a' => $id($entry['a']), 'b' => $id($entry['b'])];
            foreach (['guideA', 'guideB'] as $guide) {
                if (isset($joint[$guide])) {
                    $joint[$guide] = $point($joint[$guide]);
                }
            }
            $profile['world']['joints'][] = $joint;
        }
        foreach ($fragment['art'] ?? [] as $entry) {
            $art = ['body' => $id($entry['body']), 'sprite' => $media[$entry['slot']] ?? throw new DraftError('invalid_mechanism', "$path/media")];
            if (isset($entry['reaction_slot'])) {
                $art['reaction'] = $media[$entry['reaction_slot']] ?? throw new DraftError('invalid_mechanism', "$path/media");
            }
            $profile['art'][] = $art;
        }
        foreach ($fragment['contact_sounds'] ?? [] as $entry) {
            $sound = ['material' => $id($entry['material'])];
            foreach (['impact', 'slide', 'joint'] as $key) {
                if (isset($entry[$key])) {
                    $sound[$key . '_sound_asset_id'] = $sounds[$entry[$key]] ?? throw new DraftError('invalid_mechanism', "$path/sounds");
                }
            }
            $profile['contact_sounds'][] = $sound;
        }
        foreach (['one_way_bodies', 'rotating_rider_bodies'] as $key) {
            foreach ($fragment[$key] ?? [] as $value) {
                $profile[$key][] = $id($value);
            }
        }
        foreach (['contact_breaks' => ['id', 'joint', 'body', 'other'], 'motor_brakes' => ['id', 'joint', 'lever'], 'plates' => ['id', 'sensor'], 'paths' => ['id', 'body'], 'floaters' => ['body']] as $key => $fields) {
            foreach ($fragment[$key] ?? [] as $entry) {
                if (!is_array($entry)) {
                    throw new DraftError('invalid_mechanism', "$path/$key");
                }
                foreach ($fields as $field) {
                    if (isset($entry[$field])) {
                        $entry[$field] = $id($entry[$field]);
                    }
                }
                if ($key === 'paths') {
                    if (!is_array($entry['points'] ?? null)) {
                        throw new DraftError('invalid_mechanism', "$path/paths");
                    }
                    $entry['points'] = array_map($point, $entry['points']);
                    if (isset($entry['requires'])) {
                        foreach (['switches', 'targets'] as $field) {
                            if (isset($entry['requires'][$field])) {
                                if (!is_array($entry['requires'][$field])) {
                                    throw new DraftError('invalid_mechanism', "$path/paths/requires");
                                }
                                $entry['requires'][$field] = array_map($id, $entry['requires'][$field]);
                            }
                        }
                    }
                }
                if ($key === 'floaters') {
                    if (!is_array($profile['fluid']['water'] ?? null)) {
                        throw new DraftError('invalid_mechanism', "$path/floaters", hint: 'Das Level benötigt fluid.water.');
                    }
                    $profile['fluid']['floaters'][] = $entry;
                } else {
                    $profile[$key][] = $entry;
                }
            }
        }
    }
}
