<?php
declare(strict_types=1);
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Authoring\VariantRules;
use App\Mcp\ContentSchemaCatalog;
spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($path)) { require $path; }
    }
});
$check = static function (string $kind, array $config): void {
    $defs = ContentSchemaCatalog::guide($kind, 2)['schema']->{'$defs'};
    DefinitionSchema::validate($defs, $kind . '_config', $config, '/config');
    VariantRules::config($kind, $config, '/config');
};
$frame = ['preset'=>'wood'];
$number = ['question'=>'Wo liegt die 4?', 'min'=>0, 'max'=>10, 'target'=>4, 'ui_skin'=>$frame];
$check('number_line',$number);
$check('measuring_tool',['question'=>'Messen', 'instrument'=>'ruler', 'min'=>0, 'max'=>10, 'initial'=>0, 'increment'=>1, 'target_value'=>5,'ui_skin'=>$frame]);
$input=['question'=>'Zahl','input_type'=>'number','accepted_answers'=>['7'],'ui_skin'=>['frame_asset_id'=>'shell-frame.webp','ink'=>'light','keycaps'=>[['sprite_asset_id'=>'shell-a.webp'],['sprite_asset_id'=>'shell-b.webp'],['sprite_asset_id'=>'shell-seven.webp','key'=>'7']]]];
$check('text_input',$input);
$refs=iterator_to_array(DraftValidator::media($input,'/config','mission'),false);
if(count($refs)!==4 || !array_all($refs,static fn($r)=>$r[2]==='sprite'))throw new RuntimeException('Missing themed asset reference validation');
$reject=static function(string $kind,array $c) use($check):void{try{$check($kind,$c);}catch(DraftError){return;}throw new RuntimeException('Invalid skin accepted');};
$bad=$input;$bad['ui_skin']['keycaps'][0]['key']='7';$reject('text_input',$bad);
$bad=$number;$bad['ui_skin']['frame_asset_id']='https://outside.test/a.png';$reject('number_line',$bad);
$bad=$number;$bad['ui_skin']['frame_asset_id']='vector.svg';$reject('number_line',$bad);
echo "PASS named and custom skin schema, semantic key mapping, all raster media references, invalid foreign URL/SVG and duplicates rejected\n";

$clock=['question'=>'Uhrzeit','instrument'=>'clock','min'=>0,'max'=>1439,'initial'=>0,'increment'=>1,'target_value'=>195,'ui_skin'=>['frame_asset_id'=>'8607fa1465273990d2082680b5c6c57c.png','ink'=>'dark'],'instrument_window'=>['x'=>72/512,'y'=>72/512,'w'=>368/512,'h'=>368/512,'aspect'=>1]];
$check('measuring_tool',$clock);$bad=$clock;unset($bad['ui_skin']);$reject('measuring_tool',$bad);$bad=$clock;$bad['instrument_window']['h']=.5;$reject('measuring_tool',$bad);$bad=$clock;$bad['instrument_window']['x']=.5;$reject('measuring_tool',$bad);$bad=$clock;$bad['instrument']='balance';$reject('measuring_tool',$bad);$legacy=$clock;unset($legacy['ui_skin'],$legacy['instrument_window']);$check('measuring_tool',$legacy);
echo "PASS actual PHP clock aperture approval/invalid ellipse, overflow, absent art and legacy defaults.\n";
