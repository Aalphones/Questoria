<?php
spl_autoload_register(static function($class){if(str_starts_with($class,'App\\')){$path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';if(is_file($path))require $path;}});
foreach(json_decode(file_get_contents($argv[1]??sys_get_temp_dir().DIRECTORY_SEPARATOR.'questoria-runner-chunks-fixtures.json'),true) as $entry){$config=$entry['config'];App\Authoring\RunnerRules::check($config,'/config');$compiled=App\Authoring\RunnerRules::compile($config);if($compiled!=$entry['compiled'])throw new Exception('PHP/TS compilation mismatch');if(App\Authoring\RunnerRules::yield($config,'ore')!==$entry['state']['pickups'])throw new Exception('Loot mismatch');$bad=$config;$bad['course']['chunks'][2]['length']++;$rejected=false;try{App\Authoring\RunnerRules::check($bad,'/config');}catch(App\Authoring\DraftError $e){$rejected=true;}if(!$rejected)throw new Exception('Variant mismatch accepted');echo $config['profile'].' PHP compile equal, objective, resource yield, malformed variant rejected'.PHP_EOL;}

$guide=App\Mcp\ContentSchemaCatalog::guide('runner',2);if(!isset($guide['schema']))throw new Exception('MCP authoring guide missing');
$mechanics=json_decode(file_get_contents(dirname(__DIR__,2).'/data/_authoring/schemas/v2/mechanics.json'),true);$runner=null;foreach($mechanics as $section){if(isset($section['runner'])){$runner=$section['runner'];break;}}$mission=$runner['examples']['chunks']['operations'][0]['definition'];App\Authoring\DefinitionSchema::check('mission',$mission,'/mission',2);echo 'Real MCP example mission schema accepted'.PHP_EOL;

foreach (['compact','wide'] as $profile) {
    $cameraMission = $mission;
    $cameraMission['events'][0]['config']['camera_profile'] = $profile;
    App\Authoring\DefinitionSchema::check('mission', $cameraMission, '/mission', 2);
    App\Authoring\RunnerRules::check($cameraMission['events'][0]['config'], '/config');
}
$cameraMission['events'][0]['config']['camera_profile'] = 'extreme';
foreach ([
    static fn () => App\Authoring\DefinitionSchema::check('mission', $cameraMission, '/mission', 2),
    static fn () => App\Authoring\RunnerRules::check($cameraMission['events'][0]['config'], '/config'),
] as $validate) {
    $rejected=false;
    try {$validate();} catch (App\Authoring\DraftError $error) {$rejected=true;}
    if (!$rejected) throw new Exception('Invalid camera profile accepted');
}
echo 'Camera profiles compact/wide accepted, invalid profile rejected in schema and semantics'.PHP_EOL;
