<?php
spl_autoload_register(function($c){if(str_starts_with($c,'App\\')){ $p="backend/src/".str_replace('\\','/',substr($c,4)).".php";if(is_file($p))require $p;}});
$x=json_decode(file_get_contents("data/_authoring/schemas/v2/mechanics.json"),true);$defs=App\Mcp\ContentSchemaCatalog::guide("strategy_simulation",2)["schema"]->{'$defs'};
foreach(['campaign_lab','terrain_transport_lab','terrain_operations_lab','terrain_combat_lab','area_ability_lab','construction_lab'] as $k){
$e=$x["mechanics"]["strategy_simulation"]["examples"][$k]["operations"][0]["definition"]["events"][0];App\Authoring\DefinitionSchema::validate($defs,"event",$e,"/event");App\Authoring\VariantRules::check("strategy_simulation",$e["config"],"/event/config",2);echo "$k OK\n";}
