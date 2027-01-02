<?php

declare(strict_types=1);

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftValidator;
use App\Authoring\DraftError;
use App\Authoring\RoundRules;
use App\Authoring\VariantRules;
use App\Mcp\ContentSchemaCatalog;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = dirname(__DIR__, 2).'/backend/src/'.str_replace('\\', '/', substr($class, 4)).'.php';
        if (is_file($file)) {
            require $file;
        }
    }
});
$white = [];
foreach (range(0, 7) as $i) {
    $white[] = ['id'=>'w'.$i,'label'=>'Note W'.$i,'x'=>6.25+$i*12.5,'y'=>65,'size'=>12.4,'height'=>60,'key'=>'asdfghjk'[$i],'hit_shape'=>'rectangle'];
}
$black = [];
foreach ([0, 1, 3, 4, 5] as $i=>$gap) {
    $black[] = ['id'=>'b'.$i,'label'=>'Note B'.$i,'x'=>($gap+1)*12.5,'y'=>44,'size'=>7,'height'=>28,'key'=>'wetyu'[$i],'hit_shape'=>'rectangle'];
}
// White key y65 height60 exceeds the existing maximum of 50; use aligned 50%-height actual fixture.
foreach ($white as &$key) {
    $key['height'] = 50;
}
unset($key);
$signals = [...$white,...$black];
$studio = ['black_keys'=>array_column($black,'id'),'banks'=>[],'beats'=>[],'scratch'=>['sprite'=>'test_platter.png','sound_asset_id'=>'test_scratch.mp3'],'volume'=>80,'bpm'=>100];
foreach (['piano','guitar','synth','drums'] as $id) {
    $studio['banks'][] = ['id'=>$id,'samples'=>array_map(static fn(array $s): array=>['signal_id'=>$s['id'],'sound_asset_id'=>'test_'.$id.'_'.$s['id'].'.mp3'],$signals)];
}
foreach (['pop','edm','lofi','hiphop'] as $id) {
    $studio['beats'][] = ['id'=>$id,'bpm'=>100,'lanes'=>[['sound_asset_id'=>'test_hit.mp3','hits'=>[0,4,8,12]]]];
}
$config = ['mode'=>'free_play','question'=>'Test','instrument_background'=>'test_instrument.png','signals'=>$signals,'sequence'=>[],'music_studio'=>$studio];
$defs = ContentSchemaCatalog::guide('light_sequence',2)['schema']->{'$defs'};
DefinitionSchema::validate($defs,'light_sequence_config',$config,'/config');
VariantRules::config('light_sequence',$config,'/config');
$event = ['type'=>'light_sequence','config'=>$config];
if (RoundRules::isScored($event,[])) {
    throw new RuntimeException('Free studio scored.');
}
$refs = iterator_to_array(DraftValidator::media(['events'=>[$event]],'/mission/test','mission'),false);
if(count(array_filter($refs,static fn(array $r):bool=>$r[2]==='sfx'))!==57||!array_filter($refs,static fn(array $r):bool=>$r[1]==='test_platter.png'&&$r[2]==='sprite')) {
    throw new RuntimeException('Missing protected studio media roles: '.json_encode($refs));
}
$bad = [];
$c=$config;$c['mode']='repeat';$c['sequence']=['w0','w1','w2'];$bad[]=$c;
$c=$config;$c['music_studio']['banks'][0]['samples'][0]['signal_id']='w1';$bad[]=$c;
$c=$config;$c['music_studio']['beats'][0]['bpm']=181;$bad[]=$c;
$c=$config;$c['music_studio']['black_keys'][0]='w0';$bad[]=$c;
$c=$config;$c['signals'][8]['x']=40;$bad[]=$c;
$c=$config;$c['music_studio']['scratch']['sound_asset_id']='https://example.com/audio.mp3';$bad[]=$c;
foreach($bad as $c){
    try{DefinitionSchema::validate($defs,'light_sequence_config',$c,'/config');VariantRules::config('light_sequence',$c,'/config');throw new RuntimeException('Invalid studio accepted.');}catch(DraftError){}
}
$art = json_decode(file_get_contents(__DIR__.'/music-studio-art-fixture.json'), true, flags: JSON_THROW_ON_ERROR);
DefinitionSchema::validate($defs,'light_sequence_config',$art,'/config');
VariantRules::config('light_sequence',$art,'/config');
$invalidArt = [];
$c=$art;$c['music_studio']['art_controls']['stop']=$c['music_studio']['art_controls']['platter'];$invalidArt[]=$c;
$c=$art;$c['music_studio']['art_controls']['volume']['track']['height']=1;$invalidArt[]=$c;
$c=$art;$c['music_studio']['art_controls']['platter']['x']=0;$invalidArt[]=$c;
$c=$art;$c['music_studio']['art_controls']['stop']['y']=75;$c['music_studio']['art_controls']['stop']['x']=34;$invalidArt[]=$c;
$c=$art;unset($c['music_studio']['art_controls']);$invalidArt[]=$c;
foreach ($invalidArt as $c) {
    try { DefinitionSchema::validate($defs,'light_sequence_config',$c,'/config');VariantRules::config('light_sequence',$c,'/config');throw new RuntimeException('Invalid on-art studio accepted.'); } catch (DraftError) {}
}
echo "PASS on-art measured geometry, control overlap, invalid slider and bounds, legacy required platter.\n";
echo "PASS actual PHP schema, chromatic geometry, role extraction, unscored free-play and malformed config rejection.\n";
