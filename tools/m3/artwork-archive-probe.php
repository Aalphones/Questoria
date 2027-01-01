<?php

declare(strict_types=1);

use App\Authoring\Access;
use App\Exceptions\ApiException;
use App\Repositories\ArtworkRepository;
use App\Services\DatabaseDump;
use App\Validators\ArtworkPng;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $file = dirname(__DIR__, 2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
        if (is_file($file)) require $file;
    }
});
function check(bool $ok, string $message): void {if (!$ok) throw new RuntimeException($message);}
function reject(callable $fn): void {try {$fn();} catch (ApiException|DomainException) {return;} throw new RuntimeException('Invalid input accepted');}
function chunk(string $type,string $data): string {return pack('N',strlen($data)).$type.$data.hash('crc32b',$type.$data,true);}
function png(int $w=2,int $h=2,?string $raw=null,bool $metadata=true): string {
    $header=pack('NNCCCCC',$w,$h,8,2,0,0,0);
    $raw??=str_repeat("\0".str_repeat("\xff\0\x80",$w),$h);
    return "\x89PNG\r\n\x1a\n".chunk('IHDR',$header).($metadata?chunk('tEXt',"Comment\0private metadata"):'').chunk('IDAT',gzcompress($raw)).chunk('IEND','');
}
$normal=ArtworkPng::decode(base64_encode(png()));
check($normal['width']===2&&$normal['height']===2,'Exact dimensions');
check(!str_contains($normal['png'],'tEXt')&&!str_contains($normal['png'],'private metadata'),'Metadata scrub');
check(ArtworkPng::decode(base64_encode($normal['png']))['hash']===$normal['hash'],'Canonical deterministic encoding');
check(ArtworkPng::decode(base64_encode(png(metadata:false)))['hash']===$normal['hash'],'Same pixels, irrelevant metadata deduped');
foreach (['<svg onload="alert(1)">',png().'extra',substr_replace(png(),'X',25,1),png(1025,1),png(2,2,str_repeat("\0",3)),png(2,2,"\x09".str_repeat("\0",13)),str_repeat('X',2133340)] as $bad) reject(static fn()=>ArtworkPng::decode(base64_encode($bad)));
reject(static fn()=>ArtworkPng::decode('invalid base64\n'));
$db=new PDO('sqlite::memory:',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$db->exec('PRAGMA foreign_keys=ON; CREATE TABLE player_profiles(id INTEGER PRIMARY KEY,user_id INTEGER); INSERT INTO player_profiles VALUES(10,1),(20,2); CREATE TABLE player_artworks(id TEXT PRIMARY KEY,profile_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,world_id TEXT,release_id TEXT,work_id TEXT,title TEXT,frame_index INTEGER,frame_count INTEGER,width INTEGER,height INTEGER,content_hash TEXT,png BLOB,created_at TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(profile_id,world_id,release_id,work_id,frame_index,content_hash));');
$reflection=new ReflectionClass(Access::class);$owner=$reflection->newInstanceWithoutConstructor();
$reflection->getConstructor()->invoke($owner,$db,1,[],true,false,null);
$owner->profile(10);reject(static fn()=>$owner->profile(20));
$repo=new ArtworkRepository($db);
$work=['world_id'=>str_repeat('a',32),'release_id'=>str_repeat('b',32),'work_id'=>'rapunzel_turm_malerei','title'=>'Male, was dir gefällt!','frame_index'=>0,'frame_count'=>1]+$normal;
$a=$repo->store(10,$work);$again=$repo->store(10,$work);
check($a['id']===$again['id']&&count($repo->all(10))===1,'Reload/retry idempotent');
check(!isset($a['png'])&&$repo->all(20)===[]&&$repo->image(20,$a['id'])===null&&!$repo->delete(20,$a['id']),'Profile isolated');
check($repo->image(10,$a['id'])===$normal['png'],'Own actual image');
$other=$repo->store(20,$work);check($other['id']!==$a['id'],'Distinct profile');
for($i=1;$i<ArtworkRepository::MAX_WORKS;$i++)$repo->store(10,array_replace($work,['work_id'=>'piece'.$i]));
reject(static fn()=>$repo->store(10,array_replace($work,['work_id'=>'one-too-many'])));
check($repo->store(10,$work)['id']===$a['id'],'Retry still valid at limit');
check($repo->delete(10,$a['id'])&&$repo->image(10,$a['id'])===null,'Own confirmed delete');
check($repo->image(20,$other['id'])===$normal['png'],'Other profile unchanged');
$db->exec('DELETE FROM player_profiles WHERE id=20');
check($repo->all(20)===[],'Profile removal cascade');
$routes=file_get_contents(dirname(__DIR__,2).'/backend/public/index.php');
check(substr_count($routes,'/api/profiles/{profileId}/artworks')===4&&str_contains($routes,'ArtworkController::class,'),'Authenticated route wiring');
$batch=new ReflectionMethod(DatabaseDump::class,'shouldFlush');
check(!$batch->invoke(null,0,0,3200002),'One maximum PNG fits backup batch');
check($batch->invoke(null,1,3200002,3200002),'Large artwork rows must flush independently');
check(!$batch->invoke(null,499,100000,1000)&&$batch->invoke(null,500,100000,1000),'Legacy row bound retained');
echo "PASS canonical PNG CRC/dimensions/decompression/filter/metadata, actual owner Access, profile-private repository idempotency/quota/own-delete/cascade and route wiring.\n";
