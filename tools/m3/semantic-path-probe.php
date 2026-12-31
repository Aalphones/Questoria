<?php

declare(strict_types=1);

use App\Authoring\AssemblyRules;
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\SemanticPathRules;
use App\Mcp\ContentSchemaCatalog;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = dirname(__DIR__, 2) . '/backend/src/' . str_replace('\\', '/', substr($class, 4)) . '.php';
        if (is_file($file)) {
            require $file;
        }
    }
});
$fixtures = json_decode(file_get_contents(__DIR__ . '/semantic-path-fixture.json'), true, flags: JSON_THROW_ON_ERROR);
$defs = ContentSchemaCatalog::guide('arrangement', 2)['schema']->{'$defs'};
$check = static function (array $config) use ($defs): void {
    DefinitionSchema::validate($defs, 'arrangement_config', $config, '/config');
    AssemblyRules::check('arrangement', $config, '/config');
};
$reject = static function (array $config) use ($check): void {
    try {
        $check($config);
    } catch (DraftError) {
        return;
    }
    throw new RuntimeException('Invalid semantic path accepted');
};
foreach ($fixtures as $fixture) {
    $config = $fixture['config'];
    $check($config);
    foreach ($fixture['paths'] as $path) {
        if (SemanticPathRules::matchChain($config['chain'], $path['path']) !== $path['match']) {
            throw new RuntimeException('Parity: ' . $fixture['name']);
        }
    }
    $bad = $config;
    $bad['chain']['nodes'][0]['id'] = 'missing';
    $reject($bad);
}
$bad = $fixtures[0]['config'];
$bad['chain']['rule']['approved'][0]['variants'][0]['witness'] = ['a2','b','a2'];
$reject($bad);
$bad = $fixtures[2]['config'];
$bad['chain']['topology']['edges'][] = ['d2','d1'];
$bad['chain']['topology']['directed'] = false;
$reject($bad);
$bad = $fixtures[3]['config'];
$bad['chain']['rule']['target'] = 8000000;
$reject($bad);
$check(['mode'=>'sequence','question'=>'Reihe','parts'=>[['id'=>'a','label'=>'A']],'slots'=>[['id'=>'s','x'=>.5,'y'=>.5]],'solutions'=>[['a']]]);
$check(['mode'=>'segment','question'=>'Silben','segments'=>['A','B'],'cuts'=>[[1]]]);
echo "PASS semantic path schema, independent shared fixtures, invalid witnesses and existing arrangement modes\n";

