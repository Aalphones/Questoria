<?php

declare(strict_types=1);

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Authoring\LogicAttentionRules;
use App\Authoring\VisualReadiness;
use App\Mcp\ContentSchemaCatalog;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2).'/backend/src/'.str_replace('\\', '/', substr($class, 4)).'.php';
        if (is_file($path)) {
            require $path;
        }
    }
});
$schema = ContentSchemaCatalog::guide('logic_path', 2)['schema']->{'$defs'};
$sprite = '5716da0fdd224d788a77669e6643e689.png';
$art = ['command_block' => '72e8aff7fa766f4aa7b6b856b0538bcf.png', 'wall' => '2ecbaa2ae08a4fe0a656db835b671c04.png', 'goal' => '01d9274837034fb2af919ce63c6352e6.png'];
$legacy = ['mode' => 'robot', 'question' => 'Bringe den Bot um das Hindernis zum Stern.', 'board' => ['S#G', '...'], 'commands' => ['east', 'south', 'north', 'west'], 'max_commands' => 6, 'max_steps' => 20, 'solution' => ['south', 'east', 'east', 'north']];
$robot = [...$legacy, 'board' => ['S#..', '....', '.#.G'], 'max_commands' => 7, 'max_steps' => 12, 'solution' => ['south', 'east', 'east', 'east', 'south'], 'sprite' => $sprite, 'art' => $art];
$alt = [...$robot, 'solution' => ['south', 'east', 'east', 'south', 'east']];
$network = ['mode' => 'network', 'question' => 'Verbinde die Energiequelle mit der Sternenlampe.', 'columns' => 3,
    'cells' => [['ports' => 2, 'source' => true, 'fixed' => true], ['ports' => 3, 'rotation' => 0], ['ports' => 0, 'fixed' => true], ['ports' => 0, 'fixed' => true], ['ports' => 3, 'rotation' => 1], ['ports' => 8, 'goal' => true, 'fixed' => true]], 'solution' => [0,2,0,0,0,0],
    'network_art' => ['source' => $art['goal'], 'goal' => '64e177e50b507066eac85c66bd521e28.webp', 'connector' => $art['wall']]];
foreach ([$legacy, $robot, $alt, $network] as $config) {
    DefinitionSchema::validate($schema, 'logic_path_config', $config, '/config');
    LogicAttentionRules::logic($config, '/config');
}
$mission = ['events' => [['type' => 'logic_path', 'config' => $robot], ['type' => 'logic_path', 'config' => $network]]];
$actual = iterator_to_array(DraftValidator::media($mission, '/mission/probe', 'mission'),false);
if (count($actual)!==7 || array_filter($actual, static fn($ref)=>$ref[2]!=='sprite')) {
    throw new RuntimeException('Missing actual role refs '.json_encode($actual));
}
if (VisualReadiness::check(['mission'=>['probe'=>$mission]])!==[]) {
    throw new RuntimeException('Unexpected warning despite art');
}
$bad=[...$robot,'solution'=>['east']];
try { LogicAttentionRules::logic($bad,'/config'); throw new RuntimeException('Blocked witness accepted'); } catch (DraftError) {}
try { DefinitionSchema::validate($schema,'logic_path_config',[...$robot,'art'=>['unknown'=>'foo.png']],'/config'); throw new RuntimeException('Unknown art accepted'); } catch (DraftError) {}
echo "PASS old and revised robot/alternate and network routes, strict art schema and 7 actual sprite refs, blocked witness rejection.\n";
