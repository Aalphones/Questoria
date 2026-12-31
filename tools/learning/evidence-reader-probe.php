<?php
declare(strict_types=1);
require_once __DIR__ . '/../../backend/src/Repositories/LearningReader.php';
use App\Repositories\LearningReader;
function check(bool $ok, string $message): void { if (!$ok) throw new RuntimeException($message); }
$db = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$db->exec('CREATE TABLE learning_objectives(objective_id TEXT,title TEXT); CREATE TABLE learning_rules(profile_id INTEGER,objective_id TEXT,rule TEXT); CREATE TABLE learning_game_rules(profile_id INTEGER,rule TEXT); CREATE TABLE learning_runs(profile_id INTEGER,run_id TEXT,world_id TEXT); CREATE TABLE learning_results(profile_id INTEGER,run_id TEXT,step INTEGER,round INTEGER,item INTEGER,objectives TEXT,correct INTEGER,retries INTEGER,mode TEXT,stage INTEGER,game_stage INTEGER,evidence TEXT,help TEXT,audio_failed INTEGER,event_type TEXT,occurred_at TEXT);');
$db->exec("INSERT INTO learning_objectives VALUES ('zahlen','Zahlen'),('laute','Laute'); INSERT INTO learning_rules VALUES (1,'zahlen','1'),(2,'zahlen','3'); INSERT INTO learning_game_rules VALUES (1,'3'); INSERT INTO learning_runs VALUES (1,'runA','world'),(2,'runB','world');");
$insert=$db->prepare('INSERT INTO learning_results VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
$row=function(int $i,string $mode,string $evidence,string $help,int $audio=0,string $type='multiple_choice',string $targets='["zahlen"]',int $profile=1)use($insert):void{
 $insert->execute([$profile,$profile===1?'runA':'runB',0,0,$i,$targets,1,0,$mode,1,3,$evidence,$help,$audio,$type,sprintf('2026-12-31 00:%02d:00',$i)]);
};
for($i=1;$i<=5;$i++)$row($i,'read','answer',$i===5?'orientation':'none');
for($i=10;$i<18;$i++)$row($i,'assisted','answer','read_aloud');
$row(18,'heard','answer','none',1);$row(19,'read','activity','none',0,'puzzle');$row(20,'read','legacy','none',0,'puzzle');$row(21,'read','answer','none',0,'arrangement','["zahlen","laute"]');$row(22,'read','answer','shown');
$row(1,'read','answer','none',0,'multiple_choice','["zahlen"]',2);
$reader=new LearningReader($db);$a=$reader->state(1,'world');$b=$reader->state(2,'world');
$byId=static fn(array $state,string $id)=>array_values(array_filter($state['objectives'],static fn($r)=>$r['objective_id']===$id))[0];
$az=$byId($a,'zahlen');$bz=$byId($b,'zahlen');
check(count($az['recent'])===8,'Visible history cap');check(count($az['evidence_recent'])===5,'Qualified history not crowded by hints, audio, legacy game or ambiguous targets');
check($az['evidence_recent'][0]['help']==='orientation','General orientation independently eligible');check($a['game_rule']===3&&$az['rule']===1,'Independent axes');check($b['game_rule']==='auto'&&$bz['rule']===3&&count($bz['evidence_recent'])===1,'Other profile isolated');
check(count($byId($a,'laute')['evidence_recent'])===0,'Ambiguous multiobjective response not graded');
check($reader->state(1,'other')['objectives'][0]['evidence_recent']===[],'World isolation');
echo "PASS actual LearningReader capped evidence, legacy/game/audio/help exclusion, profile/world isolation and independent game preference.\n";
