<?php

declare(strict_types=1);

use App\Authoring\Access;
use App\Authoring\Drafts;
use App\Authoring\DraftReader;
use App\Authoring\WorldGuides;
use App\Auth\Scopes;
use App\Database\Connection;
use App\Mcp\Registry;

require __DIR__ . '/../../backend/vendor/autoload.php';

// Real service and real parameterized database operations. SQLite fixture adapter only translates dialect-specific
// locking / date / insert syntax; actual InnoDB row lock concurrency remains a MySQL deployment/CI check.
final class ProbeDatabase extends PDO
{
    public function query(string $query, ?int $fetchMode = null, mixed ...$fetchModeArgs): PDOStatement|false
    {
        return parent::query(str_replace(' FOR UPDATE', '', $query), $fetchMode, ...$fetchModeArgs);
    }
    public function prepare(string $query, array $options = []): PDOStatement|false
    {
        $query = str_replace([' FOR UPDATE', 'BINARY d.draft_id'], ['', 'd.draft_id'], $query);
        $query = str_replace(' ON DUPLICATE KEY UPDATE object_id = object_id', ' ON CONFLICT DO NOTHING', $query);
        return parent::prepare($query, $options);
    }
}
$db = new ProbeDatabase('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$db->exec('PRAGMA foreign_keys=ON');
$db->sqliteCreateFunction('UTC_TIMESTAMP', static fn (...$args): string => '2027-01-01 09:00:00', -1);
$db->sqliteCreateFunction('DATE_FORMAT', static fn ($value,$format) => $value === null ? null : str_replace(' ', 'T', $value).'Z', 2);
$db->sqliteCreateFunction('IF', static fn ($condition,$yes,$no) => $condition ? $yes : $no, 3);
$connection = new ReflectionProperty(Connection::class, 'instance');
$connection->setValue(null, $db);
$_ENV['OPERATOR_USER_IDS'] = '9';
$_ENV['APP_ENV'] = 'probe';
$db->exec(<<<'SQL'
CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, role TEXT, disabled_scopes TEXT DEFAULT '', blocked_at TEXT);
CREATE TABLE worlds (world_id TEXT PRIMARY KEY, owner_id INTEGER, slug TEXT, status TEXT DEFAULT 'reserved', visibility TEXT DEFAULT 'private', blocked INTEGER DEFAULT 0, contribution_policy TEXT, policy_revision INTEGER DEFAULT 0, active_release_id TEXT);
CREATE TABLE world_releases (world_id TEXT, release_id TEXT, manifest TEXT DEFAULT '{}', PRIMARY KEY(world_id,release_id));
CREATE TABLE world_grants (world_id TEXT,user_id INTEGER,permission TEXT,status TEXT);
CREATE TABLE drafts (draft_id TEXT PRIMARY KEY,world_id TEXT,created_by INTEGER,base_release_id TEXT,purpose TEXT,contribution_id TEXT,status TEXT DEFAULT 'open',revision INTEGER DEFAULT 0);
CREATE TABLE contributions (contribution_id TEXT PRIMARY KEY,world_id TEXT,contributor_id INTEGER,base_release_id TEXT,draft_id TEXT,allowed_kinds TEXT,status TEXT DEFAULT 'draft',submitted_revision INTEGER,diff_hash TEXT,validation_hash TEXT,updated_at TEXT);
CREATE TABLE draft_objects (world_id TEXT,draft_id TEXT,kind TEXT,object_id TEXT,definition TEXT,PRIMARY KEY(world_id,draft_id,kind,object_id));
CREATE TABLE release_objects (world_id TEXT,release_id TEXT,kind TEXT,object_id TEXT,definition TEXT,PRIMARY KEY(world_id,release_id,kind,object_id));
CREATE TABLE world_objects (world_id TEXT,kind TEXT,object_id TEXT,PRIMARY KEY(world_id,kind,object_id));
CREATE TABLE draft_requests (user_id INTEGER,draft_id TEXT,idempotency_key TEXT,request_hash BLOB,response TEXT,PRIMARY KEY(user_id,draft_id,idempotency_key));
CREATE TABLE release_reviews (draft_id TEXT,status TEXT);
CREATE TABLE job_quota_lock (id INTEGER PRIMARY KEY);
INSERT INTO job_quota_lock VALUES (1);
CREATE TABLE jobs (job_id TEXT PRIMARY KEY,user_id INTEGER,world_id TEXT,draft_id TEXT,draft_revision INTEGER,type TEXT,input TEXT,proposal_id TEXT,created_at TEXT,updated_at TEXT,status TEXT DEFAULT 'pending',attempts INTEGER DEFAULT 0,error TEXT,claimed_family TEXT,lease_until TEXT,claimed_by TEXT);
CREATE TABLE job_requests (user_id INTEGER,family TEXT,idempotency_key TEXT,request_hash BLOB,response TEXT,created_at TEXT,PRIMARY KEY(user_id,family,idempotency_key));
CREATE TABLE document_requests (user_id INTEGER,idempotency_key TEXT,request_hash BLOB,response TEXT,PRIMARY KEY(user_id,idempotency_key));
CREATE TABLE audit_log (id INTEGER PRIMARY KEY,user_id INTEGER,action TEXT,target TEXT,reason TEXT,source TEXT);
CREATE TABLE documents (document_id TEXT PRIMARY KEY,kind TEXT,slug TEXT,summary TEXT,version INTEGER,archived_at TEXT,updated_at TEXT,owner_id INTEGER);
CREATE TABLE document_versions (document_id TEXT,version INTEGER,title TEXT,body TEXT,note TEXT,source TEXT,author_id INTEGER,author_name TEXT,approved_by_name TEXT,created_at TEXT,PRIMARY KEY(document_id,version));
SQL);
// Execute the actual migration's closed table/index/FK shape with minimal MySQL→SQLite type/engine normalization.
$migration = file_get_contents(__DIR__ . '/../../backend/src/Migrations/sql/064_world_authoring_guides.sql');
$migration = preg_replace('/ CHARACTER SET ascii COLLATE ascii_bin| UNSIGNED| ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci/', '', $migration);
$migration = str_replace("ENUM('browser','mcp')", 'TEXT', $migration);
$db->exec($migration);
$db->exec($migration); // idempotent on clean DB
$db->exec("INSERT INTO users (id,username,role) VALUES (1,'owner','autor'),(2,'contrib','autor'),(3,'stranger','autor'),(4,'player','spieler'),(9,'operator','autor')");
$policy = json_encode(['enabled'=>true,'allowed_kinds'=>['multiple_choice']], JSON_THROW_ON_ERROR);
$insert = $db->prepare('INSERT INTO worlds (world_id,owner_id,slug,status,visibility,blocked,contribution_policy,policy_revision,active_release_id) VALUES (?,?,?,?,?,?,?,?,?)');
foreach ([['a',1,'heimat','active','private',0,$policy,7,'r1'],['b',1,'unrelated','active','private',0,null,0,'r2'],['c',3,'third','active','private',0,null,0,'r3'],['blocked',1,'blocked','active','private',1,null,0,'rb']] as $row) { $insert->execute($row); }
$db->exec("INSERT INTO world_releases (world_id,release_id) VALUES ('a','r1'),('b','r2'),('c','r3'),('blocked','rb'); INSERT INTO world_grants VALUES ('a',2,'play','active'); INSERT INTO drafts (draft_id,world_id,created_by,base_release_id,purpose) VALUES ('d1','a',1,'r1','test'),('d2','b',1,'r2','test')");
$def = json_encode(['theme_id'=>'a','title'=>'Heimat','subject'=>'test','art_style'=>'Painted original','difficulty_levels'=>[['id'=>'basis','label'=>'Basis']],'arc_overview'=>['title'=>'Heimat','tiles'=>[],'routes'=>[],'stages'=>[]],'maps'=>[]], JSON_THROW_ON_ERROR);
$add=$db->prepare('INSERT INTO release_objects VALUES (?,?,?,?,?)');$add->execute(['a','r1','world','a',$def]);$add->execute(['b','r2','world','b',str_replace('"a"','"b"',$def)]);
$add=$db->prepare('INSERT INTO draft_objects VALUES (?,?,?,?,?)');$add->execute(['a','d1','world','a',$def]);$add->execute(['b','d2','world','b',str_replace('"a"','"b"',$def)]);
$db->exec("INSERT INTO documents VALUES ('start','guide','mcp-start','s',1,NULL,'2027-01-01',NULL); INSERT INTO document_versions (document_id,version,title,body,note,source,author_id,author_name,created_at) VALUES ('start',1,'Start','DYNAMISCHER START V1','','mcp',9,'operator','2027-01-01')");
$grant = static fn (int $id, array $scopes=[Scopes::READ,'draft:write','contribution:create','assets:write']): array => ['user_id'=>$id,'scopes'=>$scopes,'family'=>'probe'];
$owner = new WorldGuides(Access::mcp($grant(1)));
$contributor = new WorldGuides(Access::mcp($grant(2)));
$stranger = new WorldGuides(Access::mcp($grant(3)));
$operator = new WorldGuides(Access::operate($grant(9),['world_id'=>'a']));
$check = static function (bool $ok, string $message): void { if (!$ok) throw new RuntimeException($message); };
$deny = static function (callable $call, string $reason) use ($check): void { try { $call(); throw new RuntimeException('Unexpectedly accepted '.$reason); } catch (DomainException $error) { $check($error->getMessage()===$reason,'Wrong error '.$error->getMessage().' expected '.$reason); } };
$check($owner->read('a')['revision']===0 && $owner->read('b')['purpose']==='', 'Legacy Rev0');
$deny(fn()=>$stranger->read('a'),'not_found');$deny(fn()=>$owner->read('blocked'),'not_found');
$deny(fn()=>WorldGuides::browser(4)->read('a'),'forbidden');
$doc=$owner->save('a',0,'Weltziel','Nur lokale <script>Text, nie ausführen.</script>','k1');
$check($doc['revision']===1 && $doc['purpose']==='Weltziel' && $doc['author_account_id']==='1','Owner save');
$check($owner->save('a',0,'Weltziel','Nur lokale <script>Text, nie ausführen.</script>','k1')===$doc,'Idempotent replay');
$deny(fn()=>$owner->save('a',0,'Other','changed','k1'),'key_reused');
$deny(fn()=>$owner->save('a',0,'Other','changed','k2'),'revision_conflict');
$deny(fn()=>$contributor->save('a',1,'Other','changed','k3'),'not_found');
$read=$contributor->read('a');$check($read['revision']===1 && !$read['can_edit'] && $read['versions']===[] && !isset($read['author_name']),'Contributor active only');
$doc2=$operator->save('a',1,'Neues Leitbild','Orte recherchieren.','k4');$check($doc2['revision']===2 && $doc2['author_account_id']==='9','Operator actual actor');
$check($owner->read('a',[],1)['purpose']==='Weltziel' && count($owner->read('a')['versions'])===2,'History immutable');
$deny(fn()=>$contributor->read('a',[],1),'not_found');
$deny(fn()=>$owner->read('a',['draft_id'=>'d2']),'not_found');
$check($owner->read('b')['revision']===0,'Isolated world');
$deny(fn()=>$owner->save('a',2,str_repeat('x',8193),'r','bad-size'),'invalid_text');$deny(fn()=>$owner->save('a',2,"bad\0",'r','bad-control'),'invalid_text');
$check((int)$db->query("SELECT COUNT(*) FROM world_authoring_guide_versions WHERE world_id='a'")->fetchColumn()===2,'No phantom versions');
$registry = new Registry($grant(1));
$call=static fn(Registry $r,string $name,array $arguments=[]) => $r->call(['name'=>$name,'arguments'=>$arguments]);
$start=$registry->instructions();$check(str_contains($start,'DYNAMISCHER START V1')&&str_contains($start,'world_id')&&mb_strlen($start)<=2000,'Actual connect instructions');
$db->exec("INSERT INTO document_versions (document_id,version,title,body,note,source,author_id,author_name,created_at) VALUES ('start',2,'Start','DYNAMISCHER START V2','','mcp',9,'operator','2027-01-01'); UPDATE documents SET version=2 WHERE document_id='start'");
$check(str_contains($registry->instructions(),'DYNAMISCHER START V2'),'Live stored current guide not static seed');
$db->exec("UPDATE documents SET archived_at='date' WHERE document_id='start'");$check(str_contains($registry->instructions(),'world_id'),'Fallback connection instruction');
$check($call($registry,'get_agent_guide',['world_id'=>'a'])['world_guide']['revision']===2,'Actual Registry AgentGuide retrieval');
$check($call($registry,'get_world',['world_id'=>'a','context'=>['draft_id'=>'d1']])['world_guide']['purpose']==='Neues Leitbild','Actual get_world draft');
$check($call($registry,'get_world_guide',['world_id'=>'b'])['world_guide']['revision']===0,'Actual tool empty world');
$check(!str_contains($registry->instructions(),'Neues Leitbild'),'Private world text not in global startup');
$check(!$call($registry,'get_agent_guide',['world_id'=>'a','context'=>['draft_id'=>'d2']])['ok'],'No wrong draft context');
$other = new Registry($grant(3));$check(!$call($other,'get_world_guide',['world_id'=>'a'])['ok'],'Actual denied MCP read');
$readOnly = new Registry($grant(1,[Scopes::READ]));$check(!in_array('save_world_guide',array_column($readOnly->visible(),'name'),true),'Write not present without scope');
$check(!$call($readOnly,'save_world_guide',['world_id'=>'a','expected_revision'=>2,'purpose'=>'x','rules'=>'y','idempotency_key'=>'z'])['ok'],'Actual denied MCP write');
$begin=$call($registry,'begin_draft',['world_id'=>'a','base_release'=>'r1','purpose'=>'test']);$check($begin['ok']&&$begin['world_guide']['revision']===2,'Actual begin draft returns rules');
$contribRegistry=new Registry($grant(2));$cb=$call($contribRegistry,'begin_contribution',['world_id'=>'a','base_release'=>'r1','purpose'=>'test']);$check($cb['ok']&&$cb['world_guide']['revision']===2&&!$cb['world_guide']['can_edit'],'Actual contribution draft returns rules');
$operation=['op'=>'upsert_content','kind'=>'multiple_choice','local_id'=>'@question','definition'=>['type'=>'multiple_choice','variants'=>['basis'=>['question'=>'Test?','options'=>[['label'=>'Ja'],['label'=>'Nein']],'correct_index'=>0]]]];
$args=['draft_id'=>'d1','expected_revision'=>0,'idempotency_key'=>'edit1','operations'=>[$operation]];
$missing=$call($registry,'apply_changes',$args);$check(!$missing['ok']&&$missing['code']==='world_guide_conflict'&&$missing['current_guide_revision']===2,'Missing guide revision fails before mutation');
$stale=$call($registry,'apply_changes',$args+['expected_guide_revision'=>1]);$check(!$stale['ok']&&$stale['code']==='world_guide_conflict','Stale revision rejected');
$check((int)$db->query("SELECT revision FROM drafts WHERE draft_id='d1'")->fetchColumn()===0,'No draft mutated');
$valid=$call($registry,'apply_changes',$args+['expected_guide_revision'=>2]);$check($valid['ok']&&$valid['revision']===1&&$valid['world_guide_revision']===2,'Actual acknowledged authoring mutation: '.json_encode($valid));
$check($call($registry,'apply_changes',$args+['expected_guide_revision'=>2])===$valid,'Actual edit idempotent');
$legacy=$call($registry,'apply_changes',['draft_id'=>'d2','expected_revision'=>0,'idempotency_key'=>'legacy','operations'=>[$operation]]);$check($legacy['ok']&&$legacy['world_guide_revision']===0,'Legacy content edit unchanged');
$media=['draft_id'=>'d1','type'=>'image','role'=>'sprite','prompt'=>'Painted original flower.','label'=>'Flower','tags'=>['flower'],'idempotency_key'=>'media1'];
$missingMedia=$call($registry,'request_asset_generation',$media);$check(!$missingMedia['ok']&&$missingMedia['code']==='world_guide_conflict','Missing media rule revision');
$staleMedia=$call($registry,'request_asset_generation',$media+['expected_guide_revision'=>1]);$check(!$staleMedia['ok']&&$staleMedia['code']==='world_guide_conflict','Stale media rule revision');
$check((int)$db->query('SELECT COUNT(*) FROM jobs')->fetchColumn()===0,'No stale generation queued');
$correctMedia=$call($registry,'request_asset_generation',$media+['expected_guide_revision'=>2]);$check($correctMedia['ok']&&$correctMedia['world_guide_revision']===2,'Actual media generation queued: '.json_encode($correctMedia));
$check($call($registry,'request_asset_generation',$media+['expected_guide_revision'=>2])===$correctMedia,'Idempotent generation');
$job=$db->query('SELECT input FROM jobs')->fetchColumn();$check(json_decode($job,true)['world_guide_revision']===2,'Queue has actual guide revision not private body');
$legacyMedia=$call($registry,'request_asset_generation',['world_id'=>'b','type'=>'image','role'=>'sprite','prompt'=>'Painted asset.','label'=>'Asset','tags'=>['asset'],'idempotency_key'=>'media-legacy']);$check($legacyMedia['ok']&&$legacyMedia['world_guide_revision']===0,'Legacy world generation unchanged');
$check((int)$db->query('SELECT COUNT(*) FROM jobs')->fetchColumn()===2,'No duplicate media job');
$third=$owner->save('a',2,'Aktueller Zweck','Noch konkretere Regeln.','k5');$check($third['revision']===3,'New rules revision');
$check($call($registry,'request_asset_generation',$media+['expected_guide_revision'=>2])===$correctMedia,'Earlier idempotent job retry survives newer guide');
$newMedia=$media;$newMedia['idempotency_key']='media-stale-after';$check(!$call($registry,'request_asset_generation',$newMedia+['expected_guide_revision'=>2])['ok'],'New stale request rejected after guide revision change');
$check((int)$db->query('SELECT COUNT(*) FROM jobs')->fetchColumn()===2,'No duplicate job after rule change');
$db->exec("UPDATE worlds SET contribution_policy=NULL WHERE world_id='a'");$deny(fn()=>$contributor->read('a'),'not_found');
$noGuideAsset=$call($contribRegistry,'request_asset_generation',['world_id'=>'a','type'=>'image','role'=>'sprite','prompt'=>'Asset','label'=>'Asset','tags'=>['asset'],'idempotency_key'=>'not-authorized']);$check(!$noGuideAsset['ok']&&!isset($noGuideAsset['current_guide_revision']),'No private guide revision leak to playable-only media request');
$overview=$call($contribRegistry,'get_world',['world_id'=>'a','context'=>['release_id'=>'r1']]);$check($overview['ok']&&!isset($overview['world_guide']),'Playable but not contributor: no private guide');
$check((int)$db->query("SELECT policy_revision FROM worlds WHERE world_id='a'")->fetchColumn()===7,'No guide writes changed permission policy revision');
$check($db->query("SELECT active_release_id FROM worlds WHERE world_id='a'")->fetchColumn()==='r1','No guide writes changed live release');
$check((int)$db->query("SELECT COUNT(*) FROM audit_log WHERE action='world.guide.save'")->fetchColumn()===3,'Actual actor audit exactly once');
// Actual authenticated browser controller uses same service, revisions and access (same request-body path).
$controller=new \App\Controllers\WorldGuideController(['id'=>1]);
$list=$controller->index();$check(count($list['items'])===2 && $list['items'][0]['world_id']==='a' && $list['items'][0]['art_style']==='Painted original','Browser actual owner world list and original Art Style');
$view=$controller->show('a');$check($view['guide']['current_revision']===3 && $view['guide']['author_name']==='owner','Browser current with actual author');
$historical=$controller->version('a','1');$check($historical['guide']['purpose']==='Weltziel'&&$historical['guide']['current_revision']===3,'Browser historical version');
$payload=['expected_revision'=>3,'purpose'=>'Browser edit','rules'=>'<b>literal</b>','idempotency_key'=>'browser1'];
$saved=$controller->saveInput('a',$payload);$check($saved['guide']['revision']===4&&$saved['guide']['rules']==='<b>literal</b>','Browser actual save plain text');
$check($controller->saveInput('a',$payload)===$saved,'Browser same request idempotent');
$httpDeny=static function(callable $call,int $status) use ($check):void{try{$call();throw new RuntimeException('Unexpected browser response');}catch(\App\Exceptions\ApiException $error){$check($error->statusCode()===$status,'Wrong browser status');}};
$invalid=$payload;$invalid['idempotency_key']='browser-stale';$httpDeny(fn()=>$controller->saveInput('a',$invalid),409);
$httpDeny(fn()=>(new \App\Controllers\WorldGuideController(['id'=>4]))->index(),403);
$httpDeny(fn()=>(new \App\Controllers\WorldGuideController(['id'=>2]))->show('a'),404); // revoked above
$httpDeny(fn()=>(new \App\Controllers\WorldGuideController(['id'=>3]))->show('a'),404);
$db->prepare('UPDATE worlds SET contribution_policy=? WHERE world_id=?')->execute([$policy,'a']);
$collab=new \App\Controllers\WorldGuideController(['id'=>2]);$check($collab->show('a')['guide']['can_edit']===false && count($collab->index()['items'])===1,'Browser contributor current and own list');
$httpDeny(fn()=>$collab->version('a','1'),404);$httpDeny(fn()=>$collab->saveInput('a',$payload),404);
$admin=new \App\Controllers\WorldGuideController(['id'=>9]);$check(count($admin->index()['items'])===3 && $admin->show('a')['guide']['can_edit'],'Browser operator world list: '.json_encode($admin->index()).' / '.json_encode($admin->show('a')));
// Actual production entry-point wiring and no authoring document in player layer (source boundaries).
$mcp=file_get_contents(__DIR__.'/../../backend/src/Mcp/McpController.php');$check(substr_count($mcp,"'instructions' => \$registry->instructions()")===2,'Initialize and discover use tested current instructions');
$player=file_get_contents(__DIR__.'/../../backend/src/Services/ContentReader.php');$check(!str_contains($player,'WorldGuides')&&!str_contains($player,'world_guide'),'Private guide never player JSON');
echo "PASS actual WorldGuides, Access, Drafts, DraftReader, Registry, current connection instructions, revisions, roles and isolation using PDO SQLite dialect fixture. InnoDB parallel lock/deployment not claimed.\n";
