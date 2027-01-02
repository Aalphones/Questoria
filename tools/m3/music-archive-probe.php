<?php

declare(strict_types=1);

use App\Authoring\Access;
use App\Exceptions\ApiException;
use App\Repositories\MusicRepository;
use App\Validators\MusicWebm;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = dirname(__DIR__, 2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
        if (is_file($file)) require $file;
    }
});
function check(bool $ok, string $message): void {if (!$ok) throw new RuntimeException($message);}
function reject(callable $fn): void {try {$fn();} catch (ApiException|DomainException) {return;} throw new RuntimeException('Invalid input accepted');}
function ebml(string $id,string $value):string {return hex2bin($id).chr(128+strlen($value)).$value;}
function testWebm(string $type="\x02",string $codec='A_OPUS'):string{
    $track=ebml('d7',chr(1)).ebml('83',$type).ebml('86',$codec).ebml('63a2','OpusHead'.str_repeat('x',20));
    return ebml('1a45dfa3',ebml('4282','webm')).hex2bin('1853806701ffffffffffffff').ebml('1654ae6b',ebml('ae',$track)).ebml('1f43b675',ebml('e7',chr(0)).ebml('a3',hex2bin('81000080').str_repeat('a',12)));
}
$fixture=isset($argv[1])?file_get_contents($argv[1]):testWebm();
$normal=MusicWebm::decode(base64_encode($fixture));
check($normal['audio']===$fixture&&$normal['hash']===hash('sha256',$fixture),'Exact recording bytes');
foreach(['<svg onload="alert(1)">',testWebm("\x01"),testWebm("\x02",'V_VP9'),substr(testWebm(),0,-5),str_replace(ebml('e7',chr(0)),ebml('e7',hex2bin('0186a0')),testWebm()),str_repeat('a',MusicWebm::MAX_BYTES+1),str_replace('webm','matr',testWebm())] as $bad)reject(static fn()=>MusicWebm::decode(base64_encode($bad)));
reject(static fn()=>MusicWebm::decode('invalid base64\n'));
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$db->exec('PRAGMA foreign_keys=ON; CREATE TABLE player_profiles(id INTEGER PRIMARY KEY,user_id INTEGER); INSERT INTO player_profiles VALUES(10,1),(20,2); CREATE TABLE player_music(id TEXT PRIMARY KEY,profile_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,world_id TEXT,release_id TEXT,title TEXT,content_hash TEXT,audio BLOB,created_at TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(profile_id,world_id,release_id,content_hash));');
$reflection=new ReflectionClass(Access::class);$owner=$reflection->newInstanceWithoutConstructor();
$reflection->getConstructor()->invoke($owner,$db,1,[],true,false,null);
$owner->profile(10);reject(static fn()=>$owner->profile(20));
$repo=new MusicRepository($db);
$work=['world_id'=>str_repeat('a',32),'release_id'=>str_repeat('b',32),'title'=>'Mein selbst gespieltes Stück']+$normal;
$a=$repo->store(10,$work);$again=$repo->store(10,$work);
check($a['id']===$again['id']&&count($repo->all(10))===1,'Idempotent retry');
check(!isset($a['audio'])&&$repo->all(20)===[]&&$repo->audio(20,$a['id'])===null&&!$repo->delete(20,$a['id']),'Profile isolated');
check($repo->audio(10,$a['id'])===$normal['audio'],'Own exact original recording');
$other=$repo->store(20,$work);check($other['id']!==$a['id'],'Distinct profile');
for($i=1;$i<MusicRepository::MAX_WORKS;$i++)$repo->store(10,array_replace($work,['hash'=>hash('sha256',(string)$i)]));
reject(static fn()=>$repo->store(10,array_replace($work,['hash'=>hash('sha256','extra')])));
check($repo->store(10,$work)['id']===$a['id'],'Retry still valid at limit');
check($repo->delete(10,$a['id'])&&$repo->audio(10,$a['id'])===null,'Own confirmed delete');
check($repo->audio(20,$other['id'])===$normal['audio'],'Other profile unchanged');
$db->exec('DELETE FROM player_profiles WHERE id=20');
check($repo->all(20)===[],'Profile removal cascade');
$routes=file_get_contents(dirname(__DIR__,2).'/backend/public/index.php');
check(substr_count($routes,'/api/profiles/{profileId}/music')===4&&str_contains($routes,'MusicController::class,'),'Authenticated route wiring');
check(substr_count($routes,'/api/profiles/{profileId}/artworks')===4,'Existing artwork routes unchanged');
echo "PASS bounded WebM Opus, exact original audio, owner Access, profile-private repository idempotency/quota/own-delete/cascade and route wiring.\n";
