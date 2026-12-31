<?php
spl_autoload_register(static function($class){if(str_starts_with($class,'App\\')){$path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';if(is_file($path))require $path;}});
use App\Authoring\RallyRules;
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftValidator;
use App\Authoring\DraftError;
$catalog=json_decode(file_get_contents(dirname(__DIR__,2).'/data/_authoring/schemas/v2/mechanics.json'),true,512,JSON_THROW_ON_ERROR);
$mission=$catalog['mechanics']['micro_rally']['examples']['diorama_materialien']['operations'][0]['definition'];
DefinitionSchema::check('mission',$mission,'/mission',2);
$c=$mission['events'][0]['config'];RallyRules::check($c,'/config');
$expect=['ground_texture','road_texture','edge_texture','ramp_texture'];
$media=iterator_to_array(DraftValidator::media($mission,'/mission','mission'),false);
foreach($expect as $key){if(!in_array(['/mission/events/0/config/'.$key.'/texture_asset_id',$c[$key]['texture_asset_id'],'texture'],$media,true))throw new Exception('Missing material role '.$key);$c[$key]['role']='background';}
$mission['events'][0]['config']=$c;DefinitionSchema::check('mission',$mission,'/mission',2);RallyRules::check($c,'/config');$media=iterator_to_array(DraftValidator::media($mission,'/mission','mission'),false);
foreach($expect as $key){if(!in_array(['/mission/events/0/config/'.$key.'/texture_asset_id',$c[$key]['texture_asset_id'],'background'],$media,true))throw new Exception('Missing explicit background role '.$key);}
$direct=['single_game'=>['kind'=>'micro_rally','config'=>$c]];$media=iterator_to_array(DraftValidator::media($direct,'/world','world'),false);
foreach($expect as $key){if(!in_array(['/world/single_game/config/'.$key.'/texture_asset_id',$c[$key]['texture_asset_id'],'background'],$media,true))throw new Exception('Missing direct material role '.$key);}
foreach([['texture_asset_id'=>'fake.svg','meters'=>2],['texture_asset_id'=>'test.webp','meters'=>0],['texture_asset_id'=>'test.webp','meters'=>2,'role'=>'sprite'],['texture_asset_id'=>'test.webp','meters'=>2,'other'=>1]] as $bad){$invalid=$c;$invalid['road_texture']=$bad;$rejected=false;try{RallyRules::check($invalid,'/config');}catch(DraftError){$rejected=true;}if(!$rejected)throw new Exception('Malformed raster accepted');}
echo "RC material real mission schema + PHP semantics + protected exact default/explicit background and direct-world references PASS\n";
