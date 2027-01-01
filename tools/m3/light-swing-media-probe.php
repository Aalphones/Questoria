<?php

declare(strict_types=1);

use App\Authoring\Access;
use App\Authoring\Assets;
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftValidator;
use App\Authoring\VariantRules;
use App\Auth\Scopes;
use App\Database\Connection;
use App\Mcp\ContentSchemaCatalog;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = dirname(__DIR__, 2).'/backend/src/'.str_replace('\\', '/', substr($class, 4)).'.php';
        if (is_file($file)) {
            require $file;
        }
    }
});
function check(bool $ok, string $message): void {
    if (!$ok) {
        throw new RuntimeException($message);
    }
}
function reject(callable $action, string $message): void {
    try {
        $action();
    } catch (DomainException) {
        return;
    }
    throw new RuntimeException($message);
}

// Actual two Rap Windglocken configurations; no media is fetched or created for production.
$signals = [
    ['id'=>'gold','label'=>'Gold','shape'=>'circle','color'=>'#EAC35D','x'=>23,'y'=>50,'size'=>30,'image'=>'a20c5fe529aa53f8a411043c0036fe6b.png','hit_shape'=>'circle','reaction'=>'swing'],
    ['id'=>'lila','label'=>'Lila','shape'=>'triangle','color'=>'#A47DC3','x'=>50,'y'=>50,'size'=>30,'image'=>'bebda1b57348cfe2838937ea59f7afad.png','hit_shape'=>'circle','reaction'=>'swing'],
    ['id'=>'blau','label'=>'Blau','shape'=>'diamond','color'=>'#5F9AD9','x'=>77,'y'=>50,'size'=>30,'image'=>'52f1af4ebd5ed37337b58b282899db22.png','hit_shape'=>'circle','reaction'=>'swing'],
];
$first = ['question'=>'Spiele die Windglocken nach.','mode'=>'repeat','signals'=>$signals,'sequence'=>['gold','blau','gold'],'step_ms'=>900,'show_hint'=>true,'question_audio_path'=>'87ba1a6fcd4043529c8ac9d00a0992fc.mp3'];
$second = [...$first,'question'=>'Spiele jetzt die drei Windglocken nach.','sequence'=>['lila','gold','blau'],'question_audio_path'=>'7d72483f2b114669b2bf960c28fcb777.mp3'];
$defs = ContentSchemaCatalog::guide('light_sequence',2)['schema']->{'$defs'};
foreach ([$first,$second] as $config) {
    DefinitionSchema::validate($defs,'light_sequence_config',$config,'/config');
    VariantRules::config('light_sequence',$config,'/config');
}
$pool = ['pool'=>[['id'=>'first',...$first],['id'=>'second',...$second]]];
DefinitionSchema::validate($defs,'light_sequence_variant',$pool,'/config');
$baseMission = ['events'=>[['type'=>'light_sequence','config'=>$first],['type'=>'light_sequence','config'=>$second]]];
$poolMission = ['events'=>[['type'=>'light_sequence','config'=>$pool]]];
foreach ([$baseMission,$poolMission] as $mission) {
    $refs = iterator_to_array(DraftValidator::media($mission,'/mission/probe','mission'),false);
    check(count($refs)===8,'Bell enum must not produce asset references; 6 images and 2 voices required');
    check(count(array_filter($refs,static fn($r)=>$r[2]==='answer'))===6,'All actual bell art stays protected');
    check(count(array_filter($refs,static fn($r)=>$r[2]==='voice'))===2,'Both question recordings stay protected');
    check(!array_filter($refs,static fn($r)=>str_ends_with($r[0],'/reaction')),'Swing is not a sprite ID');
}
// Authoring rejects an unknown reaction and a swing without real image in both variants.
foreach (['bounce','https://foreign.example/swing.png'] as $invalid) {
    $bad=$first;$bad['signals'][0]['reaction']=$invalid;
    reject(static fn()=>DefinitionSchema::validate($defs,'light_sequence_config',$bad,'/config'),'Invalid base reaction accepted');
    $badPool=['pool'=>[['id'=>'bad',...$bad]]];
    reject(static fn()=>DefinitionSchema::validate($defs,'light_sequence_variant',$badPool,'/config'),'Invalid pool reaction accepted');
}
$bad=$first;unset($bad['signals'][0]['image']);
reject(static fn()=>DefinitionSchema::validate($defs,'light_sequence_config',$bad,'/config'),'Swing without image accepted');
$badPool=['pool'=>[['id'=>'bad',...$bad]]];
reject(static fn()=>DefinitionSchema::validate($defs,'light_sequence_variant',$badPool,'/config'),'Pool swing without image accepted');
// Direct kind and optional sfx: no spill-over to a neighboring mechanism, even if a field is named reaction.
$direct=$first;$direct['signals'][0]['sound_asset_id']='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.wav';
$directRefs=iterator_to_array(DraftValidator::media($direct,'/light_sequence/probe','light_sequence'),false);
check(in_array(['/light_sequence/probe/signals/0/sound_asset_id','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.wav','sfx'],$directRefs,true),'Actual optional sfx still protected');
check(count($directRefs)===5,'Direct light_sequence enum still ignored, real references retained');
$blend=json_decode(file_get_contents(__DIR__.'/phoneme-blend-fixture.json'),true,512,JSON_THROW_ON_ERROR);
$blendDefs=ContentSchemaCatalog::guide('arrangement',2)['schema']->{'$defs'};
DefinitionSchema::validate($blendDefs,'arrangement_config',$blend,'/config');
$blendMission=['events'=>[['type'=>'arrangement','config'=>$blend]]];
$blendRefs=iterator_to_array(DraftValidator::media($blendMission,'/mission/probe','mission'),false);
check(in_array(['/mission/probe/events/0/config/phoneme_blend/reaction','fixture-open.png','sprite'],$blendRefs,true),'Phoneme reaction remains real sprite reference');
$untrusted=['events'=>[['type'=>'other','config'=>['signals'=>[['reaction'=>'swing']]]]]];
check(iterator_to_array(DraftValidator::media($untrusted,'/mission/probe','mission'),false)===[['/mission/probe/events/0/config/signals/0/reaction','swing','sprite']],'Unrecognized event never gets media exemption');

