<?php

declare(strict_types=1);

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($file)) {
            require $file;
        }
    }
});

use App\Authoring\CinematicStageRules;
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\InteractionRules;
use App\Authoring\PresentationRules;
use App\Authoring\VariantRules;
use App\Mcp\ContentSchemaCatalog;

function check(bool $valid, string $label): void
{
    if (!$valid) {
        throw new RuntimeException($label);
    }
}

function rejects(callable $run, ?string $path = null): void
{
    try {
        $run();
    } catch (DraftError $error) {
        if ($path !== null && $error->path !== $path) {
            throw new RuntimeException("unexpected path {$error->path}, wanted $path");
        }
        return;
    }
    throw new RuntimeException('Invalid presentation accepted');
}

$dialogDefs = ContentSchemaCatalog::guide('dialog', 2)['schema']->{'$defs'};
$storybookDefs = ContentSchemaCatalog::guide('storybook', 2)['schema']->{'$defs'};
$interactionDefs = ContentSchemaCatalog::guide('interaction_scene', 2)['schema']->{'$defs'};
$reveal = ContentSchemaCatalog::guide('reveal', 2);
check(isset($reveal['schema']->{'$defs'}->presentation_reveal), 'reveal schema still resolves');
DefinitionSchema::validate($reveal['schema']->{'$defs'}, 'presentation_reveal', ['trigger' => 'automatic', 'visible' => ['items' => [['text' => 'Fertig']]]], '/reveal');
rejects(static fn () => DefinitionSchema::validate($reveal['schema']->{'$defs'}, 'presentation_reveal', ['version' => 1, 'preset' => 'LivingScene'], '/reveal'));

// Dialog: legacy string and new presentation object both valid; preset enum closed.
$dialog = ['lines' => [['position' => 'left', 'sprite' => 'a.png', 'name' => 'A', 'text' => 'Hallo']], 'presentation' => 'cinematic'];
DefinitionSchema::validate($dialogDefs, 'dialog_config', $dialog, '/config');
VariantRules::config('dialog', $dialog, '/config');
$dialog['presentation'] = ['version' => 1, 'preset' => 'ConversationScene', 'session_id' => 'talk_1', 'stage_ref' => 'buehne_a'];
DefinitionSchema::validate($dialogDefs, 'dialog_config', $dialog, '/config');
VariantRules::config('dialog', $dialog, '/config');
$bad = $dialog;
$bad['presentation'] = ['version' => 1, 'preset' => 'Unbekannt'];
rejects(static fn () => DefinitionSchema::validate($dialogDefs, 'dialog_config', $bad, '/config'));
$bad['presentation'] = ['version' => 2, 'preset' => 'LivingScene'];
rejects(static fn () => DefinitionSchema::validate($dialogDefs, 'dialog_config', $bad, '/config'));
$bad['presentation'] = ['version' => 1, 'preset' => 'ConversationScene', 'new_key' => true];
rejects(static fn () => DefinitionSchema::validate($dialogDefs, 'dialog_config', $bad, '/config'));
$bad['presentation'] = ['version' => 1, 'preset' => 'ConversationScene', 'overrides' => ['scoring' => 1]];
rejects(static fn () => DefinitionSchema::validate($dialogDefs, 'dialog_config', $bad, '/config'));
$bad['presentation'] = ['version' => 1, 'preset' => 'ConversationScene', 'overrides' => ['opacity' => null]];
rejects(static fn () => DefinitionSchema::validate($dialogDefs, 'dialog_config', $bad, '/config'));
$bad['presentation'] = ['version' => 1, 'preset' => 'ConversationScene', 'overrides' => ['palette' => 'https://evil.example/x']];
rejects(static fn () => DefinitionSchema::validate($dialogDefs, 'dialog_config', $bad, '/config'));
$bad['presentation'] = ['version' => 1, 'preset' => 'ConversationScene', 'bindings' => ['speaker' => ['id' => 'wald', 'version' => 1]]];
DefinitionSchema::validate($dialogDefs, 'dialog_config', $bad, '/config');
PresentationRules::config('dialog', $bad, '/config');
rejects(static fn () => PresentationRules::config('dialog', $bad, '/config', [], '/world/presentation'), '/config/presentation/bindings/speaker');

