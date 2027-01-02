<?php

declare(strict_types=1);

namespace App\Authoring;

/** Code-owned authoring constructors. The stored profile uses the shared physics engine unchanged. */
final class PlatformerMechanisms
{
    private const VERSION = 1;

    private static function number(float $min, float $max, float $default): array
    {
        return ['type' => 'number', 'minimum' => $min, 'maximum' => $max, 'default' => $default];
    }

    private static function recipes(): array
    {
        return [
            'seesaw' => [
                'summary' => 'Wippe: echter Lastwechsel um ein festes Scharnier.',
                'parameters' => ['half_length' => self::number(0.7, 4, 1.8), 'half_height' => self::number(0.07, 0.3, 0.12), 'tilt_limit' => self::number(0.15, 0.9, 0.55), 'density' => self::number(0.2, 5, 0.6)],
                'art' => ['beam', 'pivot'], 'parts' => ['beam', 'pivot'], 'joints' => ['hinge'],
                'placement' => 'position ist die Scharniermitte; beide Enden benötigen freien Raum.',
            ],
            'paired_pulley' => [
                'summary' => 'Gegengewicht-Aufzug: zwei geführte dynamische Plattformen am selben physikalischen Seil.',
                'parameters' => ['spacing' => self::number(1.5, 8, 3), 'travel' => self::number(0.5, 6, 2), 'headroom' => self::number(0.5, 3, 1), 'half_width' => self::number(0.3, 1.5, 0.65), 'counterweight_half_width' => self::number(0.3, 1.5, 0.65), 'start_left_high' => ['type' => 'boolean', 'default' => true], 'damping' => self::number(0, 10, 0.3), 'half_height' => self::number(0.06, 0.3, 0.12), 'density' => self::number(0.2, 5, 0.8), 'counterweight_density' => self::number(0.2, 5, 1.1)],
                'art' => ['carrier', 'counterweight', 'guide'], 'parts' => ['carrier', 'counterweight', 'guide_a', 'guide_b'], 'joints' => ['rail_a', 'rail_b', 'rope'],
                'placement' => 'position ist linke obere Seilführung; zweite Führung rechts; Plattformen starten gegensinnig und bewegen sich darunter.',
            ],
            'gravity_cart' => [
                'summary' => 'Rollender Wagen: frei drehende Räder an dynamischem Fahrgestell; Antrieb nur durch Schwerkraft und Kontakt.',
                'parameters' => ['half_width' => self::number(0.5, 2, 0.85), 'half_height' => self::number(0.12, 0.5, 0.22), 'wheel_radius' => self::number(0.12, 0.45, 0.24), 'density' => self::number(0.2, 5, 0.75)],
                'art' => ['cart', 'wheel'], 'parts' => ['cart', 'wheel_left', 'wheel_right'], 'joints' => ['axle_left', 'axle_right'],
                'placement' => 'position ist Wagenmitte; Räder liegen unten. Geneigte echte Kollisionsstrecke vorsehen.',
            ],
            'floating_log' => [
                'summary' => 'Treibender Stamm: dynamischer Körper mit Auftrieb und Strömung des gemeinsamen Wassers.',
                'parameters' => ['half_length' => self::number(0.5, 3, 1.1), 'half_height' => self::number(0.1, 0.4, 0.22), 'mass' => self::number(0.1, 20, 1.2), 'drag' => self::number(0, 10, 2), 'buoyancy' => self::number(0.2, 3, 2)],
                'art' => ['log'], 'parts' => ['log'], 'joints' => [],
                'placement' => 'position auf Höhe der bereits deklarierten fluid.water Oberfläche; Strömungen und Wellengang kommen aus demselben Wasserprofil.',
            ],
            'impact_barrier' => [
                'summary' => 'Brechbare Sperre: tatsächlicher Kontaktimpuls löst das Scharnier einer Fallplatte.',
                'parameters' => ['half_width' => self::number(0.08, 0.5, 0.16), 'half_height' => self::number(0.3, 2, 0.8), 'density' => self::number(0.2, 5, 0.7), 'threshold' => self::number(0.1, 100, 8), 'min_speed' => self::number(0, 20, 1)],
                'art' => ['panel', 'mount'], 'parts' => ['panel', 'mount'], 'joints' => ['hinge'],
                'placement' => 'position ist Sperrenmitte; Befestigung oberhalb. Körper bleibt nach Auslösung physikalisch vorhanden.',
            ],
            'mechanical_brake' => [
                'summary' => 'Mechanische Bremse: beweglicher Hebel betätigt die begrenzte Null-Drehzahl-Bremse eines vorhandenen motorisierten Scharniers.',
                'parameters' => ['joint' => ['type' => 'string', 'pattern' => '^[a-zA-Z0-9_-]{1,48}$'], 'direction' => ['type' => 'string', 'enum' => ['positive', 'negative'], 'default' => 'positive'], 'half_length' => self::number(0.3, 1.5, 0.65), 'engage_angle' => self::number(0.15, 1.3, 0.55), 'release_angle' => self::number(0, 0.8, 0.2), 'max_force' => self::number(1, 500, 60), 'factor' => self::number(1, 100, 20)],
                'art' => ['lever', 'pivot'], 'parts' => ['lever', 'pivot'], 'joints' => ['lever_hinge'],
                'placement' => 'position ist Hebeldrehpunkt; Hebel hängt anfangs nach unten und kehrt durch Schwerkraft zurück. joint bezeichnet ein bestehendes motorisiertes Scharnier; direction legt die Bremsrichtung fest.',
            ],
        ];
    }

