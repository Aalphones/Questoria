<?php

declare(strict_types=1);

namespace App\Authoring;

use App\Mcp\ContentSchemaCatalog;

/** A recipe is entirely numeric and media-free; a release can snapshot it without a global runtime dependency. */
final class MotionRules
{
    public const BOUNDS = ['translate_x' => [-150,150], 'translate_y' => [-150,150], 'rotate' => [-1440,1440], 'rotate_x' => [-30,30], 'rotate_y' => [-30,30], 'foil_x' => [0,100], 'foil_y' => [0,100], 'scale' => [.25,3], 'opacity' => [0,1], 'brightness' => [.5,1.5]];

    /** Canonical key order, normalized metadata; byte-identical recipe = stable ID. */
    public static function canonical(array $definition): array
    {
        unset($definition['id']);
        if (isset($definition['tags']) && is_array($definition['tags']) && array_all($definition['tags'], static fn (mixed $tag): bool => is_string($tag))) {
            sort($definition['tags'], SORT_STRING);
        }
        $order = static function (mixed $v) use (&$order): mixed {
            if (!is_array($v)) {
                return $v;
            }
            if (!array_is_list($v)) {
                ksort($v, SORT_STRING);
            }
            return array_map($order, $v);
        };
        return $order($definition);
    }

    public static function id(array $definition): string
    {
        return 'motion_' . substr(hash('sha256', json_encode(self::canonical($definition), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)), 0, 32);
    }

    public static function check(array $r, string $path): void
    {
        if (!hash_equals(self::id($r), $r['id'] ?? '')) {
            throw new DraftError('invalid_motion_id', "$path/id", hint: 'Rezept unverändert aus get_animation_recipe importieren; zum Ändern neu registrieren.');
        }
        $properties = [];
        foreach ($r['tags'] as $i => $tag) {
            if (!preg_match('/^[\p{L}\p{N}_ -]{1,32}$/uD', $tag)) {
                throw new DraftError('invalid_definition', "$path/tags/$i");
            }
        }
        foreach ($r['tracks'] as $i => $track) {
            $p = $track['property'];
            if (isset($properties[$p]) || !isset(self::BOUNDS[$p])) {
                throw new DraftError('invalid_definition', "$path/tracks/$i/property");
            }
            $properties[$p] = true;
            [$min,$max] = self::BOUNDS[$p];
            $prior = -1;
            foreach ($track['keys'] as $j => $key) {
                if ($key['at'] <= $prior || !is_finite((float)$key['value']) || $key['value'] < $min || $key['value'] > $max) {
                    throw new DraftError('invalid_definition', "$path/tracks/$i/keys/$j");
                }
                if ($r['iterations'] !== 1 && in_array($p, ['opacity','brightness'], true) && $prior >= 0 && ($key['at'] - $prior) * $r['duration_ms'] < 170) {
                    throw new DraftError('rapid_optical_repeat', "$path/tracks/$i/keys/$j", hint: 'Optische Wiederholungen mindestens 170 ms auseinander halten.');
                }
                $prior = $key['at'];
            }
            if ((float)$track['keys'][0]['at'] !== 0.0 || (float)$prior !== 1.0) {
                throw new DraftError('invalid_definition', "$path/tracks/$i/keys", hint: 'Start bei 0, Ende bei 1.');
            }
        }
    }

    public static function definition(array $recipe): array
    {
        if (array_key_exists('id', $recipe)) {
            throw new DraftError('invalid_definition', '/recipe/id', hint:'ID wird aus der Definition erzeugt.');
        }
        $definition = ['id' => self::id($recipe)] + self::canonical($recipe);
        DefinitionSchema::check('motion', $definition, '/recipe', 2);
        return $definition;
    }

    public static function builtins(): array
    {
        $schema = ContentSchemaCatalog::describe('motion', 2)['schema'];
        return array_column(json_decode(json_encode($schema->{'x-motion-builtins'}, JSON_THROW_ON_ERROR), true, flags:JSON_THROW_ON_ERROR), null, 'id');
    }

    /** References in actual recipe consumers only. Built-ins require no import. */
    public static function catalog(array $objects, string $world): void
    {
        $known = self::builtins() + array_filter($objects['motion'] ?? [], static fn (array $r): bool => !isset($r['deprecated']));
        if (count($objects['motion'] ?? []) > 256) {
            throw new DraftError('limit', '/motion', hint:'Maximal 256 importierte Bewegungsrezepte pro Welt.');
        }
        foreach ($objects['motion'] ?? [] as $id => $row) {
            self::check(StoryCanon::withoutMarker($row, "/motion/$id"), "/motion/$id");
        }
        $walk = static function (array $c, string $path) use (&$walk, $known): void {
            foreach ($c as $key => $value) {
                if ($key === 'motion_id' && (!is_string($value) || !isset($known[$value]))) {
                    throw new DraftError('missing_motion', "$path/$key", hint:'Built-in wählen oder mit get_animation_recipe und apply_changes in die Welt importieren.');
                }
                if (is_array($value)) {
                    $walk($value, "$path/$key");
                }
            }
        };
        foreach ($objects['mission'] ?? [] as $id => $mission) {
            foreach ($mission['events'] ?? [] as $i => $event) {
                if (in_array($event['type'], ['storybook','strategy_simulation','interaction_scene','reward','image_search','dialog'], true)) {
                    $walk($event['config'], "/mission/$id/events/$i/config");
                }
            }
        }
        foreach (['storybook','strategy_simulation','interaction_scene','reward','image_search','dialog'] as $kind) {
            foreach ($objects[$kind] ?? [] as $id => $event) {
                $walk($event['config'] ?? $event, "/$kind/$id");
            }
        }
        $single = $objects['world'][$world]['single_game'] ?? null;
        if (($single['kind'] ?? null) === 'strategy_simulation') {
            $walk($single['config'], "/world/$world/single_game/config");
        }
    }
}