// Weltdefinitionen: gültig, doppelt, fehlende Elternreferenz, Zyklus.
$world = ['presentation' => [
    'theme' => [['id' => 'wald', 'version' => 1, 'style' => ['palette' => 'gruen', 'atmosphere' => ['fog' => 0.4]]]],
    'character' => [['id' => 'held', 'version' => 1, 'extends' => ['id' => 'held', 'version' => 2], 'style' => ['scale' => 1]], ['id' => 'held', 'version' => 2, 'style' => ['size' => 'normal']]],
    'location' => [],
    'object' => [['id' => 'tuer', 'version' => 1, 'style' => ['anchor' => ['x' => 0.5, 'y' => 1]]]],
    'motion' => [],
    'preset' => [['id' => 'ruhig', 'version' => 1, 'style' => ['transition' => 'fade']]],
]];
$presentationDefs = ContentSchemaCatalog::guide('dialog', 2)['schema']->{'$defs'};
DefinitionSchema::validate($presentationDefs, 'presentation_world', $world['presentation'], '/world/presentation');
PresentationRules::world($world, '/world');
$definitions = PresentationRules::definitions($world);
$bound = $dialog;
$bound['presentation']['bindings'] = ['speaker' => ['id' => 'held', 'version' => 2], 'background' => ['id' => 'wald', 'version' => 1]];
PresentationRules::config('dialog', $bound, '/config', $definitions);
$wrongCategory = $bound;
$wrongCategory['presentation']['bindings'] = ['speaker' => ['id' => 'tuer', 'version' => 1]];
rejects(static fn () => PresentationRules::config('dialog', $wrongCategory, '/config', $definitions), '/config/presentation/bindings/speaker');
$unknownPreset = $dialog;
$unknownPreset['presentation'] = ['version' => 1, 'preset' => 'ConversationScene'];
rejects(static fn () => PresentationRules::config('reward', $unknownPreset, '/config'), '/config/presentation/preset');

$duplicate = $world;
$duplicate['presentation']['theme'][] = $duplicate['presentation']['theme'][0];
rejects(static fn () => PresentationRules::world($duplicate, '/world'), '/world/presentation/theme/1');
$missingParent = $world;
$missingParent['presentation']['character'][0]['extends'] = ['id' => 'fehlt', 'version' => 1];
rejects(static fn () => PresentationRules::world($missingParent, '/world'), '/world/presentation/character/0/extends');
$cycle = ['presentation' => ['theme' => [], 'location' => [], 'character' => [], 'object' => [], 'motion' => [], 'preset' => [
    ['id' => 'a', 'version' => 1, 'extends' => ['id' => 'b', 'version' => 1]],
    ['id' => 'b', 'version' => 1, 'extends' => ['id' => 'a', 'version' => 1]],
]]];
rejects(static fn () => PresentationRules::world($cycle, '/world'), '/world/presentation/preset/0/extends');

// Konkurrierende freie Bühne: Präsentationsprofil plus freie Legacy-Ebenen im selben Ereignis.
$storybook = [
    'title' => 'Probe',
    'presentation' => ['version' => 1, 'preset' => 'LivingScene'],
    'pages' => [['id' => 'seite_1', 'illustration' => 'a.png', 'segments' => [['text' => 'Text']], 'duration_ms' => 1000,
        'stage' => ['objects' => [['id' => 'held', 'sprite' => 'a.png', 'x' => 50, 'y' => 50, 'width' => 20, 'height' => 20, 'z' => 1, 'keys' => [['at_ms' => 0, 'x' => 50, 'y' => 50]]]]]]],
];
DefinitionSchema::validate($storybookDefs, 'storybook_config', $storybook, '/config');
PresentationRules::config('storybook', $storybook, '/config');
$conflicting = $storybook;
$conflicting['pages'][0]['layers'] = [['sprite' => 'a.png', 'x' => 50, 'y' => 50, 'width' => 20, 'height' => 20]];
rejects(static fn () => PresentationRules::config('storybook', $conflicting, '/config'), '/config/presentation');
// Ohne Präsentationsprofil bleibt die freie Bühne wie bisher gültig (klassischer Cinematic-Pfad).
$free = $storybook;
$free['presentation'] = 'cinematic';
DefinitionSchema::validate($storybookDefs, 'storybook_config', $free, '/config');
PresentationRules::config('storybook', $free, '/config');
VariantRules::config('storybook', $free, '/config');
// Storybook-Stage bleibt über den Alias storybook_stage erreichbar.
check(isset($storybookDefs->storybook_stage->{'$ref'}) && $storybookDefs->storybook_stage->{'$ref'} === '#/$defs/scene_stage', 'storybook_stage aliases scene_stage');
$stageOnly = ['objects' => $storybook['pages'][0]['stage']['objects'], 'viewport' => true];
DefinitionSchema::validate($storybookDefs, 'scene_stage', $stageOnly, '/stage');
CinematicStageRules::stage($stageOnly, 1000, '/stage', true);

