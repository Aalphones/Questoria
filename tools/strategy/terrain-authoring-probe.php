<?php
spl_autoload_register(function(string $class):void {
    if (!str_starts_with($class, 'App\\')) return;
    $path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
    if (is_file($path)) require $path;
});
use App\Mcp\ContentSchemaCatalog;
use App\Authoring\DefinitionSchema;
use App\Authoring\StrategyRules;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
$guide=ContentSchemaCatalog::guide('strategy_simulation',2);
if (!$guide['ok']||!isset($guide['mechanic']['examples']->crossing_lab)) throw new Exception('guide');
$mission=json_decode(json_encode($guide['mechanic']['examples']->crossing_lab->operations[0]->definition),true);
DefinitionSchema::check('mission',$mission,'/mission',2);
StrategyRules::check($mission['events'][0]['config'],'/mission/events/0/config');
$cfg=$mission['events'][0]['config'];
foreach(['unknown unit','duplicate tile','illegal placement'] as $problem){
    $bad=$cfg;
    if($problem==='unknown unit')$bad['terrain']['movement'][0]['unit']='not_defined';
    elseif($problem==='duplicate tile')$bad['terrain']['tiles'][]=$bad['terrain']['tiles'][0];
    else $bad['starting_buildings'][0]['x']=4;
    try{StrategyRules::check($bad,'/config');throw new Exception('accepted '.$problem);}catch(DraftError $e){echo $problem.': '.$e->path.PHP_EOL;}
}
$changed=$mission;$changed['events'][0]['config']['terrain']['tiles'][0]['sprite_asset_id']='water.png';
$media=iterator_to_array(DraftValidator::media($changed,'/mission','mission'), false);
if(!in_array(['/mission/events/0/config/terrain/tiles/0/sprite_asset_id','water.png','sprite'],$media,true))throw new Exception('media role');
echo "Actual MCP guide and PHP v2 mission validation, terrain reference checks, and sprite role passed.".PHP_EOL;
