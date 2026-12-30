<?php
declare(strict_types=1);
// Technical unit + real query/metadata regression; SQLite is an isolated SQL
// adapter with MySQL row-lock syntax stripped. Full production DB not touched.
spl_autoload_register(static function(string $class):void {
    if(str_starts_with($class,'App\\'))require __DIR__.'/../../backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
});
use App\Authoring\Access;
use App\Authoring\Assets;
use App\Authoring\AssetKeywords;
use App\Authoring\DraftError;
use App\Auth\Scopes;
use App\Database\Connection;
use App\Mcp\AuthorTools;
use App\Mcp\Registry;

function check(bool $ok,string $name):void {
    if(!$ok)throw new RuntimeException($name);
    echo "PASS: $name\n";
}
function rejected(callable $fn,string $reason):bool {
    try{$fn();return false;}catch(DomainException $e){return $e->getMessage()===$reason;}
}
$metadata=AssetKeywords::decoration(['prop'],[],null,['prompt'=>'Wood keycap and shell. Alice PersonalStreet998']);
check(in_array('holz',$metadata['tags'],true)&&in_array('muschel',$metadata['tags'],true)&&!str_contains(json_encode($metadata),'PersonalStreet998'),'Bounded bilingual prompt vocabulary, no private text');
$voice=AssetKeywords::decoration(['voice'],[],null,['prompt'=>'Wood shell Alice']);
check($voice['needs_keywords']===true&&!in_array('wood',$voice['tags'],true),'Voice script never indexed and generic metadata visible as incomplete');
$item=['asset_id'=>'abc.png','roles'=>['prop'],'metadata'=>['label'=>'Runde Holztastenkappe','tags'=>['Holz','keycap','wood','Muschel']]];
check(AssetKeywords::score($item,AssetKeywords::terms('WOOD keycp'),[])!==null,'Case-insensitive AND and fuzzy typo');
check(AssetKeywords::score($item,AssetKeywords::terms('holz* musch?l'),[])!==null,'Wildcard combination');
check(AssetKeywords::score($item,AssetKeywords::terms('metal shell'),[])===null,'Every query term must match');
check(AssetKeywords::score($item,['wood'],['HOLZ'])!==null,'Exact tag filter normalized');
check(rejected(fn()=>AssetKeywords::tags(array_fill(0,33,'x')),'invalid_keywords'),'Bounded tags');
check(rejected(fn()=>AssetKeywords::patch($item['metadata'],['expected_metadata_hash'=>str_repeat('f',64),'add_tags'=>['test']]),'metadata_conflict'),'Optimistic metadata conflict');
$updated=AssetKeywords::patch($item['metadata'],['add_tags'=>['Glas','WOOD'],'remove_tags'=>['muschel']]);
check(in_array('Glas',$updated['tags'],true)&&!in_array('Muschel',$updated['tags'],true)&&count($updated['tags'])===4,'Add/remove deduplicated and preserves other terms');

