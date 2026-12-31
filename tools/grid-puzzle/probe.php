<?php
declare(strict_types=1);
require __DIR__.'/../../backend/src/Authoring/DraftError.php';
require __DIR__.'/../../backend/src/Authoring/GridPuzzleRules.php';
use App\Authoring\GridPuzzleRules;
use App\Authoring\DraftError;
$d=json_decode(file_get_contents(__DIR__.'/../../data/_authoring/schemas/v2/mechanics.json'),true,512,JSON_THROW_ON_ERROR);
foreach($d['mechanics']['grid_puzzle']['examples'] as $name=>$example){$c=$example['operations'][0]['definition']['events'][0]['config'];GridPuzzleRules::check($c,'/grid');echo "Authoring $name PASS\n";}
$merge=$d['mechanics']['grid_puzzle']['examples']['merge']['operations'][0]['definition']['events'][0]['config'];$merge['recipes'][0]['inputs']=['five'];try{GridPuzzleRules::check($merge,'/grid');throw new RuntimeException('Invalid conservation accepted');}catch(DraftError $e){if($e->path!=='/grid/recipes/0')throw $e;}
$replay=static fn(array $moves):string=>json_encode(['version'=>1,'moves'=>$moves],JSON_THROW_ON_ERROR);
if(!GridPuzzleRules::validReplay($replay([['type'=>'slide','direction'=>'left'],['type'=>'swap','from'=>2,'to'=>3],['type'=>'place','slot'=>2,'at'=>99,'rotation'=>3],['type'=>'recipe','recipe'=>'bundle','input'=>[1,2],'output'=>[2]]])))throw new RuntimeException('Valid replay rejected');
foreach([[['type'=>'swap','from'=>-1,'to'=>3]],[['type'=>'place','slot'=>4,'at'=>0,'rotation'=>0]],[['type'=>'recipe','recipe'=>'bundle','input'=>[2,2],'output'=>[0]]],[['type'=>'slide','direction'=>'north']],array_fill(0,201,['type'=>'slide','direction'=>'left'])] as $moves)if(GridPuzzleRules::validReplay($replay($moves)))throw new RuntimeException('Invalid replay accepted');
echo "Grid PHP bounded replay, relational authoring and shared-value author check PASS\n";

$labels=$d['mechanics']['grid_puzzle']['examples']['slide']['operations'][0]['definition']['events'][0]['config'];
foreach ([['x'=>1.2], ['scale'=>.1], ['ink'=>'invisible']] as $invalid) {
    $bad=$labels;$bad['palette'][0]['label_layout']=$invalid;
    try {GridPuzzleRules::check($bad,'/grid');throw new RuntimeException('Invalid label layout accepted');} catch (DraftError $e) {if(!str_starts_with($e->path,'/grid/palette/label_layout'))throw $e;}
}
$bad=$labels;$bad['palette'][0]['show_label']=false;
try {GridPuzzleRules::check($bad,'/grid');throw new RuntimeException('Invisible label layout accepted');} catch (DraftError $e) {if($e->path!=='/grid/palette/label_layout')throw $e;}
echo "Grid PHP bounded dynamic label layout PASS\n";
