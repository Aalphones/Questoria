<?php

declare(strict_types=1);

namespace App\Authoring;

/**
 * Versionierte Präsentationsdefinitionen der Welt und ihre Verwendung an Ereignissen.
 * Prüft Referenzen, Typen, Zyklen, Doppelbelegungen und konkurrierende freie Bühnen
 * am konkreten JSON-Pfad; die Auflösung der Stilwerte bleibt im Browser.
 */
final class PresentationRules
{
    public const CATEGORIES = ['theme', 'location', 'character', 'object', 'motion', 'preset'];
    public const PRESETS = [
        'LivingScene' => ['storybook', 'interaction_scene'],
        'ConversationScene' => ['dialog', 'storybook'],
        'CharacterChallenge' => ['multiple_choice'],
        'InteractionCloseup' => ['interaction_scene', 'image_search'],
        'DiscoveryScene' => ['reward', 'interaction_scene', 'image_search'],
        'TransformationScene' => ['interaction_scene', 'storybook'],
        'ExplorationScene' => ['image_search', 'interaction_scene'],
        'WorkbenchScene' => ['interaction_scene'],
        'ContainerScene' => ['interaction_scene', 'image_search'],
        'SpellScene' => ['gesture', 'interaction_scene'],
        'JourneyScene' => ['storybook', 'interaction_scene'],
        'PerformanceScene' => ['interaction_scene', 'storybook'],
        'Encounter' => ['storybook', 'interaction_scene'],
        'Companion' => ['dialog', 'storybook'],
        'Arrival' => ['storybook', 'interaction_scene'],
        'Departure' => ['storybook', 'interaction_scene'],
        'Flashback' => ['interaction_scene', 'storybook'],
        'Dream' => ['interaction_scene', 'storybook'],
        'Observation' => ['interaction_scene', 'image_search'],
        'Rescue' => ['interaction_scene', 'image_search'],
        'Restoration' => ['interaction_scene', 'storybook'],
        'Celebration' => ['reward', 'interaction_scene', 'image_search'],
        'Ending' => ['reward', 'interaction_scene', 'image_search'],
        'Document' => ['storybook', 'interaction_scene'],
    ];

    /** Kategorien, in denen eine Rolle ihre Bindung suchen darf. */
    private const ROLE_CATEGORIES = [
        'character' => ['character', 'object'],
        'speaker' => ['character'],
        'listener' => ['character'],
        'object' => ['object', 'character'],
        'tool' => ['object'],
        'result' => ['object'],
        'background' => ['theme', 'location'],
        'atmosphere' => ['theme', 'location'],
        'portal' => ['location', 'theme'],
        'target' => ['object', 'character'],
        'rescued' => ['object', 'character'],
        'damaged' => ['object'],
        'group' => ['character'],
        'page' => ['object'],
        'traveller' => ['character'],
        'player' => ['character'],
        'opponent' => ['character'],
        'companion' => ['character'],
        'memory' => ['theme', 'location'],
    ];

    /** @return array<string, array<int, array<string, mixed>>> */
    public static function definitions(array $world): array
    {
        $presentation = $world['presentation'] ?? null;
        if (!is_array($presentation)) {
            return [];
        }
        $result = [];
        foreach (self::CATEGORIES as $category) {
            $seen = [];
            foreach ($presentation[$category] ?? [] as $index => $definition) {
                $version = $definition['version'] ?? null;
                if (!is_string($definition['id'] ?? null) || !is_int($version) || $version < 1) {
                    throw new DraftError('invalid_value', "/presentation/$category/$index");
                }
                $key = $definition['id'] . '@' . $version;
                if (isset($seen[$key])) {
                    throw new DraftError('duplicate', "/presentation/$category/$index", hint: 'Definition mit derselben ID und Version nur einmal angeben.');
                }
                $seen[$key] = true;
                $result[$category][$key] = $definition;
            }
        }

        return $result;
    }

    /** Weltdefinitionen: eindeutige ID je Version, gültige Elternreferenz, kein Zyklus. */
    public static function world(array $world, string $path): void
    {
        $presentation = $world['presentation'] ?? null;
        if ($presentation === null) {
            return;
        }
        if (!is_array($presentation)) {
            throw new DraftError('invalid_value', "$path/presentation");
        }
        try {
            $definitions = self::definitions($world);
        } catch (DraftError $error) {
            throw new DraftError($error->getMessage(), $path . '/presentation' . substr($error->path, strlen('/presentation')), hint: $error->hint);
        }
        foreach (self::CATEGORIES as $category) {
            foreach ($presentation[$category] ?? [] as $index => $definition) {
                $pointer = "$path/presentation/$category/$index";
                if (isset($definition['extends'])) {
                    self::assertReference($definitions, $category, $definition['extends'], "$pointer/extends", 'Definition');
                }
            }
            foreach ($presentation[$category] ?? [] as $index => $definition) {
                self::assertAcyclic($definitions, $category, $definition, "$path/presentation/$category/$index", []);
            }
        }
    }