// The current master only invokes this check for explicit spoken_everything worlds.
$spokenCheck = static function (string $kind, array $config): void {
    \App\Authoring\SpokenEverything::check(['mission'=>['test'=>['events'=>[['type'=>$kind,'config'=>$config]]]]]);
};
$missing = static function(string $kind,array $config,string $path) use($spokenCheck):void {
    try{$spokenCheck($kind,$config);}catch(DraftError $e){if($e->path===$path)return;throw $e;}
    throw new RuntimeException('Missing spoken label accepted: '.$path);
};
$chain = $fixtures[0]['config'];
$chain['question_audio_path']='question.mp3';$chain['feedback_correct_audio_path']='correct.mp3';$chain['feedback_wrong_audio_path']='wrong.mp3';
foreach($chain['chain']['nodes'] as &$node){$node['audio_path']='token.mp3';}unset($node);
foreach($chain['chain']['rule']['approved'] as &$approved){$approved['audio_path']='answer.mp3';}unset($approved);
$check($chain);$spokenCheck('arrangement',$chain);
$bad=$chain;unset($bad['chain']['nodes'][0]['audio_path']);$missing('arrangement',$bad,'/mission/test/events/0/config/chain/nodes/0/audio_path');
$bad=$chain;unset($bad['chain']['rule']['approved'][0]['audio_path']);$missing('arrangement',$bad,'/mission/test/events/0/config/chain/rule/approved/0/audio_path');
$bad=$chain;unset($bad['feedback_wrong_audio_path']);$missing('arrangement',$bad,'/mission/test/events/0/config/feedback_wrong_audio_path');
$grid=['assessment'=>['question'=>'Was ergibt 10?','question_audio_path'=>'q.mp3'],'palette'=>[['label'=>'5','audio_path'=>'five.mp3'],['label'=>'Bild','sprite'=>'s.png'],['label'=>'']]];
$spokenCheck('grid_puzzle',$grid);$bad=$grid;unset($bad['assessment']['question_audio_path']);$missing('grid_puzzle',$bad,'/mission/test/events/0/config/assessment/question_audio_path');
$bad=$grid;unset($bad['palette'][0]['audio_path']);$missing('grid_puzzle',$bad,'/mission/test/events/0/config/palette/0/audio_path');
$examples=json_decode(file_get_contents(__DIR__.'/../../data/_authoring/schemas/v2/mechanics.json'),true,512,JSON_THROW_ON_ERROR);
$g=$examples['mechanics']['grid_puzzle']['examples']['merge']['operations'][0]['definition']['events'][0]['config'];$g['palette'][0]['audio_path']='five.mp3';
$gridDefs=ContentSchemaCatalog::guide('grid_puzzle',2)['schema']->{'$defs'};DefinitionSchema::validate($gridDefs,'grid_puzzle_config',$g,'/config');
foreach($examples['mechanics']['grid_puzzle']['examples'] as $example){DefinitionSchema::validate($gridDefs,'grid_puzzle_config',$example['operations'][0]['definition']['events'][0]['config'],'/config');}
$refs=iterator_to_array(\App\Authoring\DraftValidator::media($chain,'/config','mission'),false);
if(!in_array(['/config/feedback_correct_audio_path','correct.mp3','voice'],$refs,true))throw new RuntimeException('Feedback voice reference omitted');
echo "PASS spoken opt-in semantic question/feedback/node/accepted-chain and assessed Grid question/visible label, missing voice/empty or image-only label and media-role checks.\n";

// Invented asset IDs are validation fixtures only, not production recordings.
$blend=json_decode(file_get_contents(__DIR__.'/phoneme-blend-fixture.json'),true,512,JSON_THROW_ON_ERROR);
$check($blend);$spokenCheck('arrangement',$blend);
foreach(['guided','practice','independent'] as $phase){$b=$blend;$b['phoneme_blend']['phase']=$phase;$check($b);if(\App\Authoring\RoundRules::isScored(['type'=>'arrangement','config'=>$b],[])!==($phase==='independent'))throw new RuntimeException('Phoneme scoring phase mismatch');}
$refs=iterator_to_array(\App\Authoring\DraftValidator::media($blend,'/config','mission'),false);
foreach([['/config/chain/nodes/0/audio_path','fixture-m.mp3','voice'],['/config/chain/rule/approved/0/audio_path','fixture-mama.mp3','voice'],['/config/phoneme_blend/chunks/0/audio_path','fixture-ma.mp3','voice'],['/config/phoneme_blend/result_sprite','fixture-fused.png','sprite'],['/config/phoneme_blend/reaction','fixture-open.png','sprite']] as $ref){if(!in_array($ref,$refs,true))throw new RuntimeException('Phoneme asset role missing: '.json_encode($ref));}
$bad=$blend;unset($bad['chain']['nodes'][0]['audio_path']);$reject($bad);
$bad=$blend;$bad['chain']['nodes'][2]['audio_path']='other.mp3';$reject($bad);
$bad=$blend;$bad['chain']['rule']['approved'][0]['audio_path']='fixture-m.mp3';$reject($bad);
$bad=$blend;$bad['phoneme_blend']['known_tokens']=['m','a'];$reject($bad);
$bad=$blend;$bad['phoneme_blend']['chunks'][0]['tokens']=['a','m'];$reject($bad);
$bad=$blend;$bad['phoneme_blend']['mic']=true;$reject($bad);
$bad=$blend;$bad['chain']['nodes'][0]['uses']=2;$reject($bad);
$bad=$blend;unset($bad['phoneme_blend']['result_sprite']);$reject($bad);
echo "PASS phoneme authoring validation, protected voice and sprite roles, scored independent phase only\n";