    public static function catalog(?string $query = null): array
    {
        $result = [];
        foreach (self::recipes() as $id => $recipe) {
            if ($query !== null && $query !== '' && !str_contains(mb_strtolower($id . ' ' . $recipe['summary']), mb_strtolower($query))) {
                continue;
            }
            $result[] = ['id' => $id, 'version' => self::VERSION, 'summary' => $recipe['summary']];
        }
        return $result;
    }

    public static function describe(string $id, int $version): ?array
    {
        $r = self::recipes()[$id] ?? null;
        if ($r === null || $version !== self::VERSION) {
            return null;
        }
        $parameters = [];
        foreach ($r['parameters'] as $name => $rule) {
            if (isset($rule['default'])) {
                $parameters[$name] = $rule['default'];
            } else {
                $parameters[$name] = 'motor_joint';
            }
        }
        return ['id' => $id, 'version' => $version, ...$r, 'units' => 'Meter, Radiant, Y nach unten',
            'sound_slots' => ['impact', 'slide', 'joint'], 'id_prefix' => '<instance>_<part>',
            'example' => ['id' => 'demo', 'recipe' => $id, 'version' => $version, 'position' => ['x' => 6, 'y' => 3], 'parameters' => $parameters,
                'media' => array_combine($r['art'], array_map(static fn (string $slot): string => $slot . '.webp', $r['art'])),
                'sounds' => ['impact' => 'impact.wav', 'joint' => 'joint.wav']],
        ];
    }

    /** Only explicit platformer authoring configs. Generated templates remain unsupported as in the stored schema. */
    public static function expandDefinition(string $kind, array &$definition, string $path, ?int $accountId = null): void
    {
        if ($kind === 'mission' && is_array($definition['events'] ?? null)) {
            foreach ($definition['events'] as $i => &$event) {
                if (is_array($event) && ($event['type'] ?? null) === 'platformer' && is_array($event['config'] ?? null)) {
                    self::expand($event['config'], "$path/events/$i/config", $accountId);
                }
            }
            unset($event);
        }
        if ($kind === 'platformer' && is_array($definition['variants'] ?? null)) {
            foreach ($definition['variants'] as $id => &$variant) {
                if (!is_array($variant)) {
                    continue;
                }
                if (is_array($variant['pool'] ?? null)) {
                    foreach ($variant['pool'] as $i => &$config) {
                        if (is_array($config)) {
                            self::expand($config, "$path/variants/$id/pool/$i", $accountId);
                        }
                    }
                    unset($config);
                } else {
                    self::expand($variant, "$path/variants/$id", $accountId);
                }
            }
            unset($variant);
        }
    }