// Real protected media authorization against isolated SQLite, not production.
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
(new ReflectionProperty(Connection::class,'instance'))->setValue(null,$db);
$db->exec("CREATE TABLE worlds(world_id TEXT PRIMARY KEY,owner_id INTEGER,blocked INTEGER,status TEXT);
CREATE TABLE drafts(draft_id TEXT PRIMARY KEY,world_id TEXT,created_by INTEGER,contribution_id TEXT,status TEXT);
CREATE TABLE world_assets(asset_id TEXT PRIMARY KEY,world_id TEXT,owner_id INTEGER,contribution_id TEXT,world_use INTEGER,shared INTEGER,status TEXT,sha256 BLOB,roles TEXT,origin TEXT,license TEXT,metadata TEXT);
INSERT INTO worlds VALUES('fixture',1,0,'active'),('foreign',2,0,'active');
INSERT INTO drafts VALUES('draft','fixture',1,NULL,'open');");
$assets=new Assets(Access::mcp(['user_id'=>1,'scopes'=>[Scopes::READ]]));
$png=base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',true);
$ids=array_map(static fn()=>bin2hex(random_bytes(16)).'.png',range(1,5));
[$good,$missing,$foreign,$wrongRole,$corrupt]=$ids;
$malformed='not-a-real-asset.png';
$insert=$db->prepare("INSERT INTO world_assets VALUES(?,?,?,NULL,0,0,'ready',?,?, 'fixture','own',?)");
foreach ([[$good,'fixture',1,'sprite'],[$foreign,'fixture',2,'sprite'],[$wrongRole,'fixture',1,'answer'],[$corrupt,'fixture',1,'sprite'],[$malformed,'fixture',1,'sprite']] as [$id,$world,$owner,$role]) {
    $insert->bindValue(1,$id);$insert->bindValue(2,$world);$insert->bindValue(3,$owner,PDO::PARAM_INT);$insert->bindValue(4,hash('sha256',$png,true),PDO::PARAM_LOB);$insert->bindValue(5,json_encode([$role],JSON_THROW_ON_ERROR));$insert->bindValue(6,json_encode(['usage'=>$world,'mime'=>'image/png','size'=>strlen($png)],JSON_THROW_ON_ERROR));$insert->execute();
}
$madeRoot=!is_dir(Assets::ROOT);if($madeRoot&&!mkdir(Assets::ROOT,0700,true))throw new RuntimeException('fixture directory');
$created=[];
try {
    foreach ([$good,$wrongRole,$corrupt] as $id) {
        $file=Assets::ROOT.'/'.$id;$handle=fopen($file,'xb');if($handle===false)throw new RuntimeException('fixture file');$created[]=$file;fwrite($handle,$id===$corrupt?'corrupt':$png);fclose($handle);
    }
    $context=['draft_id'=>'draft'];
    foreach ([$good,$missing,$foreign,$wrongRole,$corrupt,$malformed] as $id) {
        $blend['phoneme_blend']['reaction']=$id;
        $refs=iterator_to_array(DraftValidator::media(['events'=>[['type'=>'arrangement','config'=>$blend]]],'/mission/probe','mission'),false);
        $reaction=array_values(array_filter($refs,static fn($r)=>str_ends_with($r[0],'/reaction')));
        check($reaction===[['/mission/probe/events/0/config/phoneme_blend/reaction',$id,'sprite']],'Protected reaction reference missing');
        if($id===$good) {
            check($assets->reference('fixture',$context,$id,'sprite',true)['asset_id']===$id,'Authorized actual sprite not accepted');
        } else {
            reject(static fn()=>$assets->reference('fixture',$context,$id,'sprite',true),'Missing, foreign, wrong-role, corrupt or malformed reaction accepted: '.$id);
        }
    }
} finally {
    foreach ($created as $file) unlink($file);
    if($madeRoot) rmdir(Assets::ROOT);
}
echo "PASS actual Windglocken base and pool enum, retained real image/voice/sfx references, strict schema, untouched phoneme reaction and protected asset authorization (missing, foreign owner, wrong role, malformed ID, corrupt bytes).\n";
