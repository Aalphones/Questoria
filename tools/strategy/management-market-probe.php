<?php
declare(strict_types=1);
use App\Authoring\DefinitionSchema;
use App\Authoring\DraftError;
use App\Authoring\VariantRules;
use App\Mcp\ContentSchemaCatalog;
spl_autoload_register(static function (string $class): void {
    if (str_starts_with($class,'App\\')) {
        $path=dirname(__DIR__,2).'/backend/src/'.str_replace('\\','/',substr($class,4)).'.php';
        if(is_file($path))require $path;
    }
});
$c=json_decode(file_get_contents('/tmp/questoria-market-fixture.json'),true,flags:JSON_THROW_ON_ERROR);
$defs=ContentSchemaCatalog::guide('strategy_simulation',2)['schema']->{'$defs'};
$check=static function(array $c) use($defs):void{
    DefinitionSchema::validate($defs,'event',['type'=>'strategy_simulation','config'=>$c],'/event');
    VariantRules::check('strategy_simulation',$c,'/event/config',2);
};
$check($c);
$bad=$c;$bad['management']['market']['managers'][0]['site']='missing';
try{$check($bad);throw new RuntimeException('Invalid branch accepted');}catch(DraftError $e){}
$bad=$c;$bad['management']['market']['franchises'][]=['id'=>'double','label'=>'Doppelgebühr','offers'=>$bad['management']['market']['franchises'][0]['offers'],'royalty_percent'=>2,'period_fee'=>0];
try{$check($bad);throw new RuntimeException('Double royalty accepted');}catch(DraftError $e){}
$s=json_decode(file_get_contents('/tmp/questoria-market-save.json'),true);
if(!App\Validators\StrategyManagementSave::valid($s['management']))throw new RuntimeException('Market save rejected');
$s['management']['market']['external']++;
if(App\Validators\StrategyManagementSave::valid($s['management']))throw new RuntimeException('Forged external counts accepted');
echo "Management market schema/semantic validation and bounded checkpoint passed\n";
