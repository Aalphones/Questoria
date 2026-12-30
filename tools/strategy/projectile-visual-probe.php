<?php
spl_autoload_register(function(string $class):void {
    if (!str_starts_with($class, 'App\\')) return;
    $path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
    if (is_file($path)) require $path;
});
use App\Mcp\ContentSchemaCatalog;
use App\Authoring\DefinitionSchema;
use App\Authoring\StrategyRules;
use App\Authoring\DraftValidator;
use App\Authoring\DraftError;
$guide=ContentSchemaCatalog::guide('strategy_simulation',2);
$mission=json_decode(json_encode($guide['mechanic']['examples']->harbour->operations[0]->definition),true);
DefinitionSchema::check('mission',$mission,'/mission',2);
StrategyRules::check($mission['events'][0]['config'],'/config');
$mission['events'][0]['config']['units'][0]['projectile_visual']=['style'=>'lob','sprite_asset_id'=>'throw.png','impact_sprite_asset_id'=>'hit.webp','sound_asset_id'=>'swing.wav','impact_sound_asset_id'=>'impact.ogg','returns'=>true,'spin'=>true,'trail'=>'lightning','area'=>['style'=>'lightning','radius'=>2,'warning_ticks'=>3,'duration_ms'=>600,'sprite_asset_id'=>'spark.webp']];
DefinitionSchema::check('mission',$mission,'/mission',2);
$media=iterator_to_array(DraftValidator::media($mission,'/mission','mission'),false);
foreach(['throw.png'=>'sprite','hit.webp'=>'sprite','swing.wav'=>'sfx','impact.ogg'=>'sfx','spark.webp'=>'sprite'] as $name=>$role){
 if (!array_any($media,fn($m)=>$m[1]===$name&&$m[2]===$role))throw new Exception('media '.$name);
}
foreach([['style'=>'wrong'],['style'=>'melee','sprite_asset_id'=>'fake.png'],['style'=>'beam','returns'=>true],['style'=>'pulse','area'=>['style'=>'ring','radius'=>12]]] as $bad){
  $invalid=$mission;$invalid['events'][0]['config']['units'][0]['projectile_visual']=$bad;
  try {DefinitionSchema::check('mission',$invalid,'/mission',2);throw new Exception('invalid config accepted');} catch(DraftError $e){}
}
echo "MCP guide, v2 schema and all raster/SFX roles valid; invalid style/melee sprite/beam return/radius rejected.\n";
