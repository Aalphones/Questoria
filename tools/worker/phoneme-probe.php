<?php
// Only synthetic signal fixtures, never playable or generated phoneme audio.
declare(strict_types=1);
use App\Authoring\PhonemeJobs;
use App\Authoring\AssetValidator;
use App\Authoring\DraftError;
spl_autoload_register(static function(string $class):void{if(str_starts_with($class,'App\\'))require dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';});
function no(callable $f):void{try{$f();}catch(DraftError){return;}throw new RuntimeException('Invalid candidate accepted');}
function wav(int $count,bool $gap=false,bool $clip=false):string{$data='';for($i=0;$i<$count;++$i){$v=$gap&&$i>9000&&$i<15000?0:(int)round(($clip?32767:6000)*sin(2*M_PI*220*$i/24000));$data.=pack('v',$v&65535);}return 'RIFF'.pack('V',36+strlen($data)).'WAVEfmt '.pack('VvvVVvv',16,1,1,24000,48000,2,16).'data'.pack('V',strlen($data)).$data;}
$input=['type'=>'speech','role'=>PhonemeJobs::ROLE,'speech_mode'=>'phoneme','phoneme_id'=>'m','voice'=>'qwen_serena','prompt'=>'Mmmmmm'];
assert(PhonemeJobs::input($input,true,'draft')['phoneme_id']==='m');
foreach(['prompt'=>'Mama','voice'=>'piper_thorsten','role'=>'voice','type'=>'image','phoneme_id'=>'__proto__'] as $k=>$v)no(fn()=>PhonemeJobs::input(array_replace($input,[$k=>$v]),true,'draft'));
no(fn()=>PhonemeJobs::input($input,false,'draft'));no(fn()=>PhonemeJobs::input($input,true,null));
PhonemeJobs::checkRole($input,PhonemeJobs::ROLE,'audio/wav',[PhonemeJobs::ROLE]);
no(fn()=>PhonemeJobs::checkRole($input,'voice','audio/wav',['voice']));no(fn()=>PhonemeJobs::checkRole(null,PhonemeJobs::ROLE,'audio/wav',[PhonemeJobs::ROLE]));no(fn()=>PhonemeJobs::checkRole($input,PhonemeJobs::ROLE,'audio/wav',[PhonemeJobs::ROLE,'voice']));
PhonemeJobs::checkRole(null,'voice','audio/mpeg',['voice']);
$ok=AssetValidator::check(wav(24000),'audio/wav',PhonemeJobs::ROLE);if($ok['metadata']['phoneme_review']!=='unverified'||$ok['metadata']['duration_ms']!==1000)throw new RuntimeException('Signal only, never automatic voice');
foreach([wav(8000),wav(24000,true),wav(24000,false,true),wav(100000),'RIFFjunk'] as $bad)no(fn()=>PhonemeJobs::metrics($bad));
echo "PASS curated inputs, role quarantine, 24kHz WAV shape/continuity/clipping/duration and unverified metadata.\n";

// Exercise the real private review transition with deterministic storage/DB stubs, no real world or user.
final class ProbeDb extends PDO {
    public array $job; public array $asset; public array $writes=[];
    public function __construct(array $job,array $asset){$this->job=$job;$this->asset=$asset;}
    public function prepare(string $query,array $options=[]):PDOStatement|false{return new ProbeStatement($this,$query);}
}
final class ProbeStatement extends PDOStatement {
    private mixed $row=false;
    public function __construct(private ProbeDb $db,private string $sql){}
    public function execute(?array $params=null):bool{
        if(str_starts_with($this->sql,'SELECT metadata, roles'))$this->row=$this->db->asset;
        elseif(str_starts_with($this->sql,'SELECT * FROM jobs'))$this->row=$this->db->job;
        elseif(str_contains($this->sql,'SELECT d.world_id, d.contribution_id'))$this->row=['world_id'=>'test-world','contribution_id'=>null];
        elseif(str_starts_with($this->sql,'SELECT UTC_TIMESTAMP'))$this->row=['2026-01-01 00:00:00'];
        elseif(str_starts_with($this->sql,'UPDATE world_assets')){$this->db->asset['roles']=$params[0];$this->db->asset['metadata']=$params[1];$this->db->writes[]='asset';}
        elseif(str_starts_with($this->sql,'UPDATE jobs')){$this->db->job['status']=$params[0];$this->db->job['error']=$params[1];$this->db->writes[]='job';}
        elseif(str_starts_with($this->sql,'INSERT INTO job_events'))$this->db->writes[]='event';
        else throw new RuntimeException('Unexpected SQL: '.$this->sql);
        return true;
    }
    public function fetch(int $mode=PDO::FETCH_DEFAULT,int $cursorOrientation=PDO::FETCH_ORI_NEXT,int $cursorOffset=0):mixed{return $this->row;}
    public function fetchColumn(int $column=0):mixed{return array_values($this->row)[$column]??false;}
}
function reviewService(ProbeDb $db,bool $human):App\Authoring\Jobs{
    $ar=new ReflectionClass(App\Authoring\Access::class);$access=$ar->newInstanceWithoutConstructor();$ar->getConstructor()->invoke($access,$db,7,['development:approve','content:read'],false,false,7);
    $jr=new ReflectionClass(App\Authoring\Jobs::class);$jobs=$jr->newInstanceWithoutConstructor();
    foreach(['db'=>$db,'access'=>$access,'user'=>7,'family'=>'test','canReview'=>true,'operator'=>true,'humanReview'=>$human] as $k=>$v)$jr->getProperty($k)->setValue($jobs,$v);
    return $jobs;
}
$id=bin2hex(random_bytes(16)).'.wav';$dir=App\Authoring\Assets::ROOT;$created=!is_dir($dir);if($created)mkdir($dir,0700,true);$bytes=$ok['bytes'];file_put_contents($dir.'/'.$id,$bytes);
try{
    $sha=hash('sha256',$bytes);$job=['job_id'=>str_repeat('a',32),'input'=>json_encode($input),'result'=>json_encode([$id]),'status'=>'review','type'=>'speech','lease_until'=>null,'user_id'=>7,'world_id'=>'test-world','draft_id'=>'test-draft','proposal_id'=>null];
    $meta=$ok['metadata']+['size'=>strlen($bytes),'mime'=>'audio/wav','prompt_ref'=>$job['job_id'],'draft_id'=>'test-draft','phoneme_id'=>'m','tags'=>[]];
    $asset=['metadata'=>json_encode($meta),'roles'=>json_encode([PhonemeJobs::ROLE]),'origin'=>'generated:qwen3-phoneme','license'=>'own','sha256'=>$sha,'mime'=>'audio/wav'];
    $method=new ReflectionMethod(App\Authoring\Jobs::class,'reviewPhoneme');
    $db=new ProbeDb($job,$asset);no(fn()=>$method->invoke(reviewService($db,false),$job,'approve_phoneme','heard',$sha));assert($db->writes===[]);
    $jobs=reviewService($db,true);no(fn()=>$method->invoke($jobs,$job,'approve_phoneme','heard',str_repeat('0',64)));assert($db->writes===[]);
    no(fn()=>$method->invoke($jobs,array_replace($job,['user_id'=>99]),'approve_phoneme','heard',$sha));assert($db->writes===[]);
    $db->asset['roles']='["voice"]';no(fn()=>$method->invoke($jobs,$job,'approve_phoneme','heard',$sha));assert($db->writes===[]);$db->asset=$asset;
    $db->asset['metadata']=json_encode(array_replace($meta,['phoneme_id'=>'a-long']));no(fn()=>$method->invoke($jobs,$job,'approve_phoneme','heard',$sha));assert($db->writes===[]);$db->asset=$asset;
    $result=$method->invoke($jobs,$job,'approve_phoneme','Test-only human attestation',$sha);assert($result['status']==='ready');assert(json_decode($db->asset['roles'],true)===['voice']);$approved=json_decode($db->asset['metadata'],true);assert($approved['phoneme_review']==='approved'&&$approved['phoneme_review_sha256']===$sha&&$approved['phoneme_review_by']===7);assert($db->writes===['asset','job','event']);
    $db=new ProbeDb($job,$asset);$result=$method->invoke(reviewService($db,true),$job,'reject_phoneme','Test-only rejection',$sha);assert($result['status']==='cancelled'&&json_decode($db->asset['roles'],true)===[PhonemeJobs::ROLE]);assert($db->writes===['job','event']);
    echo "PASS actual review transition (DB stub): human-only, owner/job/role/phoneme/SHA binding, only accepted candidate promoted, reject never voice.\n";
}finally{unlink($dir.'/'.$id);if($created)rmdir($dir);}
