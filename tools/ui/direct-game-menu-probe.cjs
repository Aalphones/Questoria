/** Direct gameplay menu smoke: actual template, pause/abandon handlers and viewport declarations. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../frontend/src/app/features/single-game');
const read=(name,ext)=>fs.readFileSync(path.join(root,name+'.'+ext),'utf8');
const signal=(initial)=>{let value=initial;const get=()=>value;get.set=(next)=>{value=next};return get};
const method=(source,name,next)=>source.slice(source.indexOf(name),source.indexOf(next,source.indexOf(name)));
const execute=(source,start,end,helpers={})=>{
  const declaration=method(source,start,end).trim().replace(/^protected /,'');
  const i=declaration.indexOf('{'),body=declaration.slice(i+1,declaration.lastIndexOf('}'));
  const keys=Object.keys(helpers);
  return new Function(...keys,'return async function(){'+body+'}')( ...keys.map(k=>helpers[k]) );
};
(async()=>{
  for(const name of ['single-game','hill-single']){
    const ts=read(name,'ts'),html=read(name,'html'),css=read(name,'scss');
    assert.match(html,/class="direct-gear"[^>]+aria-label="Spielmenü"/);
    assert.match(html,/\[class\.episode--single-menu\]=/);
    assert.match(html,/\[isPause\]="true"/);
    assert.match(html,/mapLabel="Galaxie"/);
    assert.match(html,/\[resumeGame\]="stage.resumeAction\(\)"/);
    assert.match(html,/\(isOpenChange\)="menuChanged\(\$event\)"/);
    assert.match(html,/game-menu-content class="direct-menu-actions"/);
    assert.match(html,/\(click\)="confirmAbandon\.set\(false\)"/);
    assert.match(html,/\(click\)="abandon\(\)"/);
    assert.match(html,/@else\{\s*<nav>/); // Lobby navigation remains.
    assert.match(css,/inset-block-start:max\(\.45rem,env\(safe-area-inset-top\)\)/);
    assert.match(css,/inset-inline-end:max\(\.45rem,env\(safe-area-inset-right\)\)/);
    assert.match(css,/@include frame\.game-gear/);
    assert.match(fs.readFileSync(path.resolve(root,"../../../styles/_frame.scss"),"utf8"),/inline-size:clamp\(56px,8vmin,68px\)/);
    assert.match(css,/grid-template-rows:minmax\(0,1fr\)/);
    const calls=[];
    const data={confirmAbandon:signal(false),stage:{isOpen:signal(true)},
      busy:signal(false),cardAnimating:signal(false),loading:signal(false),sending:false,
      stats:()=>({serial:17}),progress:()=>({serial:17}),match:()=>({phase:'active',kind:'hill_climb',replay:'replay'}),
      dispatch:async(x)=>{calls.push(x);return true},pending:{session:'saved',finish:false},error:signal('')};
    const run=execute(ts,'protected async abandon(){',name==='single-game'?'protected equip(':'private async dispatch(',{
      stepCount:()=>9,hillCursor:()=>9
    });
    await run.call(data);
    assert.equal(calls.length,0,'first click confirms only');
    assert.equal(data.confirmAbandon(),true);
    await run.call(data);
    assert.deepEqual(calls,[{type:'single_game_abandon',serial:17,expected:9}]);
    assert.equal(data.confirmAbandon(),false);assert.equal(data.stage.isOpen(),false);
    data.confirmAbandon.set(false);data.stage.isOpen.set(true);calls.length=0;
    data.dispatch=async(x)=>{calls.push(x);return false};
    await run.call(data);await run.call(data);
    assert.equal(calls.length,1);assert.equal(data.confirmAbandon(),true);
    assert.equal(data.stage.isOpen(),true,'failed abort remains in paused confirmation');
    if(name==='hill-single'){
      assert.match(ts,/single_game_hill_checkpoint/);
      assert.match(ts,/single_game_hill_finish/);
      assert.match(html,/\(sessionCheckpoint\)="checkpoint\(\$event\)"/);
      assert.match(html,/\(sessionFinished\)="finish\(\$event\)"/);
      assert.match(html,/\[disabled\]="loading\(\)\|\|saving\(\)"/);
    }else{
      assert.match(ts,/providers: \[StagePause\]/);assert.match(ts,/strategyFlush\(\)/);
      for(const token of ['raceStarted','raceAdvanced','movePlayed','externalCommit','externalFlush'])assert.ok(html.includes(token),token);
    }
    console.log(name,'actual menu / 56px safe-area / active layout / two-phase save-confirmation PASS');
  }
})().catch(err=>{console.error(err);process.exit(1)});