    private static function expand(array &$config, string $path, ?int $accountId): void
    {
        if (!is_array($config['physics_profile'] ?? null) || !array_key_exists('mechanisms', $config['physics_profile'])) {
            return;
        }
        $p = &$config['physics_profile'];
        $path .= '/physics_profile/mechanisms';
        $instances = $p['mechanisms'];
        if (($p['version'] ?? null) !== 2 || !is_array($instances) || !array_is_list($instances) || count($instances) > 12
            || !is_array($p['world'] ?? null)) {
            throw new DraftError('invalid_mechanism', $path, hint: 'Bis zu zwölf Instanzen in einem Physikprofil Version 2.');
        }
        foreach (['materials', 'bodies', 'joints'] as $key) {
            if (!is_array($p['world'][$key] ?? null) || !array_is_list($p['world'][$key])) {
                throw new DraftError('invalid_mechanism', $path, hint: 'world benötigt Listen materials, bodies und joints.');
            }
        }
        foreach (['art', 'contact_sounds', 'rotating_rider_bodies', 'one_way_bodies', 'contact_breaks', 'motor_brakes', 'paths', 'plates'] as $key) {
            if (isset($p[$key]) && (!is_array($p[$key]) || !array_is_list($p[$key]))) {
                throw new DraftError('invalid_mechanism', $path);
            }
        }
        $ids = [];
        foreach ($instances as $i => $instance) {
            $at = "$path/$i";
            if (!is_array($instance) || array_diff(array_keys($instance), ['id', 'recipe', 'version', 'position', 'parameters', 'media', 'sounds'])
                || !is_string($instance['id'] ?? null) || !preg_match('/^[a-zA-Z0-9_-]{1,24}$/D', $instance['id'])
                || !is_string($instance['recipe'] ?? null) || ($instance['version'] ?? null) !== self::VERSION
                || isset($ids[$instance['id']]) || str_starts_with($instance['id'], 'terrain_') || str_starts_with($instance['id'], 'platformer_')
                || str_starts_with($instance['id'], 'staff_') || str_starts_with($instance['id'], 'anchor_') || str_starts_with($instance['id'], 'grip_')) {
                throw new DraftError('invalid_mechanism', $at, hint: 'Eindeutige kurze id, recipe und version aus get_physics_component verwenden.');
            }
            $ids[$instance['id']] = true;
            $r = self::recipes()[$instance['recipe']] ?? null;
            $pos = $instance['position'] ?? null;
            $params = $instance['parameters'] ?? [];
            $media = $instance['media'] ?? null;
            $sounds = $instance['sounds'] ?? [];
            if ($r === null && preg_match('/^physics_[0-9a-f]{32}$/D', $instance['recipe'])) {
                self::appendRegistered($p, $instance, $accountId, $at);
                continue;
            }
            if ($r === null || !is_array($pos) || array_diff(array_keys($pos), ['x', 'y']) || !self::finite($pos['x'] ?? null) || !self::finite($pos['y'] ?? null)
                || !is_array($params) || array_diff(array_keys($params), array_keys($r['parameters'])) || !is_array($media) || array_diff(array_keys($media), $r['art'])
                || !is_array($sounds) || array_diff(array_keys($sounds), ['impact', 'slide', 'joint'])) {
                throw new DraftError('invalid_mechanism', $at);
            }
            foreach ($r['parameters'] as $name => $rule) {
                $v = $params[$name] ?? $rule['default'] ?? null;
                if (($rule['type'] === 'number' && (!self::finite($v) || $v < $rule['minimum'] || $v > $rule['maximum']))
                    || ($rule['type'] === 'boolean' && !is_bool($v))
                    || ($rule['type'] === 'string' && (!is_string($v) || (isset($rule['pattern']) && !preg_match('~' . $rule['pattern'] . '~D', $v)) || (isset($rule['enum']) && !in_array($v, $rule['enum'], true))))) {
                    throw new DraftError('invalid_mechanism', "$at/parameters/$name");
                }
                $params[$name] = $v;
            }
            foreach ($r['art'] as $slot) {
                if (!is_string($media[$slot] ?? null) || !preg_match('/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|webp|jpg|jpeg)$/D', $media[$slot])) {
                    throw new DraftError('invalid_mechanism', "$at/media/$slot", hint: 'Registriertes freigestelltes Bildmedium angeben.');
                }
            }
            foreach ($sounds as $slot => $asset) {
                if (!is_string($asset) || !preg_match('/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:mp3|wav|ogg|m4a)$/D', $asset)) {
                    throw new DraftError('invalid_mechanism', "$at/sounds/$slot");
                }
            }
            self::construct($p, $instance['id'], $instance['recipe'], $pos, $params, $media, $sounds, $at);
        }
        unset($p['mechanisms']);
    }

