<?php

declare(strict_types=1);

use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\VariantRules;
use App\Mcp\ContentSchemaCatalog;
use App\Validators\SavegameValidator;
use App\Exceptions\ApiException;

spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class, 'App\\')) {
        $path = dirname(__DIR__, 2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
        if (is_file($path)) require $path;
    }
});
$c=json_decode(file_get_contents(__DIR__.'/operations-fixture.json'),true,flags:JSON_THROW_ON_ERROR);
$schema=ContentSchemaCatalog::guide('strategy_simulation',2);
if(!($schema['ok']??false)||!isset($schema['mechanic']['examples']->operations_lab))throw new RuntimeException('Operations example missing');
$defs=$schema['schema']->{'$defs'};
$check=static function(array $config)use($defs):void{
    DefinitionSchema::validate($defs,'event',['type'=>'strategy_simulation','config'=>$config],'/event');
    VariantRules::check('strategy_simulation',$config,'/event/config',2);
};
$check($c);$variant=$c;$variant['operations']['tasks'][0]['replace_staff']=true;$check($variant);$check(json_decode(file_get_contents(__DIR__.'/fixture.json'),true,flags:JSON_THROW_ON_ERROR));
$reject=static function(array $bad)use($check):void{
    try{$check($bad);}catch(DraftError){return;}throw new RuntimeException('Invalid operations accepted');
};
$bad=$c;$bad['operations']['staff'][0]['role']='unknown';$reject($bad);
$bad=$c;$bad['operations']['tasks'][0]['requires']=['final'];$reject($bad);
$bad=$c;$bad['operations']['utilities']['links'][0]['to']='unknown';$reject($bad);
$bad=$c;$bad['operations']['interiors'][0]['initial'][]=['id'=>'blocked','type'=>'table','floor'=>'floor','x'=>1,'y'=>2,'rotation'=>0];$reject($bad);
$bad=$c;$bad['operations']['products'][0]['ingredients'][0]['part']='missing';$reject($bad);
$bad=$c;$bad['goal']['task']='missing';$reject($bad);
$validator=(new ReflectionClass(SavegameValidator::class))->newInstanceWithoutConstructor();
$method=new ReflectionMethod(SavegameValidator::class,'strategyCheckpoint');
$raw=file_get_contents(sys_get_temp_dir().'/questoria-operations-checkpoint.json');
$method->invoke($validator,$raw);
$legacy='{"version":1,"definition":"old","tick":0,"sequence":0,"nextId":1,"phase":"active","view":null,"resources":{"supply":1},"structures":[],"troops":[],"bolts":[],"history":[]}';
$method->invoke($validator,$legacy);
$bad=json_decode($raw,true,flags:JSON_THROW_ON_ERROR);$bad['operations']['workers'][0]['fatigue']=1001;
try{$method->invoke($validator,json_encode($bad,JSON_THROW_ON_ERROR));throw new RuntimeException('Invalid operations checkpoint accepted');}catch(ApiException){}
echo "Operations MCP schema, references, cycle, utility, floor access, product/goal checks and old/new checkpoint shape passed.\n";
