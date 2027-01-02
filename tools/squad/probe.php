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

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\HeroRpgRules;
use App\Authoring\SquadRules;
use App\Mcp\ContentSchemaCatalog;

function check(bool $valid, string $label): void
{
    if (!$valid) {
        throw new RuntimeException($label);
    }
}

function rejectsSchema(callable $run): void
{
    try {
        $run();
    } catch (DraftError) {
        return;
    }
    throw new RuntimeException('Invalid schema accepted');
}

function rejects(callable $run, string $reason, string $path): void
{
    try {
        $run();
    } catch (DraftError $error) {
        if ($error->getMessage() !== $reason || $error->path !== $path) {
            throw new RuntimeException("unexpected {$error->getMessage()} at {$error->path}, wanted $reason at $path");
        }

        return;
    }
    throw new RuntimeException("Invalid squad configuration accepted, wanted $reason at $path");
}

$defs = ContentSchemaCatalog::guide('squad_battle', 2)['schema']->{'$defs'};
$ability = static fn (string $id, string $effect, string $target): array => ['id' => $id, 'label' => $id, 'effect' => $effect, 'target' => $target, 'power' => $id === 'hit' ? 100 : 20, 'cooldown' => $id === 'hit' ? 0 : 2];
$heroes = [
    ['id' => 'a', 'name' => 'A', 'role' => 'tank', 'hp' => 100, 'attack' => 20, 'speed' => 30, 'starter' => true, 'abilities' => [$ability('hit', 'damage', 'enemy'), $ability('ward', 'shield', 'self')], 'equipment' => array_map(static fn (int $i): array => ['slot' => 's' . $i, 'item_id' => 'g' . $i, 'label' => 'G' . $i, 'attack' => 1], range(0, 5))],
    ['id' => 'b', 'name' => 'B', 'role' => 'attacker', 'hp' => 90, 'attack' => 18, 'speed' => 20, 'starter' => true, 'abilities' => [$ability('hit', 'damage', 'enemy'), $ability('blast', 'damage', 'enemy')]],
];
$enemy = ['id' => 'e', 'name' => 'E', 'role' => 'attacker', 'hp' => 40, 'attack' => 10, 'speed' => 10, 'abilities' => [$ability('hit', 'damage', 'enemy')]];
$config = ['title' => 'Labor', 'roster_id' => 'team', 'team_size' => 2, 'heroes' => $heroes, 'waves' => [[$enemy]]];

DefinitionSchema::validate($defs, 'squad_battle_config', $config, '/config');
SquadRules::config($config, '/config');
check(SquadRules::MAX_TEAM === 6 && SquadRules::MAX_GEAR_SLOTS === 6, 'six slots per team and equipment');

// Sechs Ausrüstungsplätze gültig, siebter abgelehnt; bestehende Vierplatzlisten bleiben gültig.
$six = $config;
SquadRules::config($six, '/config');
$seven = $config;
$seven['heroes'][0]['equipment'][] = ['slot' => 's6', 'item_id' => 'g6', 'label' => 'G6', 'attack' => 1];
rejects(static fn () => SquadRules::config($seven, '/config'), 'invalid_count', '/config/heroes/equipment');
$four = $config;
$four['heroes'][0]['equipment'] = array_slice($four['heroes'][0]['equipment'], 0, 4);
SquadRules::config($four, '/config');

// Taktikprofil: gültige Party, unbekannter Held, unbekannte Aktion, Größengrenze, fremde Einmalaktion.
$tactics = $config + ['tactics' => ['party' => [['hero' => 'b', 'abilities' => ['blast']], ['hero' => 'a', 'abilities' => ['ward']]], 'once_per_encounter' => ['ward']]];
DefinitionSchema::validate($defs, 'squad_battle_config', $tactics, '/config');
SquadRules::config($tactics, '/config');
$training = $config + ['tactics' => ['training' => true]];
DefinitionSchema::validate($defs, 'squad_battle_config', $training, '/config');
SquadRules::config($training, '/config');
$bad = $tactics;
$bad['tactics']['party'][0]['hero'] = 'x';
rejects(static fn () => SquadRules::config($bad, '/config'), 'missing_reference', '/config/tactics/party/0/hero');
$bad = $tactics;
$bad['tactics']['party'][0]['abilities'] = ['ward'];
rejects(static fn () => SquadRules::config($bad, '/config'), 'missing_reference', '/config/tactics/party/0/abilities/0');
$bad = $tactics;
$bad['team_size'] = 1;
rejects(static fn () => SquadRules::config($bad, '/config'), 'invalid_count', '/config/tactics/party');
$bad = $tactics;
$bad['tactics']['party'] = [['hero' => 'a', 'abilities' => []]];
rejects(static fn () => SquadRules::config($bad, '/config'), 'missing_reference', '/config/tactics/once_per_encounter/0');
$bad = $config + ['tactics' => ['party' => [['hero' => 'a', 'abilities' => []], ['hero' => 'a', 'abilities' => []]]]];
rejects(static fn () => SquadRules::config($bad, '/config'), 'duplicate', '/config/tactics/party/1/hero');
$bad = $config + ['tactics' => []];
rejects(static fn () => SquadRules::config($bad, '/config'), 'missing_value', '/config/tactics/party');

