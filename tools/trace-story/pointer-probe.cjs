const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const esbuild=require('../../frontend/node_modules/esbuild');
const root=path.resolve(__dirname,'../../frontend/src/app');
const modules={
 core:`export const Component=()=>t=>t,DestroyRef=Symbol('destroy'),ElementRef=Symbol('element'),ChangeDetectionStrategy={OnPush:0};export const inject=t=>globalThis.qstInject.get(t);export const signal=v=>{const f=()=>v;f.set=n=>v=n;f.update=g=>v=g(v);return f};export const input=Object.assign(v=>signal(v),{required:()=>signal(undefined)}),computed=f=>f,output=()=>({emit(){}});export const effect=f=>globalThis.effects.push(f);export const untracked=f=>f();export const afterNextRender=f=>globalThis.afterRender.push(f);export const viewChild={required:()=>()=>({nativeElement:globalThis.sheet})};`,
 content:'export const ContentService=Symbol("content");',sound:'export const GameSound=Symbol("sound");',narration:'export const NarrationService=Symbol("narration");',task:'export const TaskCard=Symbol("task");',run:'export const EpisodeRun=Symbol("run");',pause:'export const StagePause=Symbol("pause");',haptic:'export const pulseHaptic=()=>{};',question:'export const questionAudioUrlOf=()=>undefined;'
};
(async()=>{
const r=await esbuild.build({stdin:{contents:`export * from './features/events/trace-path/trace-story';export * from './features/events/trace-path/trace-story.rules';export {DestroyRef,signal} from '@angular/core';export {ContentService} from './services/content.service';export {GameSound} from './services/game-sound.service';export {NarrationService} from './services/narration.service';export {EpisodeRun} from './features/episode/episode-run';export {StagePause} from './features/episode/stage-pause';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'stubs',setup(b){b.onResolve({filter:/^@angular\/core$/},()=>({path:'core',namespace:'mock'}));for(const [file,key] of Object.entries({'content.service':'content','game-sound.service':'sound','narration.service':'narration','task-card':'task','episode-run':'run','stage-pause':'pause','haptics':'haptic','question-audio':'question'}))b.onResolve({filter:new RegExp('(^|/)'+file.replace('.','\\.')+'$')},()=>({path:key,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:modules[a.path],loader:'js'}));}}]});
const exp={exports:{}};new Function('module','exports',r.outputFiles[0].text)(exp,exp.exports);const m=exp.exports;
const cfg=JSON.parse(fs.readFileSync(path.join(__dirname,'released-pilot.json'),'utf8')).config;
const log=[],cleanup=[];globalThis.effects=[];globalThis.afterRender=[];
globalThis.document=Object.assign(new EventTarget(),{hidden:false});
globalThis.sheet={clientWidth:320,clientHeight:660};
globalThis.getComputedStyle=()=>({paddingLeft:'10',paddingRight:'10',paddingTop:'12',paddingBottom:'12'});
let resize;globalThis.ResizeObserver=class{constructor(f){resize=f;}observe(){}disconnect(){}};
globalThis.DOMPoint=class{constructor(x,y){this.x=x;this.y=y;}matrixTransform(matrix){return {x:(this.x-matrix.x)/matrix.s,y:(this.y-matrix.y)/matrix.s};}};
const pause=m.signal(false);
globalThis.qstInject=new Map([[m.DestroyRef,{onDestroy:f=>cleanup.push(f),destroyed:false}],[m.ContentService,{assetUrl:(_c,id)=>id}],[m.NarrationService,{textFor:t=>t,soundOn:()=>true,spokenLine:()=>null,setPaused(){},stop(){}}],[m.GameSound,{play:id=>log.push(id)}],[m.StagePause,{isOpen:pause,ways:m.signal([])}],[m.EpisodeRun,{trackInteraction(){}}]]);
const game=new m.TraceStory();game.config.set(cfg);game.context.set({});for(const f of globalThis.afterRender)f();
assert.equal(game.shownRows().length,3);assert(game.rowHeight()>=70);
let captured=null,scale=.75,origin={x:22,y:130};
const svg={getScreenCTM:()=>({inverse:()=>({...origin,s:scale})}),setPointerCapture:id=>{captured=id;},hasPointerCapture:id=>captured===id,releasePointerCapture:()=>{captured=null;}};
const row=()=>game.shownRows().find(r=>r.first<=game.activeIndex()&&r.end>game.activeIndex());
const event=(p,id=1)=>({pointerId:id,button:0,isPrimary:id===1,pointerType:'touch',currentTarget:svg,clientX:origin.x+p[0]*100*scale,clientY:origin.y+p[1]*100*scale,cancelable:true,preventDefault(){},getCoalescedEvents(){return[];}});
const pts=game.plan().strokes[0].points;
const a=row();
game.begin(event(pts[0]),a);assert.equal(captured,1);assert.equal(game.trail().length,1);
// A delayed observer and focus change must not consume the first gesture.
resize([{contentRect:{width:298,height:620}}]);game.blurDrawing();assert.equal(captured,1);assert.equal(game.trail().length,1);
game.move(event(pts[1]),a);game.end(event(pts[1]),a);
assert.equal(captured,null);assert(game.state().partial?.length===1);assert(game.percent()>0);assert.equal(game.shownRows().length,3);
const saved=game.raw();assert(m.validateStorySave(m.readTraceStorySave(saved),cfg,game.plan()));
// A second finger and random off-guide gesture cannot reset accepted ink.
game.begin(event([.12,.96]),row());game.begin(event([.8,.4],2),row());assert.equal(captured,1);
game.move(event([.96,.96]),row());game.end(event([.96,.96]),row());
assert.deepEqual(game.state().partial,m.readTraceStorySave(saved).partial);
for(let i=1;i<4;i++){const r=row(),p=pts[i+1],q=pts[i];game.begin(event(p),r);game.move(event(q),r);game.end(event(q),r);}
assert.equal(game.activeIndex(),1);assert.equal(game.state().pieces['0'].length,4);assert(game.celebration());
assert(m.validateStorySave(game.state(),cfg,game.plan()));
assert.equal(game.pending(),null);
// Paused/hidden transient input cannot remove accepted completed letter.
pause.set(true);game.cancelDrawing();pause.set(false);assert.equal(game.activeIndex(),1);
game.undo();assert.equal(game.activeIndex(),0);assert(!game.state().pieces['0']);
const stylesheet=fs.readFileSync(path.join(root,'features/events/trace-path/trace-story.scss'),'utf8'),template=fs.readFileSync(path.join(root,'features/events/trace-path/trace-story.html'),'utf8');
assert(stylesheet.includes('pointer-events:all')&&stylesheet.includes('prefers-reduced-motion')&&template.includes('writing-hit-plane'));
console.log('PASS actual TraceStory component first primary touch, delayed resize/blur, real split pen strokes, partial coverage/retained ink, wrong/second finger, positive letter animation marker and undo.');
})().catch(err=>{console.error(err);process.exitCode=1;});