// Interaktionsszene: Bühne mit leerer layers-Liste, Dauer, gebundene Zone, Grenzen am Pfad.
$interaction = [
    'presentation' => ['version' => 1, 'preset' => 'InteractionCloseup'],
    'mode' => 'free', 'start_scene' => 'zimmer',
    'scenes' => [['id' => 'zimmer', 'label' => 'Turmzimmer', 'background' => 'szene.webp', 'layers' => [], 'duration_ms' => 4000,
        'stage' => ['objects' => [['id' => 'tuer', 'sprite' => 'tuer.png', 'x' => 40, 'y' => 60, 'width' => 20, 'height' => 30, 'z' => 2, 'keys' => [['at_ms' => 0, 'x' => 40, 'y' => 60]]]]]]],
    'tools' => [['id' => 'hand', 'label' => 'Hand']],
    'variables' => [],
    'actions' => [['id' => 'klopfen', 'scene' => 'zimmer', 'label' => 'Klopfen', 'prompt' => 'Klopf an die Tür.', 'tool' => 'hand', 'zone' => ['x' => 0.1, 'y' => 0.2, 'width' => 0.5, 'height' => 0.5, 'object_id' => 'tuer'], 'gesture' => 'tap', 'optional' => true]],
    'allow_skip' => true,
];
DefinitionSchema::validate($interactionDefs, 'interaction_scene_config', $interaction, '/config');
InteractionRules::config($interaction, '/config');
VariantRules::config('interaction_scene', $interaction, '/config');
$bad = $interaction;
$bad['actions'][0]['zone']['object_id'] = 'fehlt';
rejects(static fn () => InteractionRules::config($bad, '/config'), '/config/actions/0/zone/object_id');
$bad = $interaction;
$bad['scenes'][0]['layers'] = [['id' => 'alt', 'sprite' => 'alt.png', 'x' => 0.1, 'y' => 0.1, 'width' => 0.2, 'height' => 0.2]];
rejects(static fn () => InteractionRules::config($bad, '/config'), '/config/scenes/0/stage');
$bad = $interaction;
unset($bad['scenes'][0]['duration_ms']);
rejects(static fn () => InteractionRules::config($bad, '/config'), '/config/scenes/0/stage');
$bad = $interaction;
$bad['scenes'][0]['stage']['objects'][0]['keys'][0]['at_ms'] = 5000;
rejects(static fn () => InteractionRules::config($bad, '/config'), '/config/scenes/0/stage/objects/0/keys/0/at_ms');
$bad = $interaction;
$bad['scenes'][0]['stage']['objects'][0]['keys'][0]['script'] = 'alert(1)';
rejects(static fn () => DefinitionSchema::validate($interactionDefs, 'interaction_scene_config', $bad, '/config'));

// MCP: Profile erscheinen in get_schema und get_capabilities, alte Schlüssel bleiben.
$dialogGuide = ContentSchemaCatalog::guide('dialog', 2);
check(isset($dialogGuide['mechanic']['profiles']) && count($dialogGuide['mechanic']['profiles']) >= 1, 'dialog profiles in guide');
check($dialogGuide['mechanic']['profiles'][0]->selection === 'presentation.preset', 'profile selection describes presentation.preset');
$interactionGuide = ContentSchemaCatalog::guide('interaction_scene', 2);
check(count(array_filter($interactionGuide['mechanic']['profiles'], static fn (object $profile): bool => $profile->name === 'DiscoveryScene')) === 1, 'interaction profiles include DiscoveryScene');
$capabilities = ContentSchemaCatalog::capabilities();
check(isset($capabilities['event_types']['storybook']['profiles'], $capabilities['event_types']['storybook']['summary']), 'capabilities keep old keys and add profiles');
check(isset($capabilities['event_types']['platformer'], $capabilities['event_types']['dialog']), 'event type set unchanged');
$capabilityProfile = $capabilities['event_types']['storybook']['profiles'][0];
check(isset($capabilityProfile->version, $capabilityProfile->purpose, $capabilityProfile->schema), 'capability profile carries version, purpose and schema');

echo "PASS presentation schema, world definitions/refs/cycles/duplicates, conflicting free stages, interaction stage and bound zones, MCP capabilities/guide profiles and legacy compatibility.\n";
