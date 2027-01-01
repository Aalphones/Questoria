<?php
declare(strict_types=1);
spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($path)) { require $path; }
    }
});
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Authoring\RallyRules;
$base = dirname(__DIR__, 2);
$fixtures = json_decode(file_get_contents(__DIR__ . '/../physics-rc/actual-course-fixtures.json'), true, 512, JSON_THROW_ON_ERROR);
$patches = json_decode(file_get_contents(__DIR__ . '/rc-patches.json'), true, 512, JSON_THROW_ON_ERROR);
$catalog = json_decode(file_get_contents($base . '/data/_authoring/schemas/v2/mechanics.json'), true, 512, JSON_THROW_ON_ERROR);
$mission = $catalog['mechanics']['micro_rally']['examples']['diorama_materialien']['operations'][0]['definition'];
foreach ($fixtures as $cfg) {
    if (!isset($patches[$cfg['id']])) { continue; }
    $cfg['physics_profile'] = 'rc-rigid-v1';
    $cfg['terrain_patches'] = $patches[$cfg['id']];
    $cfg['suspension_profile'] = 'trail-v1';
    $mission['events'][0]['config'] = $cfg;
    DefinitionSchema::check('mission', $mission, '/mission', 2);
    RallyRules::check($cfg, '/config');
    $media = iterator_to_array(DraftValidator::media($mission, '/mission', 'mission'), false);
    foreach ($cfg['terrain_patches'] as $i => $p) {
        if (!in_array(['/mission/events/0/config/terrain_patches/' . $i . '/sprite', $p['sprite'], 'sprite'], $media, true)) { throw new RuntimeException('terrain raster role'); }
    }
    $bad = [$cfg, $cfg, $cfg, $cfg, $cfg, $cfg];
    unset($bad[0]['physics_profile']);
    $bad[1]['terrain_patches'][0]['height'] = -.9;
    $bad[2]['terrain_patches'][] = $cfg['terrain_patches'][0];
    $bad[3]['terrain_patches'][0]['x'] = 1;
    $bad[4]['terrain_patches'][0]['sprite'] = 'fake.svg';
    $bad[5]['suspension_profile'] = 'bad';
    foreach ($bad as $invalid) {
        try {
            RallyRules::check($invalid, '/config');
            throw new RuntimeException('invalid terrain accepted');
        } catch (DraftError) {}
    }
}
echo "RC real signed terrain: schema, raster reference, invalid legacy/depth/overlap/road/media rejected.\n";