    private static function appendRegistered(array &$profile, array $instance, ?int $accountId, string $path): void
    {
        $pos = $instance['position'] ?? null;
        if ($accountId === null || !is_array($pos) || array_diff(array_keys($pos), ['x', 'y']) || !self::finite($pos['x'] ?? null) || !self::finite($pos['y'] ?? null) || ($instance['parameters'] ?? []) !== []) {
            throw new DraftError('invalid_mechanism', $path, hint: 'Registriertes Bauteil benötigt berechtigten Autorenkontext, Position und die benannten Medienplätze.');
        }
        $recipe = (new PhysicsComponentRegistry($accountId))->get($instance['recipe'], $instance['version'])['recipe'];
        $media = $instance['media'] ?? [];
        $sounds = $instance['sounds'] ?? [];
        foreach ([['media', $media, $recipe['media_slots'], '/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|webp|jpg|jpeg)$/D'], ['sounds', $sounds, $recipe['sound_slots'], '/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:mp3|wav|ogg|m4a)$/D']] as [$field, $values, $slots, $pattern]) {
            if (!is_array($values) || array_diff(array_keys($values), $slots) || array_diff($slots, array_keys($values))) {
                throw new DraftError('invalid_mechanism', "$path/$field");
            }
            foreach ($values as $slot => $asset) {
                if (!is_string($asset) || !preg_match($pattern, $asset)) {
                    throw new DraftError('invalid_mechanism', "$path/$field/$slot");
                }
            }
        }
        RegisteredPhysicsComponents::append($profile, $recipe['fragment'], $instance['id'], $pos, $media, $sounds, $path);
    }

    private static function finite(mixed $v): bool
    {
        return (is_int($v) || is_float($v)) && is_finite((float) $v);
    }

    private static function vec(float $x, float $y): array
    {
        return ['x' => $x, 'y' => $y];
    }