    /**
     * Präsentationsobjekt an einer Ereigniskonfiguration: unterstütztes Preset,
     * bekannte Bindungen in der passenden Kategorie, keine konkurrierende freie Bühne.
     */
    public static function config(string $kind, array $config, string $path, ?array $definitions = null, ?string $worldPath = null): void
    {
        $presentation = $config['presentation'] ?? null;
        if (!is_array($presentation) || (!isset($presentation['version']) && !isset($presentation['preset']))) {
            return; // Legacy-Wert (Zeichenkette), Reveal-Presentation oder kein Profil: bisheriger Pfad.
        }
        $pointer = "$path/presentation";
        if (($presentation['version'] ?? null) !== 1) {
            throw new DraftError('invalid_value', "$pointer/version", hint: 'Präsentation verwendet Version 1.');
        }
        $preset = $presentation['preset'] ?? null;
        if (!is_string($preset) || !isset(self::PRESETS[$preset])) {
            throw new DraftError('invalid_value', "$pointer/preset", hint: 'Preset aus dem Schema wählen.');
        }
        if (!in_array($kind, self::PRESETS[$preset], true)) {
            throw new DraftError('invalid_value', "$pointer/preset", hint: "Preset $preset unterstützt Ereignistyp $kind nicht.");
        }
        if (self::hasFreeStage($kind, $config)) {
            throw new DraftError('invalid_value', $pointer, hint: 'Präsentationsprofil und frei gebaute Bühne (stage/scene/layers) schließen sich im selben Ereignis aus.');
        }
        foreach ($presentation['bindings'] ?? [] as $role => $reference) {
            $rolePath = "$pointer/bindings/$role";
            if (!is_string($role) || !preg_match('/^[a-z][a-z0-9_]{0,31}$/', $role)) {
                throw new DraftError('invalid_value', $rolePath);
            }
            if (!is_array($reference) || !is_string($reference['id'] ?? null) || !is_int($reference['version'] ?? null)) {
                throw new DraftError('invalid_value', $rolePath, hint: 'Bindung als {id, version} aus world_config.presentation angeben.');
            }
            if ($definitions === null) {
                continue;
            }
            $allowed = self::ROLE_CATEGORIES[$role] ?? self::CATEGORIES;
            $found = false;
            foreach ($allowed as $category) {
                if (isset($definitions[$category][$reference['id'] . '@' . $reference['version']])) {
                    $found = true;
                    break;
                }
            }
            if (!$found) {
                throw new DraftError('missing_reference', $rolePath, hint: 'Vorhandene ID mit passender Version in ' . implode('/', $allowed) . ' binden.');
            }
        }
    }

    /** Konkurrierende Bühnenquellen: Profil plus freie Legacy-Ebenen im selben Ereignis. */
    private static function hasFreeStage(string $kind, array $config): bool
    {
        if ($kind === 'dialog') {
            return isset($config['scene']);
        }
        if ($kind === 'storybook') {
            foreach ($config['pages'] ?? [] as $page) {
                if (isset($page['layers'])) {
                    return true;
                }
            }
            return false;
        }
        if ($kind === 'interaction_scene') {
            foreach ($config['scenes'] ?? [] as $scene) {
                if (is_array($scene['layers'] ?? null) && $scene['layers'] !== []) {
                    return true;
                }
            }
            return false;
        }
        return false;
    }

    /** @param array<string, array<int, array<string, mixed>>> $definitions */
    private static function assertReference(array $definitions, string $category, mixed $reference, string $path, string $label): void
    {
        if (!is_array($reference) || !is_string($reference['id'] ?? null) || !is_int($reference['version'] ?? null)) {
            throw new DraftError('invalid_value', $path, hint: "$label als {id, version} angeben.");
        }
        if (!isset($definitions[$category][$reference['id'] . '@' . $reference['version']])) {
            throw new DraftError('missing_reference', $path, hint: "Vorhandene $label in $category mit derselben Version referenzieren.");
        }
    }

    /** @param array<string, array<int, array<string, mixed>>> $definitions */
    private static function assertAcyclic(array $definitions, string $category, array $definition, string $path, array $trace): void
    {
        $key = $definition['id'] . '@' . $definition['version'];
        if (in_array($key, $trace, true)) {
            throw new DraftError('cycle', "$path/extends", hint: 'Vererbung ohne Ringschluss anlegen.');
        }
        $parent = $definition['extends'] ?? null;
        if ($parent === null) {
            return;
        }
        self::assertAcyclic($definitions, $category, $definitions[$category][$parent['id'] . '@' . $parent['version']], $path, [...$trace, $key]);
    }
}