// Helden-RPG-Schema: gemischte Richtlinie gültig, unbekannter Schlüssel abgelehnt.
$rpg = ['roster_id' => 'team', 'team_size' => 2, 'heroes' => $heroes, 'campaign_policy' => ['mode' => 'mixed', 'roster_after_node' => ['map_id' => 'karte', 'node_id' => 'n02']]];
DefinitionSchema::validate($defs, 'hero_rpg_config', $rpg, '/hero_rpg');
$badRpg = $rpg;
$badRpg['campaign_policy']['mode'] = 'story';
rejectsSchema(static fn () => DefinitionSchema::validate($defs, 'hero_rpg_config', $badRpg, '/hero_rpg'));
$badRpg = $rpg;
$badRpg['campaign_policy']['extra'] = true;
rejectsSchema(static fn () => DefinitionSchema::validate($defs, 'hero_rpg_config', $badRpg, '/hero_rpg'));

// Gemischte Kampagne: Erzählung vor der Freischaltung, spätere Pflichtbegegnung.
$battle = ['type' => 'squad_battle', 'config' => $config];
$mission = static fn (array $events, ?string $encounter = null, bool $optional = false): array => ['events' => $events] + ($encounter === null ? [] : ['encounter' => $encounter]) + ($optional ? ['optional' => true] : []);
$world = [
    'world_type' => 'hero_rpg',
    'arc_overview' => ['stages' => [['map_id' => 'karte']]],
    'maps' => [['id' => 'karte', 'nodes' => [
        ['id' => 'n01', 'episode_ref' => 'm01'],
        ['id' => 'n02', 'episode_ref' => 'm02'],
        ['id' => 'n03', 'episode_ref' => 'm03'],
    ]]],
    'hero_rpg' => $rpg,
];
$objects = [
    'world' => ['w' => $world],
    'mission' => [
        'm01' => $mission([['type' => 'dialog', 'config' => []]], 'story'),
        'm02' => $mission([['type' => 'dialog', 'config' => []]], 'story'),
        'm03' => $mission([$battle], 'battle'),
    ],
    'item' => array_fill_keys(['g0', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6'], ['name' => 'G']), 'resource' => [], 'area' => [],
];
HeroRpgRules::check($objects, 'w');
check(isset(ContentSchemaCatalog::capabilities()['event_types']['squad_battle']['profiles']) && count(ContentSchemaCatalog::capabilities()['event_types']['squad_battle']['profiles']) === 2, 'squad_battle exposes tactics profiles');

$bad = $objects;
unset($bad['mission']['m01']['encounter']);
rejects(static fn () => HeroRpgRules::check($bad, 'w'), 'missing_value', '/mission/m01/encounter');
$bad = $objects;
$bad['mission']['m02']['events'][] = $battle;
rejects(static fn () => HeroRpgRules::check($bad, 'w'), 'invalid_value', '/mission/m02/events');
$bad = $objects;
$bad['mission']['m03']['events'] = [['type' => 'dialog', 'config' => []]];
rejects(static fn () => HeroRpgRules::check($bad, 'w'), 'invalid_value', '/mission/m03/events');
$bad = $objects;
$bad['mission']['m01']['events'][] = $battle;
rejects(static fn () => HeroRpgRules::check($bad, 'w'), 'invalid_value', '/mission/m01/events');
$bad = $objects;
$bad['mission']['m02']['encounter'] = 'battle';
$bad['mission']['m02']['events'][] = $battle;
rejects(static fn () => HeroRpgRules::check($bad, 'w'), 'invalid_value', '/mission/m02/encounter');
$bad = $objects;
$bad['mission']['m03']['encounter'] = 'story';
rejects(static fn () => HeroRpgRules::check($bad, 'w'), 'invalid_value', '/mission/m03/events');
$bad = $objects;
$bad['world']['w']['hero_rpg']['campaign_policy']['roster_after_node']['node_id'] = 'fehlt';
rejects(static fn () => HeroRpgRules::check($bad, 'w'), 'missing_reference', '/world/w/hero_rpg/campaign_policy/roster_after_node');
$bad = $objects;
$bad['mission']['m03']['events'][0]['config']['team_size'] = 1;
rejects(static fn () => HeroRpgRules::check($bad, 'w'), 'invalid_value', '/mission/m03/events/0/config');
$bad = $objects;
$bad['world']['w']['hero_rpg']['heroes'][0]['train_resource_id'] = 'unbekannt';
$bad['world']['w']['hero_rpg']['heroes'][0]['train_cost'] = 2;
rejects(static fn () => HeroRpgRules::check($bad, 'w'), 'missing_reference', '/world/w/hero_rpg/heroes/0/train_resource_id');

// Ohne Profil bleibt die bisherige Pflicht bestehen.
$old = $objects;
unset($old['world']['w']['hero_rpg']['campaign_policy']);
unset($old['mission']['m01']['encounter'], $old['mission']['m02']['encounter'], $old['mission']['m03']['encounter']);
$old['mission']['m01']['events'] = [$battle];
$old['mission']['m02']['events'] = [$battle];
HeroRpgRules::check($old, 'w');
$missing = $old;
$missing['mission']['m02']['events'] = [['type' => 'dialog', 'config' => []]];
rejects(static fn () => HeroRpgRules::check($missing, 'w'), 'invalid_value', '/mission/m02/events');

// SquadRules behält die Startfigurenpflicht.
$noStarter = $config;
$noStarter['heroes'][0]['starter'] = false;
$noStarter['heroes'][1]['starter'] = false;
rejects(static fn () => SquadRules::config($noStarter, '/config'), 'invalid_value', '/config/heroes');

echo "PASS squad and mixed campaign rules\n";