    private static function construct(array &$p, string $prefix, string $recipe, array $pos, array $v, array $media, array $sounds, string $path): void
    {
        $id = static fn (string $part): string => $prefix . '_' . $part;
        $material = static function (string $part, float $density, float $friction = 0.8) use (&$p, $id, $sounds): string {
            $name = $id('mat_' . $part);
            $p['world']['materials'][] = ['id' => $name, 'density' => $density, 'friction' => $friction, 'restitution' => 0];
            if ($sounds !== []) {
                $entry = ['material' => $name];
                foreach ($sounds as $key => $asset) {
                    $entry[$key . '_sound_asset_id'] = $asset;
                }
                $p['contact_sounds'][] = $entry;
            }
            return $name;
        };
        $body = static function (string $part, string $kind, float $dx, float $dy, array $shape, string $mat, string $slot, array $extra = []) use (&$p, $id, $pos, $media): string {
            $name = $id($part);
            $p['world']['bodies'][] = ['id' => $name, 'kind' => $kind, 'position' => self::vec($pos['x'] + $dx, $pos['y'] + $dy), 'rotation' => 0, 'shape' => $shape, 'material' => $mat, ...$extra];
            $p['art'][] = ['body' => $name, 'sprite' => $media[$slot]];
            return $name;
        };
        $box = static fn (float $x, float $y): array => ['kind' => 'box', 'half' => self::vec($x, $y)];
        $circle = static fn (float $r): array => ['kind' => 'circle', 'radius' => $r];
        $zero = self::vec(0, 0);
        $hinge = static function (string $part, string $a, string $b, array $anchorA, array $anchorB, ?array $limits = null) use (&$p, $id): string {
            $name = $id($part);
            $p['world']['joints'][] = ['id' => $name, 'kind' => 'hinge', 'a' => $a, 'b' => $b, 'anchorA' => $anchorA, 'anchorB' => $anchorB, 'collide' => false, ...($limits === null ? [] : ['limits' => $limits])];
            return $name;
        };
        $density = $recipe === 'floating_log' ? $v['mass'] / (4 * $v['half_length'] * $v['half_height']) : ($v['density'] ?? 0.8);
        if ($density < 0.01 || $density > 100) {
            throw new DraftError('invalid_mechanism', $path, hint: 'Masse und Körpergröße ergeben eine ungültige Dichte.');
        }
        $mat = $material('main', $density);
        switch ($recipe) {
            case 'seesaw':
                $pivot = $body('pivot', 'static', 0, 0, $circle(0.13), $mat, 'pivot');
                $beam = $body('beam', 'dynamic', 0, 0, $box($v['half_length'], $v['half_height']), $mat, 'beam', ['angularDamping' => 0.8, 'ccd' => true]);
                $hinge('hinge', $pivot, $beam, $zero, $zero, [-$v['tilt_limit'], $v['tilt_limit']]);
                $p['rotating_rider_bodies'][] = $beam;
                break;
            case 'paired_pulley':
                if ($v['spacing'] <= $v['half_width'] + $v['counterweight_half_width'] + 0.1 || $v['headroom'] <= $v['half_height'] + 0.15) {
                    throw new DraftError('invalid_mechanism', $path, hint: 'Plattformen und Führungen benötigen freie Abstände.');
                }
                $aGuide = $body('guide_a', 'static', 0, 0, $circle(0.13), $mat, 'guide');
                $bGuide = $body('guide_b', 'static', $v['spacing'], 0, $circle(0.13), $mat, 'guide');
                $balance = $material('balance', $v['counterweight_density']);
                $leftY = $v['headroom'] + ($v['start_left_high'] ? 0 : $v['travel']);
                $rightY = $v['headroom'] + ($v['start_left_high'] ? $v['travel'] : 0);
                $a = $body('carrier', 'dynamic', 0, $leftY, $box($v['half_width'], $v['half_height']), $mat, 'carrier', ['ccd' => true, 'linearDamping' => $v['damping']]);
                $b = $body('counterweight', 'dynamic', $v['spacing'], $rightY, $box($v['counterweight_half_width'], $v['half_height']), $balance, 'counterweight', ['ccd' => true, 'linearDamping' => $v['damping']]);
                $p['one_way_bodies'][] = $a;
                $p['one_way_bodies'][] = $b;
                foreach ([['rail_a', $aGuide, $a], ['rail_b', $bGuide, $b]] as [$part,$guide,$carrier]) {
                    $p['world']['joints'][] = ['id' => $id($part), 'kind' => 'slider', 'a' => $guide, 'b' => $carrier, 'anchorA' => $zero, 'anchorB' => $zero,
                        'axis' => self::vec(0, 1), 'limits' => [$v['headroom'], $v['headroom'] + $v['travel']], 'collide' => false];
                }
                $p['world']['joints'][] = ['id' => $id('rope'), 'kind' => 'pulley', 'a' => $a, 'b' => $b,
                    'anchorA' => self::vec(0, -$v['half_height']), 'anchorB' => self::vec(0, -$v['half_height']),
                    'guideA' => $pos, 'guideB' => self::vec($pos['x'] + $v['spacing'], $pos['y']),
                    'length' => 2 * ($v['headroom'] - $v['half_height']) + $v['travel'], 'collide' => true];
                break;
            case 'gravity_cart':
                if (2 * $v['wheel_radius'] >= 1.5 * $v['half_width']) {
                    throw new DraftError('invalid_mechanism', $path, hint: 'Räder dürfen einander nicht überlappen.');
                }
                $cart = $body('cart', 'dynamic', 0, 0, $box($v['half_width'], $v['half_height']), $mat, 'cart', ['ccd' => true]);
                $wheelMat = $material('wheel', 1.2, 1.3);
                foreach (['left' => -1, 'right' => 1] as $side => $sign) {
                    $dx = $sign * 0.75 * $v['half_width'];
                    $dy = $v['half_height'];
                    $wheel = $body('wheel_' . $side, 'dynamic', $dx, $dy, $circle($v['wheel_radius']), $wheelMat, 'wheel', ['ccd' => true]);
                    $hinge('axle_' . $side, $cart, $wheel, self::vec($dx, $dy), $zero);
                }
                $p['rotating_rider_bodies'][] = $cart;
                break;
            case 'floating_log':
                if (!is_array($p['fluid']['water'] ?? null) || isset($p['fluid']['floaters']) && !is_array($p['fluid']['floaters'])) {
                    throw new DraftError('invalid_mechanism', $path, hint: 'Zuerst fluid.water mit Oberfläche und optionalen Strömungen anlegen.');
                }
                $log = $body('log', 'dynamic', 0, 0, $box($v['half_length'], $v['half_height']), $mat, 'log', ['ccd' => true, 'angularDamping' => 1]);
                $p['fluid']['floaters'][] = ['body' => $log, 'mass' => $v['mass'], 'linear_drag' => $v['drag'], 'buoyancy_factor' => $v['buoyancy']];
                $p['rotating_rider_bodies'][] = $log;
                break;
            case 'impact_barrier':
                $mount = $body('mount', 'static', 0, -$v['half_height'], $circle(0.09), $mat, 'mount');
                $panel = $body('panel', 'dynamic', 0, 0, $box($v['half_width'], $v['half_height']), $mat, 'panel', ['ccd' => true]);
                $joint = $hinge('hinge', $mount, $panel, $zero, self::vec(0, -$v['half_height']), [0, 0]);
                $p['contact_breaks'][] = ['id' => $id('break'), 'joint' => $joint, 'body' => $panel, 'mode' => 'impact', 'threshold' => $v['threshold'], 'min_speed' => $v['min_speed']];
                break;
            case 'mechanical_brake':
                if ($v['release_angle'] >= $v['engage_angle']) {
                    throw new DraftError('invalid_mechanism', $path, hint: 'Lösewinkel muss kleiner als Einrückwinkel sein.');
                }
                $pivot = $body('pivot', 'static', 0, 0, $circle(0.12), $mat, 'pivot');
                $lever = $body('lever', 'dynamic', 0, $v['half_length'], $box(0.08, $v['half_length']), $mat, 'lever', ['angularDamping' => 2]);
                $hinge('lever_hinge', $pivot, $lever, $zero, self::vec(0, -$v['half_length']), $v['direction'] === 'positive' ? [0, 1.45] : [-1.45, 0]);
                $sign = $v['direction'] === 'positive' ? 1 : -1;
                $p['motor_brakes'][] = ['id' => $id('brake'), 'joint' => $v['joint'], 'lever' => $lever, 'engage_angle' => $sign * $v['engage_angle'], 'release_angle' => $sign * $v['release_angle'], 'direction' => $v['direction'], 'max_force' => $v['max_force'], 'factor' => $v['factor']];
                break;
        }
    }
}
