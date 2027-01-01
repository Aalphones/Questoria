import assert from 'node:assert/strict';
import { readFileSync,writeFileSync } from 'node:fs';
import { isTraceConfig,findTraceStroke,type TraceConfig } from '../../frontend/src/app/features/events/trace-path/trace-path.rules';
import { compileStory,drawRows,storyMatch,addStoryPiece,storySheetLayout,compactStoryInk,validateStorySave,readTraceStorySave,nextStoryAudio,acknowledgeStoryAudio,undoStoryInk,localStoryPoint,type TraceStorySave } from '../../frontend/src/app/features/events/trace-path/trace-story.rules';
import type { GesturePoint } from '../../frontend/src/app/models/gesture.types';
import { PointerInput } from '../../frontend/src/app/features/events/assembly/pointer-input';

const cfg=JSON.parse(readFileSync(new URL('./pilot.json',import.meta.url),'utf8')) as TraceConfig;
assert(isTraceConfig(cfg));
const plan=compileStory(cfg.story!);
assert.equal(plan.pages[0].lines.length,3);
assert.deepEqual(plan.audio.map(a=>a.text),['Mama','malt','Oma','Mama malt Oma.']);
const desktop=drawRows(plan.pages[0],false),mobile=drawRows(plan.pages[0],true);
assert.equal(desktop.length,3);assert.equal(mobile.length,3);
assert.equal(desktop[0].glyphs.length,4);
const multiLine={...plan.pages[0],lines:[{words:[plan.pages[0].lines[0].words[0],plan.pages[0].lines[1].words[0]]}]};
const wide=drawRows(multiLine,false),narrow=drawRows(multiLine,true);
assert.equal(wide.length,1);assert.equal(narrow.length,2);
assert.equal(wide[0].glyphs[4].x,4.34);
assert.deepEqual(localStoryPoint(4.34*100+16,79,wide[0].glyphs[4].x),[.16,.79]);
assert.deepEqual(localStoryPoint(16,79,narrow[1].glyphs[0].x),[.16,.79]);
assert.equal(localStoryPoint(300,79,0),null);
let state:TraceStorySave={version:1,id:cfg.id,page:0,ink:[],spoken:0,retries:0};
const invalid=structuredClone(cfg);(invalid.story!.pages[0].rows[0].words[0].letters[0] as {char:string}).char='B';
assert(!isTraceConfig(invalid));
assert(!isTraceConfig({...cfg,mode:'free'}));assert(!isTraceConfig({...cfg,time_limit_ms:8000}));
assert(!isTraceConfig({...cfg,strokes:[[[.1,.1],[.9,.9]]]}));
let first=true;
for(const stroke of plan.strokes){
  const dense:GesturePoint[]=stroke.points.flatMap((p,i)=>{
    const b=stroke.points[i+1];if(!b)return [p];
    return Array.from({length:15},(_,j):GesturePoint=>[p[0]+(b[0]-p[0])*j/15,p[1]+(b[1]-p[1])*j/15]);
  });
  const ink=compactStoryInk(dense);assert(ink.length<=40);
  assert(storyMatch(cfg,stroke,ink));
  assert(!storyMatch(cfg,stroke,[[.02,.04],[.06,.06]]));
  assert(!storyMatch(cfg,stroke,ink.map(([x,y])=>[x,y<.5?y+.35:y-.35])));
  state={...state,ink:[...state.ink,ink]};
  assert(validateStorySave(state,cfg,plan));
  if(first){first=false;assert.equal(undoStoryInk(plan,state).ink.length,0);}
}
// All words might have been written faster than recordings: only natural completion acknowledges.
for(const word of ['Mama','malt','Oma','Mama malt Oma.']){
  const next=nextStoryAudio(plan,state)!;assert.equal(next.text,word);
  const resumed=readTraceStorySave(JSON.stringify(state));assert.deepEqual(resumed,state);
  assert.equal(nextStoryAudio(plan,resumed)?.text,word); // interrupted / paused audio never advances
  assert.equal(acknowledgeStoryAudio(plan,state,state.spoken+1),state);
  const index=state.spoken;state=acknowledgeStoryAudio(plan,state,index);
  assert.equal(acknowledgeStoryAudio(plan,state,index),state); // duplicate callback ignored
}
assert.equal(nextStoryAudio(plan,state),null);
assert.equal(undoStoryInk(plan,state),state); // completed spoken word cannot be undone and re-counted
const pageTwoCfg:TraceConfig={...cfg,story:{...cfg.story!,pages:[...cfg.story!.pages,...cfg.story!.pages]}};
assert(isTraceConfig(pageTwoCfg));
const two=compileStory(pageTwoCfg.story!);
assert(validateStorySave(state,pageTwoCfg,two)); // first page complete
const nextPage={...state,page:1};
assert(validateStorySave(nextPage,pageTwoCfg,two)); // switch only after speech
assert(!validateStorySave({...state,page:1,spoken:0},pageTwoCfg,two)); // cannot skip speech
assert(!validateStorySave({...state,ink:[[[.01,.01],[.1,.1]]]},cfg,plan));
assert.throws(()=>readTraceStorySave(JSON.stringify({...state,extra:'bad'})));
assert.throws(()=>readTraceStorySave(JSON.stringify({...state,spoken:100})));
assert.throws(()=>readTraceStorySave(JSON.stringify({...state,ink:[[[0,0],[1.1,1]]]})));
const legacy:TraceConfig={id:'legacy',mode:'trace',question:'Spur',strokes:[[[.2,.2],[.8,.8]]]};
assert(isTraceConfig(legacy));assert.equal(findTraceStroke(legacy,legacy.strokes[0],[]),0);
assert(!isTraceConfig({...legacy,strokes:[]}));
let capture:number|null=null;
const element={setPointerCapture:(id:number)=>{capture=id;},hasPointerCapture:(id:number)=>capture===id,releasePointerCapture:()=>{capture=null;}} as unknown as Element;
const pointer=new PointerInput();
const event=(id:number,primary:boolean,button=0)=>({pointerId:id,isPrimary:primary,button,currentTarget:element,pointerType:'pen'}) as unknown as PointerEvent;
assert(pointer.start(event(1,true)));assert(pointer.owns(event(1,true)));assert(!pointer.start(event(2,false)));assert(!pointer.owns(event(2,false)));pointer.release();assert.equal(capture,null);
if(process.env['RECORD_TRACE_PILOT']==='1')writeFileSync(new URL('./pilot-replay.json',import.meta.url),JSON.stringify(state)+'\n');
console.log('PASS actual gesture recognizer and real pilot: '+plan.strokes.length+' accepted strokes; mobile/desktop local coordinates, wrong paths, primary pen, ink save, undo, queue order and duplicate ack, two-page resume, legacy path.');
const released=JSON.parse(readFileSync(new URL('./released-pilot.json',import.meta.url),'utf8')).config as TraceConfig;
const real=compileStory(released.story!);
const initial:TraceStorySave={version:1,id:released.id,page:0,ink:[],spoken:0,retries:0};
const m=real.strokes[0];
assert(storyMatch(released,m,[...m.points].reverse()));
const natural=([x,y]:GesturePoint):GesturePoint=>[x+.035,y+.025];
assert(storyMatch(released,m,[...m.points].reverse().map(natural)));
let partial=addStoryPiece(released,real,initial,[natural(m.points[0]),natural(m.points[1])]);
assert(partial.partial?.length===1 && partial.ink.length===0);assert(validateStorySave(partial,released,real));
assert.deepEqual(readTraceStorySave(JSON.stringify(partial)),partial);
const wrong:GesturePoint[]=[[.03,.96],[.95,.96],[.95,.04],[.03,.04],[.03,.96]];
assert.equal(addStoryPiece(released,real,partial,wrong),partial);
for(let i=1;i<4;i++){partial=addStoryPiece(released,real,partial,[natural(m.points[i+1]),natural(m.points[i])]);assert(validateStorySave(partial,released,real));}
assert.equal(partial.ink.length,1);assert(!partial.partial);assert(partial.pieces?.['0'].length===4);
assert.deepEqual(readTraceStorySave(JSON.stringify(partial)),partial);
assert.equal(undoStoryInk(real,partial).ink.length,0);
for(const [width,height] of [[298,590],[330,690],[688,248],[800,900],[1200,680]]){
 const layout=storySheetLayout(drawRows(real.pages[0],false),width,height);
 assert.equal(layout.perSheet,3);assert(layout.glyphSize>=44);
 assert(layout.glyphSize*3+layout.gap*2<=height+.01);assert(layout.glyphSize*4<=width+.01);
}
assert(storySheetLayout(drawRows(real.pages[0],false),298,100).perSheet<3);
let full=initial;
for(const stroke of real.strokes){
 const points=[...stroke.points].reverse().map(([x,y]):GesturePoint=>[x+.015,y+.015]);
 full=addStoryPiece(released,real,full,points);assert(validateStorySave(full,released,real));
}
assert.equal(full.ink.length,16);
for(const word of ['Mama','malt','Oma']){assert.equal(nextStoryAudio(real,full)?.text,word);full=acknowledgeStoryAudio(real,full,full.spoken);}
assert.equal(nextStoryAudio(real,full),null);
console.log('PASS actual released handwritten M natural reverse/split, tolerant offset, partial save and no wrong scribble erasure, all 3 compact lines, genuine words.');
