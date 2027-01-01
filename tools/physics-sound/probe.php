<?php

declare(strict_types=1);

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Authoring\PlatformerPhysicsRules;
use App\Mcp\ContentSchemaCatalog;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($path)) { require $path; }
    }
});
$config = json_decode(file_get_contents(__DIR__ . '/../platformer/physics-pilot.json'), true, 512, JSON_THROW_ON_ERROR);
// Fixture can be a whole event or direct config.
$config = $config['config'] ?? $config;
$schema = ContentSchemaCatalog::describe('mission', 2)['schema']->{'$defs'};
$check = static function (array $c) use ($schema): void {
    DefinitionSchema::validate($schema, 'platformer_physics_profile', $c['physics_profile'], '/platformer/physics_profile');
    PlatformerPhysicsRules::check($c, '/platformer');
};
$check($config);
$material = $config['physics_profile']['world']['materials'][0]['id'];
$config['physics_profile']['contact_sounds'] = [['material' => $material, 'impact_sound_asset_id' => 'wood-hit.wav', 'slide_sound_asset_id' => 'wood-roll.wav'], ['material' => 'platformer_terrain', 'impact_sound_asset_id' => 'soil-hit.ogg']];
$check($config);
$names = [];
foreach (DraftValidator::media($config, '/events/0/config', 'mission') as [$path, $id, $role]) {
    if (str_contains($path, '/contact_sounds/')) { $names[$id] = $role; }
}
if (count($names) !== 3 || array_unique(array_values($names)) !== ['sfx']) { throw new RuntimeException('Contact asset roles unprotected'); }
foreach ([['material' => 'unknown', 'impact_sound_asset_id' => 'hit.wav'], ['material' => $material, 'impact_sound_asset_id' => 'bad.png'], ['material' => $material], ['material' => 'platformer_terrain', 'impact_sound_asset_id' => 'https://example.net/hit.wav']] as $bad) {
    $invalid = $config;
    $invalid['physics_profile']['contact_sounds'] = [$bad];
    try { $check($invalid); throw new RuntimeException('Invalid sound accepted'); } catch (DraftError) {}
}
$invalid = $config;
$invalid['physics_profile']['contact_sounds'][] = $config['physics_profile']['contact_sounds'][0];
try { $check($invalid); throw new RuntimeException('Duplicate material accepted'); } catch (DraftError) {}
echo "Material contact SFX schema, actual profile validation and protected media roles PASS.\n";
