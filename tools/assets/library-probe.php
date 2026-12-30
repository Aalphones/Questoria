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
use App\Authoring\AssetReuse;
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
$requested=AssetKeywords::decoration(['prop'],['wood','shell','keycap'],'Holz-Muschel-Tastenkappe',['prompt'=>'A shell shape']);
$oldWorker=AssetKeywords::decoration(['prop'],[],null,$requested);
check($oldWorker['label']==='Holz-Muschel-Tastenkappe'&&in_array('shell',$oldWorker['tags'],true)&&in_array('keycap',$oldWorker['tags'],true),'Requested metadata survives older Worker with empty tag list');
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
        return parent::prepare(str_replace([' FOR UPDATE','UTC_TIMESTAMP() - INTERVAL ? SECOND','ON DUPLICATE KEY UPDATE active=VALUES(active),updated_at=UTC_TIMESTAMP(6)'],['',"datetime('now',printf('-%d seconds',?))",'ON CONFLICT(asset_id,grantee_id) DO UPDATE SET active=excluded.active,updated_at=UTC_TIMESTAMP(6)'],$query),$options);
    }
}
$db=new ProbePdo('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$db->sqliteCreateFunction('UNHEX',static fn($s)=>hex2bin($s),1);
$db->sqliteCreateFunction('UTC_TIMESTAMP',static fn(...$args)=>'2026-01-01 00:00:00',-1);
(new ReflectionProperty(Connection::class,'instance'))->setValue(null,$db);
$db->exec("CREATE TABLE worlds(world_id TEXT PRIMARY KEY,owner_id INTEGER,blocked INTEGER,status TEXT,visibility TEXT,active_release_id TEXT);
CREATE TABLE world_grants(world_id TEXT,user_id INTEGER,permission TEXT,status TEXT);
CREATE TABLE world_releases(world_id TEXT,release_id TEXT,manifest TEXT);
CREATE TABLE world_assets(asset_id TEXT PRIMARY KEY,world_id TEXT,owner_id INTEGER,contribution_id TEXT,world_use INTEGER,shared INTEGER,status TEXT,sha256 BLOB,roles TEXT,origin TEXT,license TEXT,metadata TEXT,mime TEXT,bytes INTEGER,created_at TEXT);
CREATE TABLE users(id INTEGER,blocked_at TEXT,username TEXT,role TEXT);
CREATE TABLE audit_log(user_id INTEGER,action TEXT,target TEXT,reason TEXT,source TEXT);
CREATE TABLE asset_library_versions(asset_id TEXT PRIMARY KEY,family_id TEXT,version_no INTEGER,parent_asset_id TEXT,source_asset_id TEXT,preview_asset_id TEXT,source_ref TEXT,credit TEXT,note TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,archived_at TEXT,UNIQUE(family_id,version_no));
CREATE TABLE asset_library_grants(asset_id TEXT,grantee_id INTEGER,active INTEGER,updated_at TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(asset_id,grantee_id));
CREATE TABLE asset_library_reuses(source_asset_id TEXT,target_asset_id TEXT,PRIMARY KEY(source_asset_id,target_asset_id));
CREATE TABLE asset_uploads(user_id INTEGER,upload_id TEXT,bytes INTEGER,status TEXT,expires_at TEXT);
CREATE TABLE documents(document_id TEXT,owner_id INTEGER);
CREATE TABLE document_files(document_id TEXT,file_id TEXT,bytes INTEGER,status TEXT,created_at TEXT);");
$q=$db->prepare('INSERT INTO worlds VALUES(?,?,?,?,?,?)');
foreach([['own',1,0,'active','private','ro'],['hidden',2,0,'active','private','rh'],['shared',2,0,'active','private','rs'],['public',3,0,'active','community','rp'],['blocked',1,1,'active','private','rb']] as $row)$q->execute($row);
$db->exec("INSERT INTO world_grants VALUES('shared',1,'play','active')");
$q=$db->prepare('INSERT INTO world_releases VALUES(?,?,?)');
foreach(['own'=>'ro','hidden'=>'rh','shared'=>'rs','public'=>'rp','blocked'=>'rb'] as $w=>$r)$q->execute([$w,$r,'{"asset_hashes":{}}']);
$q=$db->prepare("INSERT INTO world_assets(asset_id,world_id,owner_id,contribution_id,world_use,shared,status,sha256,roles,origin,license,metadata) VALUES(?,?,?,NULL,0,?,'ready',X'00',?,'origin','own',?)");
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
$db->exec("UPDATE world_assets SET metadata='{\"usage\":\"own\",\"tags\":[]}' WHERE asset_id='asset54'");
check(array_column($assets->search('own',null,[],'',null,null,true)['items'],'asset_id')===['asset54'],'Existing untagged assets can be found for repair');
$first=$assets->get('own',[],'asset00');
$patched=$assets->updateKeywords('own','asset00',['add_tags'=>['shell','muschel'],'expected_metadata_hash'=>$first['metadata_hash']]);
check($patched['metadata_hash']!==$first['metadata_hash']&&count($assets->search('own','prop',[],'muschel')['items'])===1,'Existing metadata edit immediately searchable');
check(rejected(fn()=>$assets->updateKeywords('hidden','private',['add_tags'=>['no']]),'not_found'),'Ownership prevents editing foreign assets even with direct lookup');
check(rejected(fn()=>$assets->updateKeywords('own','asset00',['tags'=>['foo'],'expected_metadata_hash'=>$first['metadata_hash']]),'metadata_conflict'),'Old hash cannot overwrite new metadata');

$tools=(new AuthorTools($grant))->tools();
$map=[];foreach($tools as $tool)$map[$tool->name]=$tool;
check(isset($map['search_assets'],$map['update_asset_keywords'],$map['reuse_asset']),'New tools registered for MCP discovery');
check(Registry::valid($map['search_assets']->inputSchema['properties']->needs_keywords,true),'Search repair filter is typed boolean');
check($map['update_asset_keywords']->isAllowed([Scopes::READ])===false&&$map['reuse_asset']->isAllowed([Scopes::READ])===false,'Write scope required');
$db->exec("INSERT INTO users VALUES(1,NULL,'one','autor');INSERT INTO users VALUES(2,NULL,'two','autor');INSERT INTO users VALUES(3,NULL,'three','autor');INSERT INTO worlds VALUES('target',1,0,'active','private','rt');INSERT INTO world_releases VALUES('target','rt','{}')");
$sourceId=bin2hex(random_bytes(16)).'.svg';
$sourcePath=Assets::ROOT.'/'.$sourceId;
$data='<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="5" height="5"/></svg>';
$sha=hash('sha256',$data);
$created=[];
$meta=['usage'=>'own','label'=>'Wood shell','tags'=>['wood','shell'],'size'=>strlen($data),'mime'=>'image/svg+xml'];
if(!is_dir(Assets::ROOT))mkdir(Assets::ROOT,0700,true);
try{
    file_put_contents($sourcePath,$data);$created[]=$sourcePath;
    $q=$db->prepare("INSERT INTO world_assets(asset_id,world_id,owner_id,contribution_id,world_use,shared,status,sha256,roles,origin,license,metadata,mime,bytes) VALUES(?, 'own',1,NULL,0,0,'ready',UNHEX(?),'[\"prop\"]','origin','own',?,'image/svg+xml',?)");
    $q->execute([$sourceId,$sha,json_encode($meta),strlen($data)]);
    $reuse=new AssetReuse(Access::mcp($grant));
    check(rejected(fn()=>$reuse->reuse('own','hidden',$sourceId,null),'not_found'),'Reuse denies foreign destination');
    check(rejected(fn()=>$reuse->reuse('hidden','target','private',null),'not_found'),'Reuse denies foreign source');
    $link=$reuse->reuse('own','target',$sourceId,null);
    $linkedPath=Assets::ROOT.'/'.$link['asset_id'];$created[]=$linkedPath;
    check($link['physical_copy']===false&&fileinode($sourcePath)===fileinode($linkedPath)&&hash_file('sha256',$linkedPath)===$sha,'Cross-world alias physically shares inode and exact hash');
    $again=$reuse->reuse('own','target',$sourceId,null);
    check($again['asset_id']===$link['asset_id']&&$again['reused']===true,'Repeated own-world reuse returns same logical ID');
    check($assets->get('target',[],$link['asset_id'])['metadata']['usage']==='target','Target scoped asset metadata and lookup');
    // Real MCP dispatch, real asset bytes, two independent creators plus one outsider.
    $call=static function(int $account,string $name,array $args):array {
        return (new Registry(['user_id'=>$account,'scopes'=>[Scopes::READ,'assets:write']]))->call(['name'=>$name,'arguments'=>$args]);
    };
    $putAsset=static function(string $world,int $owner,string $xml,string $license='own')use($db,&$created):string {
        $id=bin2hex(random_bytes(16)).'.svg';$path=Assets::ROOT.'/'.$id;file_put_contents($path,$xml);$created[]=$path;
        $meta=['usage'=>$world,'label'=>'Wood shell','tags'=>['wood','shell'],'size'=>strlen($xml),'mime'=>'image/svg+xml','style_id'=>'watercolor','prompt_ref'=>'private-job'];
        $db->prepare("INSERT INTO world_assets(asset_id,world_id,owner_id,contribution_id,world_use,shared,status,sha256,roles,origin,license,metadata,mime,bytes) VALUES(?,?,?,NULL,0,0,'ready',UNHEX(?),'[\"prop\"]','personal-original',?,?,'image/svg+xml',?)")
            ->execute([$id,$world,$owner,hash('sha256',$xml),$license,json_encode($meta),strlen($xml)]);
        return $id;
    };
    $v1=$putAsset('own',1,str_replace('width="5"','width="4"',$data));
    $v2=$putAsset('own',1,str_replace('width="5"','width="6"',$data));
    $v3=$putAsset('own',1,str_replace('width="5"','width="7"',$data));
    $duplicate=$putAsset('own',1,str_replace('width="5"','width="6"',$data));
    $preview=$putAsset('own',1,str_replace('width="5"','width="8"',$data));
    $rootArgs=['world_id'=>'own','asset_id'=>$v1,'credit'=>'Original Artist','source_ref'=>'blender-catalog:123','preview_asset_id'=>$preview];
    $root=$call(1,'register_asset_version',$rootArgs);
    check($root['ok']&&$root['asset']['library']['version']===1,'MCP registers immutable v1 with external source id, preview and credit');
    check($call(1,'register_asset_version',$rootArgs)['created']===false,'Identical registration retry idempotent');
    check(($call(1,'register_asset_version',[...$rootArgs,'credit'=>'wrong'])['code']??null)==='version_immutable','Existing version metadata cannot be overwritten');
    check(($call(1,'register_asset_version',['world_id'=>'own','asset_id'=>$v2,'parent_asset_id'=>$v1,'expected_version'=>0,'credit'=>'Original Artist'])['code']??null)==='version_conflict','Stale parent family revision rejected');
    $variant=$call(1,'register_asset_version',['world_id'=>'own','asset_id'=>$v2,'parent_asset_id'=>$v1,'expected_version'=>1,'credit'=>'Original Artist']);
    check($variant['ok']&&$variant['asset']['library']['version']===2&&$variant['asset']['library']['parent_asset_id']===$v1,'Independent upload becomes separate v2 with parent and preserved rights');
    check(($call(1,'register_asset_version',['world_id'=>'own','asset_id'=>$duplicate,'parent_asset_id'=>$v2,'expected_version'=>2,'credit'=>'Original Artist'])['code']??null)==='duplicate_version','Exact byte duplicate cannot become a new family revision');
    check(($call(1,'register_asset_version',['world_id'=>'own','asset_id'=>$v3,'parent_asset_id'=>$v1,'expected_version'=>2,'credit'=>'Wrong'])['code']??null)==='invalid_variant','Variant cannot erase creator credit');
    $third=$call(1,'register_asset_version',['world_id'=>'own','asset_id'=>$v3,'parent_asset_id'=>$v1,'expected_version'=>2,'credit'=>'Original Artist']);
    check($third['ok']&&$third['asset']['library']['version']===3,'Branch from previous revision preserves parent and increments version');
    $history=$call(1,'get_asset_history',['asset_id'=>$v1]);
    check(array_column(array_column($history['items'],'library'),'version')===[3,2,1],'Owner can find older immutable revisions');
    check(hash_file('sha256',Assets::ROOT.'/'.$v1)===$root['asset']['sha256']&&hash_file('sha256',Assets::ROOT.'/'.$v2)===$variant['asset']['sha256'],'Original and derivative bytes unchanged by later registration');
    $query=$call(1,'search_asset_library',['role'=>'prop','query'=>'wood sh?ll','style_id'=>'watercolor','origin'=>'personal','asset_id'=>$v2]);
    check(array_column($query['items'],'asset_id')===[$v2],'Library filters role, style, origin, exact ID and fuzzy search');
    check($call(1,'set_asset_version_archived',['asset_id'=>$v2,'archived'=>true])['ok'],'Version archived without file changes');
    check($call(1,'search_asset_library',['asset_id'=>$v2])['items']===[]&&count($call(1,'search_asset_library',['asset_id'=>$v2,'include_archived'=>true])['items'])===1,'Archive hides only from normal search');
    check($call(1,'get_library_asset',['world_id'=>'own','asset_id'=>$v2])['ok']&&count($call(1,'get_asset_history',['asset_id'=>$v1])['items'])===3,'Archived version still usable and history intact');
    check($call(1,'set_asset_version_archived',['asset_id'=>$v2,'archived'=>false])['ok'],'Version restored to normal discovery');

    check(($call(2,'get_asset_history',['asset_id'=>$v1])['code']??null)==='not_found','Another creator cannot inspect private family');
    check(($call(2,'reuse_asset',['source_world_id'=>'own','world_id'=>'hidden','asset_id'=>$v1])['code']??null)==='not_found','Cross-account reuse denied absent exact grant');
    check($call(1,'set_asset_grant',['asset_id'=>$v1,'username'=>'two','enabled'=>true])['ok'],'Owner explicitly grants just v1');
    $foreign=$call(2,'get_asset_history',['asset_id'=>$v1]);
    check(array_column($foreign['items'],'asset_id')===[$v1]&&!isset($foreign['items'][0]['library']['source_ref'],$foreign['items'][0]['metadata']['prompt_ref']),'Granted creator sees only the exact authorized version without private source/project metadata');
    check(($call(2,'get_library_asset',['world_id'=>'own','asset_id'=>$v2])['code']??null)==='not_found'&&($call(3,'get_library_asset',['world_id'=>'own','asset_id'=>$v1])['code']??null)==='not_found','Other revisions and outsider not exposed');
    check($call(2,'get_library_asset',['world_id'=>'own','asset_id'=>$preview,'version_asset_id'=>$v1])['ok']&&($call(2,'get_library_asset',['world_id'=>'own','asset_id'=>$preview])['code']??null)==='not_found','Linked preview authorized only via exact granted revision');
    $foreignCopy=$call(2,'reuse_asset',['source_world_id'=>'own','world_id'=>'hidden','asset_id'=>$v1]);
    if(!($foreignCopy["ok"]??false)) var_export($foreignCopy);
    check($foreignCopy['ok']&&fileinode(Assets::ROOT.'/'.$foreignCopy['asset_id'])===fileinode(Assets::ROOT.'/'.$v1),'Authorized foreign reuse is a local immutable alias, not a byte copy');
    $created[]=Assets::ROOT.'/'.$foreignCopy['asset_id'];
    $local=$call(2,'get_asset_history',['asset_id'=>$foreignCopy['asset_id']]);
    check($local['items'][0]['library']['source_asset_id']===$v1&&$local['items'][0]['library']['credit']==='Original Artist'&&$local['items'][0]['license']==='own','Copied revision retains source, credit, license');
    check(($call(2,'set_asset_grant',['asset_id'=>$foreignCopy['asset_id'],'username'=>'three','enabled'=>true])['code']??null)==='license_not_shareable','Non-transferable imported own works cannot be given onward');
    $secondCopy=$call(2,'reuse_asset',['source_world_id'=>'hidden','world_id'=>'shared','asset_id'=>$foreignCopy['asset_id']]);
    check($secondCopy['ok'],'Reusing permitted received bytes across same creator worlds');
    $created[]=Assets::ROOT.'/'.$secondCopy['asset_id'];
    check(($call(2,'set_asset_grant',['asset_id'=>$secondCopy['asset_id'],'username'=>'three','enabled'=>true])['code']??null)==='license_not_shareable','Local copy chain cannot launder foreign rights');
    check($call(1,'set_asset_grant',['asset_id'=>$v1,'username'=>'two','enabled'=>false])['ok'],'Revocation of source grant succeeds');
    check(($call(2,'get_library_asset',['world_id'=>'own','asset_id'=>$preview,'version_asset_id'=>$v1])['code']??null)==='not_found','Preview grant also revoked');
    check(($call(2,'reuse_asset',['source_world_id'=>'own','world_id'=>'shared','asset_id'=>$v1])['code']??null)==='not_found','Revocation bars new source reuse');
    check($call(2,'get_library_asset',['world_id'=>'hidden','asset_id'=>$foreignCopy['asset_id']])['ok'],'Existing copied asset and release identity remain intact after revocation');
    check((int)$db->query("SELECT COUNT(*) FROM asset_library_reuses")->fetchColumn()>=3,'Provenance edges retained for cleanup reference protection');
}finally{foreach(array_reverse($created) as $path)@unlink($path);}
echo "Asset library technical checks passed.\n";