class ProbePdo extends PDO {
    public function prepare(string $query,array $options=[]):PDOStatement|false {
        return parent::prepare(str_replace(' FOR UPDATE','',$query),$options);
    }
}
$db=new ProbePdo('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
(new ReflectionProperty(Connection::class,'instance'))->setValue(null,$db);
$db->exec("CREATE TABLE worlds(world_id TEXT PRIMARY KEY,owner_id INTEGER,blocked INTEGER,status TEXT,visibility TEXT,active_release_id TEXT);
CREATE TABLE world_grants(world_id TEXT,user_id INTEGER,permission TEXT,status TEXT);
CREATE TABLE world_releases(world_id TEXT,release_id TEXT,manifest TEXT);
CREATE TABLE world_assets(asset_id TEXT PRIMARY KEY,world_id TEXT,owner_id INTEGER,contribution_id TEXT,world_use INTEGER,shared INTEGER,status TEXT,sha256 BLOB,roles TEXT,origin TEXT,license TEXT,metadata TEXT);");
$q=$db->prepare('INSERT INTO worlds VALUES(?,?,?,?,?,?)');
foreach([['own',1,0,'active','private','ro'],['hidden',2,0,'active','private','rh'],['shared',2,0,'active','private','rs'],['public',3,0,'active','community','rp'],['blocked',1,1,'active','private','rb']] as $row)$q->execute($row);
$db->exec("INSERT INTO world_grants VALUES('shared',1,'play','active')");
$q=$db->prepare('INSERT INTO world_releases VALUES(?,?,?)');
foreach(['own'=>'ro','hidden'=>'rh','shared'=>'rs','public'=>'rp','blocked'=>'rb'] as $w=>$r)$q->execute([$w,$r,'{"asset_hashes":{}}']);
$q=$db->prepare("INSERT INTO world_assets VALUES(?,?,?,NULL,0,?,'ready',X'00',?,'origin','own',?)");
$put=static function(string $id,string $world,int $owner,int $shared,string $role='prop')use($q):void{
    $q->execute([$id,$world,$owner,$shared,json_encode([$role]),json_encode(['usage'=>$world,'label'=>'Wood keycap','tags'=>['wood','holz','keycap']])]);
};
for($i=0;$i<55;$i++)$put(sprintf('asset%02d',$i),'own',1,0);
$put('ownSound','own',1,0,'sfx');
$put('sharedVisible','shared',2,1);$put('sharedArchive','shared',2,0);
$put('private','hidden',2,1);$put('community','public',3,1);$put('blockedAsset','blocked',1,1);
$_ENV['OPERATOR_USER_IDS']='1';
$grant=['user_id'=>1,'scopes'=>[Scopes::READ,'assets:write']];
$assets=new Assets(Access::mcp($grant));
$page=$assets->search(null,'prop',['HOLZ'],'wood keyc*',null,'own');
check(count($page['items'])===50&&$page['next_cursor']!==null,'Stable bounded own catalogue page');
$next=$assets->search(null,'prop',['HOLZ'],'wood keyc*',$page['next_cursor'],'own');
check(count($next['items'])===5&&$next['items'][0]['asset_id']==='asset50','Continuation exact and no repeats');
$visible=$assets->search(null,'prop',[],'wood',null,'accessible');
$last=$assets->search(null,'prop',[],'wood',$visible['next_cursor'],'accessible');
$ids=array_column([...$visible['items'],...$last['items']],'asset_id');
check(in_array('sharedVisible',$ids,true)&&in_array('community',$ids,true)&&!array_intersect(['private','sharedArchive','blockedAsset','ownSound'],$ids),'Accessible search respects play, archive, role and blocked status even for operator');
check(rejected(fn()=>$assets->search(null,'prop',[],'wood',$page['next_cursor'],'accessible'),'invalid_cursor'),'Cursor cannot cross scope/query');
$first=$assets->get('own',[],'asset00');
$patched=$assets->updateKeywords('own','asset00',['add_tags'=>['shell','muschel'],'expected_metadata_hash'=>$first['metadata_hash']]);
check($patched['metadata_hash']!==$first['metadata_hash']&&count($assets->search('own','prop',[],'muschel')['items'])===1,'Existing metadata edit immediately searchable');
check(rejected(fn()=>$assets->updateKeywords('hidden','private',['add_tags'=>['no']]),'not_found'),'Ownership prevents editing foreign assets even with direct lookup');
check(rejected(fn()=>$assets->updateKeywords('own','asset00',['tags'=>['foo'],'expected_metadata_hash'=>$first['metadata_hash']]),'metadata_conflict'),'Old hash cannot overwrite new metadata');

$tools=(new AuthorTools($grant))->tools();
$map=[];foreach($tools as $tool)$map[$tool->name]=$tool;
check(isset($map['search_assets'],$map['update_asset_keywords'],$map['reuse_asset']),'New tools registered for MCP discovery');
check($map['update_asset_keywords']->isAllowed([Scopes::READ])===false&&$map['reuse_asset']->isAllowed([Scopes::READ])===false,'Write scope required');
echo "Asset library technical checks passed.\n";
