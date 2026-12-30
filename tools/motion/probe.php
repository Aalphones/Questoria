<?php

declare(strict_types=1);
spl_autoload_register(static function (string $class): void {if(str_starts_with($class,'App\\')){$path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';if(is_file($path))require $path;}});
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\DraftBatch;
use App\Authoring\MotionRules;
use App\Authoring\MotionRegistry;
use App\Mcp\ContentSchemaCatalog;
use App\Mcp\MotionTools;
function check(bool $valid,string $label):void{if(!$valid)throw new RuntimeException($label);}
function reject(callable $fn):void{try{$fn();}catch(DraftError){return;}throw new RuntimeException('Invalid recipe accepted');}
$schema=ContentSchemaCatalog::describe('motion',2);check($schema['ok'],'schema');$example=json_decode(json_encode($schema['examples'][0],JSON_THROW_ON_ERROR),true,flags:JSON_THROW_ON_ERROR);DefinitionSchema::check('motion',$example,'/motion',2);
$caps=ContentSchemaCatalog::capabilities();check(in_array('motion',$caps['schema_types'],true)&&count($caps['animation_recipes']['builtins'])>=8,'capabilities');
$builtin=MotionRules::builtins();check(isset($builtin['builtin_rain'],$builtin['builtin_lightning'],$builtin['builtin_flight']),'built-ins');
$input=$example;unset($input['id']);$d=MotionRules::definition($input);check($d['id']===$example['id'],'stable ID');
$malformed=$input;$malformed['tracks'][0]['keys'][1]['at']=0;reject(static fn()=>MotionRules::definition($malformed));
$malformed=$input;$malformed['tracks'][0]['keys'][1]['value']=99999;reject(static fn()=>MotionRules::definition($malformed));
$malformed=$input;$malformed['javascript']='alert(1)';reject(static fn()=>MotionRules::definition($malformed));
$malformed=$input;$malformed['tracks'][]=$malformed['tracks'][0];reject(static fn()=>MotionRules::definition($malformed));
$malformed=$input;$malformed['iterations']='infinite';$malformed['duration_ms']=100;$malformed['tracks']=[['property'=>'opacity','keys'=>[['at'=>0,'value'=>0],['at'=>1,'value'=>1]]]];reject(static fn()=>MotionRules::definition($malformed));
$fake=$d;$fake['name']='Changed';reject(static fn()=>DefinitionSchema::check('motion',$fake,'/motion',2));
$root=['theme_id'=>'world','schema_version'=>2];$batch=new DraftBatch('world',[['op'=>'upsert_content','kind'=>'motion','definition'=>$d]],$root);$entry=iterator_to_array($batch->entries())[0];check($entry[1]===$d['id'],'world import identity');
$config=['pages'=>[['layers'=>[['motion_id'=>$d['id']],['motion_id'=>'builtin_float']]]]];
$objects=['world'=>['world'=>$root],'motion'=>[$d['id']=>$d],'mission'=>['m'=>['events'=>[['type'=>'storybook','config'=>$config]]]]];
MotionRules::catalog($objects,'world');unset($objects['motion']);reject(static fn()=>MotionRules::catalog($objects,'world'));
$worldObjects=['world/world'=>['kind'=>'world','id'=>'world','definition'=>$root+['title'=>'Test','world_type'=>'single_game','single_game'=>['kind'=>'strategy_simulation']]],"motion/{$d['id']}"=>['kind'=>'motion','id'=>$d['id'],'definition'=>$d]];
$source=new class($worldObjects) implements App\Services\ContentSource {
 public function __construct(private array $objects){}
 public function manifest():array{return ['world_id'=>'world','content_hash'=>'test'];}
 public function read(string $file,string $digest):string{return json_encode($this->objects,JSON_THROW_ON_ERROR);}
 public function mime(string $file,string $digest):string{return 'application/json';}
};
$release=(new App\Services\ContentReader($source))->world();check((array)$release['economy']['motion']===[$d['id']=>$d],'immutable released recipe projection');
$tools=(new MotionTools())->tools();check(count($tools)===3&&$tools[2]->isAllowed(['assets:write'])&&!$tools[2]->isAllowed(['content:read']),'scope');
// Actual row persistence and idempotence in a temporary local SQLite database. Production migration uses MySQL/InnoDB.
if(!in_array('sqlite',PDO::getAvailableDrivers(),true)){echo "PHP schema, validation, import, capabilities and scopes passed; PDO SQLite unavailable, database probe not run.\n";exit(0);}
$file=tempnam(sys_get_temp_dir(),'qst-motion-');try{
 $db=new PDO('sqlite:'.$file);$db->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
 $db->exec('CREATE TABLE motion_recipes (motion_id TEXT PRIMARY KEY,name TEXT NOT NULL,tags TEXT NOT NULL,recipe TEXT NOT NULL,created_at TEXT NOT NULL)');
 $library=new MotionRegistry($db);$first=$library->register($input);check($first['created']&&$first['motion_id']===$d['id'],'register');check($library->register($input)['created']===false,'deduplicate');
 unset($library,$db);$db=new PDO('sqlite:'.$file);$db->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);$library=new MotionRegistry($db);
 $saved=$library->get($d['id']);check($saved['recipe']===$first['recipe']&&$saved['import_operation']['definition']===$saved['recipe'],'reopen and import');
 $results=$library->search('Wackeln');check(in_array($d['id'],array_column($results['items'],'motion_id'),true)&&in_array('builtin_wobble',array_column($results['items'],'motion_id'),true),'global search');
 $page=$library->search('',null,2);check(count($page['items'])===2&&$page['next_cursor']!==null,'paging');$after=$library->search('',$page['next_cursor'],2);check(!array_intersect(array_column($page['items'],'motion_id'),array_column($after['items'],'motion_id')),'no duplicate page');
 echo "PHP schema, bounded tracks, immutable IDs, world import/reference checks, scoped MCP tools, durable SQLite registration/reopen/idempotence/search/paging passed.\n";
}finally{unlink($file);}
