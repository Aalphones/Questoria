<?php

declare(strict_types=1);

use App\Authoring\AssemblyRules;
use App\Authoring\DraftError;
use App\Authoring\InteractionRules;
use App\Authoring\MathWorkbenchRules;
use App\Authoring\QuantityRules;
use App\Authoring\RecipeRules;

spl_autoload_register(static function (string $class): void {
    $filename = __DIR__.'/../../backend/src/'.str_replace('\\', '/', substr($class, 4)).'.php';
    if (str_starts_with($class, 'App\\') && is_file($filename)) {
        require $filename;
    }
});
function expect(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}
function rejects(callable $fn): void
{
    try {
        $fn();
    } catch (DraftError) {
        return;
    }
    throw new RuntimeException('Expected authoring rejection');
}
expect(QuantityRules::evaluateIntegerRelation([['value'=>7,'coefficient'=>1],['value'=>2,'coefficient'=>-1]],'equal',5),'difference');
expect(!QuantityRules::evaluateIntegerRelation([['value'=>9007199254740991,'coefficient'=>2]],'greater',1),'overflow');
$config=['question'=>'Teile','groups'=>[['label'=>'A','initial'=>5,'capacity'=>5],['label'=>'B','initial'=>0,'capacity'=>5]],'inventory'=>5,'number_space'=>5,'partition'=>['target'=>5,'symmetry'=>'unordered','distinct'=>3],'solution'=>[5,0]];
MathWorkbenchRules::check('quantity_board',$config,'/q');
rejects(static fn()=>MathWorkbenchRules::check('quantity_board',array_replace($config,['partition'=>['target'=>5,'symmetry'=>'unordered','distinct'=>4]]),'/q'));
rejects(static fn()=>MathWorkbenchRules::check('quantity_board',array_replace($config,['quantity_flash'=>['group'=>0,'count'=>3]]),'/q'));
$recipe=['id'=>'join','match'=>'multiset','inputs'=>[['kind'=>'one','count'=>2,'value'=>1]],'outputs'=>[['kind'=>'two','count'=>1,'value'=>2]],'conserve_value'=>true];
$variables=[['id'=>'one','label'=>'one','initial'=>2,'max'=>10,'value'=>1],['id'=>'two','label'=>'two','initial'=>0,'max'=>10,'value'=>2]];
RecipeRules::checkScene($recipe,array_column($variables,null,'id'),0,'/r');
expect(RecipeRules::sceneValues($recipe,$variables,[2,0],0)===[0,1],'atomic transform');
expect(RecipeRules::sceneValues($recipe,$variables,[1,0],0)===null,'insufficient stock');
$action=['id'=>'mix','scene'=>'lab','label'=>'mix','prompt'=>'mix','tool'=>'hand','gesture'=>'stroke','goal'=>2,'zone'=>['x'=>0,'y'=>0,'width'=>1,'height'=>1],'recipe'=>$recipe];
$scene=['mode'=>'process','start_scene'=>'lab','scenes'=>[['id'=>'lab','label'=>'lab','background'=>'x.png','layers'=>[]]],'tools'=>[['id'=>'hand','label'=>'Hand']],'variables'=>$variables,'actions'=>[$action]];
InteractionRules::config($scene,'/s');
$blocked=$scene;$blocked['variables'][0]['initial']=1;
rejects(static fn()=>InteractionRules::config($blocked,'/s'));
$assembly=['mode'=>'configuration','question'=>'join','parts'=>[['id'=>'one','label'=>'one','quantity'=>2,'properties'=>['value'=>1]],['id'=>'two','label'=>'two','properties'=>['value'=>2]]],'slots'=>[['id'=>'s1','x'=>.3,'y'=>.4,'accept'=>['one']],['id'=>'s2','x'=>.6,'y'=>.4,'accept'=>['one']],['id'=>'out','x'=>.5,'y'=>.7,'required'=>false,'accept'=>['two']]],'recipe_witness'=>['one','one'],'recipe'=>$recipe,'recipe_output_slots'=>['out']];
AssemblyRules::check('assembly_composer',$assembly,'/a');
rejects(static fn()=>AssemblyRules::check('assembly_composer',array_replace($assembly,['recipe_output_slots'=>['s1']]),'/a'));
echo "PASS quantity/recipe authoring witness, partition limits, scene reachable/blocked and assembly output-slot guards\n";

$quantityFixtures = json_decode(file_get_contents(__DIR__.'/numeria-quantity-scene-fixtures.json'), true, 512, JSON_THROW_ON_ERROR);
expect(count($quantityFixtures) === 100, 'actual live/draft configs');
$area = ['sprite' => '326035a80b21ab0f8d65c235c42c77d5.png', 'aspect' => 1.5, 'inside' => ['x' => .11458, 'y' => .25977, 'w' => .76042, 'h' => .72461], 'open_front' => true];
foreach ($quantityFixtures as $fixture) {
    $q = $fixture['config'];
    unset($q['id']);
    $defs = json_decode(file_get_contents(__DIR__.'/../../data/_authoring/schemas/v2/content.schema.json'), false, 512, JSON_THROW_ON_ERROR)->{'$defs'};
    \App\Authoring\DefinitionSchema::validate($defs, 'quantity_board_config', $q, '/q');
    MathWorkbenchRules::check('quantity_board', $q, '/q');
    $q['groups'][0]['area_art'] = $area;
    if (isset($q['quantity_flash'])) {
        $q['quantity_flash']['remember_question'] = 'Merke dir die Lämmer.';
        $q['quantity_flash']['recall_question'] = 'Hole dieselbe Menge.';
    }
    \App\Authoring\DefinitionSchema::validate($defs, 'quantity_board_config', $q, '/q');
    \App\Authoring\DefinitionSchema::validate($defs, 'quantity_board_variant', ['pool'=>[array_merge($q,['id'=>'scene_test'])]], '/q');
    MathWorkbenchRules::check('quantity_board', $q, '/q');
    $q['groups'][0]['area_art']['inside']['x'] = .8;
    rejects(static fn () => MathWorkbenchRules::check('quantity_board', $q, '/q'));
}
echo "PASS 100 exact Numeria configurations and genuine measured area registration, outside-area rejection.\n";
