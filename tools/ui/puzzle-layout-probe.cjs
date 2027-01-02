// Actual component methods + authored grid rules; deterministic source/layout
// proof only, no browser, profile, or live gameplay.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild'),sass=require('../../frontend/node_modules/sass');
const root=path.resolve(__dirname,'../../frontend/src'),dir='app/features/events/assembly';
const source=f=>fs.readFileSync(path.join(root,f),'utf8');
const built=esbuild.buildSync({stdin:{contents:`import '@angular/compiler';export {Assembly} from './${dir}/assembly';export * from './${dir}/assembly.rules';export {lookVariables} from './app/services/world-look.rules';export {photoTrayLayout} from './${dir}/photo-tray-layout';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false}).outputFiles[0].text;
const mod={exports:{}};new Function('module','exports',built)(mod,mod.exports);const {Assembly,partsFor,slotsFor,completedBoard,validGridPlacements,nearestSlot}=mod.exports;
const signal=v=>Object.assign(()=>v,{set:x=>{v=x},update:f=>{v=f(v)}});
// Exact live Rapunzel 4-piece Windherz/Wandbild layouts and 6-piece portrait variant.
const fixtures=[{mode:'grid',question:'Setze das Windherz zusammen.',illustration:'e440161603e9afefec44badd10e5b0bd.webp',grid:{rows:2,columns:2,shape:'rect'},assistance:'full',snap:.25,ratio:16/9,question_audio_path:'4ffd445f56b04ba7bdd89dd95697148b.mp3'},
{mode:'grid',question:'Setze das Wandbild zusammen.',illustration:'f32bb8993afb70d9b84bca43dca8cb1a.webp',grid:{rows:2,columns:2,shape:'rect'},assistance:'full',snap:.25,ratio:.75,question_audio_path:'7d77f1259b8b41998fd62acab92bfd24.mp3'},
{mode:'grid',question:'Setze das zweite Wandbild zusammen.',illustration:'27095c4076bacbd7148eb297797e3efc.webp',grid:{rows:2,columns:3,shape:'rect'},assistance:'full',snap:.25,ratio:.75,question_audio_path:'1e22852d79f940af86295c8e61adee03.mp3'}];
// Seed belongs to the event/run, not to the static question or piece ID.
for(const c of fixtures){const pieces=partsFor(c),answer=slotsFor(c).slice().sort((a,b)=>a.y-b.y||a.x-b.x).map(s=>s.accept[0]);const orders=new Set();for(let seed=0;seed<100;seed++){const order=mod.exports.pictureTrayOrder(c,pieces,seed);assert.deepEqual(order,mod.exports.pictureTrayOrder(c,pieces,seed));assert.notDeepEqual(order.map(p=>p.id),answer);assert.equal(new Set(order.map(p=>p.id)).size,pieces.length);orders.add(order.map(p=>p.id).join(','));assert.deepEqual(order.filter(p=>p.id!==pieces[0].id),mod.exports.pictureTrayOrder(c,pieces,seed).filter(p=>p.id!==pieces[0].id));}assert(orders.size>5);console.log('PASS seeded whole puzzle tray, 100 seeds, deterministic resume/filter and never solution order:',orders.size);}
function instance(config,previous=[],done=false){const q=Object.create(Assembly.prototype);let stops=0,spoken=[],sounds=[],outcomes=[];const parts=partsFor(config),slots=slotsFor(config);Object.assign(q,{config:()=>config,photoGrid:()=>true,labelledPieces:()=>config.labelled_pieces===true,sequenceArt:()=>config.sequence_art,placed:signal(previous),cuts:signal([]),done:signal(done),notice:signal(null),attempts:signal(0),assisted:signal(false),selected:signal(null),angle:signal(0),scale:signal(1),mirrored:signal(false),lastInserted:signal(''),cursor:signal([.5,.5]),snapped:signal(null),ghost:signal(null),ghostSize:signal({width:64,height:64}),returning:signal(false),partList:()=>parts,slotList:()=>slots,activeSlots:()=>slots,activePart:()=>parts.find(p=>p.id===q.selected()),free:()=>false,composition:()=>undefined,sequence:()=>false,segment:()=>false,mayStore:false,history:[],future:[],serial:previous.length,submitted:false,embedded:false,narration:{autoSpeaks:()=>true,speak(...args){spoken.push(args)},stop(){stops++}},sound:{play(x){sounds.push(x)}},finishStep:x=>outcomes.push(x),context:()=>({}),content:{assetUrl:(_,id)=>id},pause:{isOpen:()=>false},displayWidth:x=>x.w,displayHeight:x=>x.h});return {q,parts,slots,stops:()=>stops,spoken,sounds,outcomes};}
for(const config of fixtures){const {q,parts,slots,stops,spoken,sounds,outcomes}=instance(config);q.select(parts[0]);q.chooseSlot(slots[1]);assert.equal(q.placed().length,0);assert(!q.done());
// Actual rail drag and snap for first part, then actual keyboard/native button selection for remaining parts.
const rect={left:0,top:0,right:360,bottom:360/config.ratio,width:360,height:360/config.ratio};q.board=()=>({nativeElement:{getBoundingClientRect:()=>rect}});q.boardViewport=q.board;q.gesture={owns:e=>e.pointerId===1,release(){}};
q.drag={x:180,y:rect.bottom+70,offsetX:0,offsetY:-16,part:parts[0],touch:true,lifted:false,rail:{},horizontal:true,scrollStart:0};
const s=slots[0],evt={pointerId:1,clientX:s.x*rect.width,clientY:s.y*rect.height+16};q.dragMove(evt);assert.equal(q.snapped(),s.id);assert.equal(q.ghostSize().width,parts[0].w*rect.width);assert.equal(q.ghostSize().height,parts[0].h*rect.height);q.endDrag(evt);assert.equal(q.placed().length,1);
for(let i=1;i<parts.length;i++){q.select(parts[i]);q.chooseSlot(slots[i]);}
assert(completedBoard(config,q.placed(),[]));assert(validGridPlacements(config,q.placed()));assert.equal(q.placed().length,parts.length);q.check();assert(q.done());assert.equal(q.notice(),null);assert.equal(spoken.length,0);assert.equal(stops(),1);assert(sounds.includes('gate_right'));q.finish();q.finish();assert.equal(outcomes.length,1);assert.equal(outcomes[0].kind,'scored');assert.deepEqual(outcomes[0].answer,parts.map(p=>p.id));
// A real persisted 4/4 (or 6/6) solved state can complete once after the dwell;
// it does not depend on replaying a success voice or re-placing a piece.
const resumed=instance(config,JSON.parse(JSON.stringify(q.placed())),true);assert(completedBoard(config,resumed.q.placed(),[]));resumed.q.finish();resumed.q.finish();assert.equal(resumed.outcomes.length,1);assert.equal(resumed.spoken.length,0);
const corrupt=instance(config,[...q.placed(),q.placed()[0]],true);assert(!validGridPlacements(config,corrupt.q.placed()));assert(!completedBoard(config,corrupt.q.placed(),[]));corrupt.q.finish();assert.equal(corrupt.outcomes.length,0);assert(!validGridPlacements(config,[null]));
const withAudio=instance({...config,success:'Gut!',audio_path:'really-recorded.mp3'},q.placed());withAudio.q.check();assert.deepEqual(withAudio.spoken,[['Gut!','really-recorded.mp3']]);assert.equal(withAudio.stops(),0);assert(withAudio.q.done());
assert.equal(nearestSlot(s.x,s.y,parts[0],0,[],config)?.id,s.id);assert(!nearestSlot(slots[1].x,slots[1].y,parts[0],0,[],config));console.log(`PASS real ${parts.length}-piece ${config.ratio.toFixed(3)} snap, keyboard, exact completion/once, persisted solved and corrupt journal, real success recording vs no generic TTS`);}
const sums=[[2,3],[1,2],[4,4],[2,4],[5,5]],results=sums.map(([a,b])=>a+b);
const labelled={mode:'contour',labelled_pieces:true,question:'Rechne und finde die passende Zahl.',illustration:'fixture-full.webp',ratio:1,assistance:'outline',change_assistance:false,snap:.025,
 parts:results.map((n,i)=>({id:'piece_'+i,label:String(n),image:'fixture-strip-'+i+'.webp',w:1,h:.2})),
 slots:sums.map(([a,b],i)=>({id:'row_'+i,label:a+' + '+b,x:.5,y:(i+.5)/5,w:1,h:.2,accept:['piece_'+i],polygon:[[0,0],[1,0],[1,1],[0,1]]}))};
assert.equal(new Set(results).size,5);assert(mod.exports.validBoardConfig(labelled));
assert.notDeepEqual(mod.exports.mixedPictureOrder(labelled,labelled.parts),labelled.parts);assert.deepEqual(mod.exports.mixedPictureOrder(labelled,[...labelled.parts].reverse()),[...labelled.parts].reverse());
for(const invalid of [{...labelled,mode:'grid'},{...labelled,slots:labelled.slots.slice(0,4)},{...labelled,parts:labelled.parts.map((p,i)=>i===1?{...p,label:'5'}:p)},{...labelled,assistance:'full'},{...labelled,slots:labelled.slots.map((s,i)=>i===1?{...s,y:.5}:s)}])assert(!mod.exports.validBoardConfig(invalid));
const practice=instance(labelled),pq=practice.q;
pq.select(practice.parts[0]);pq.chooseSlot(practice.slots[1]);assert.equal(pq.placed().length,0);
for(let i=0;i<5;i++){
 const a=practice.parts[i],slot=practice.slots[i];
 assert.equal(nearestSlot(.1,slot.y,a,0,pq.placed(),labelled)?.id,slot.id);
 assert.equal(nearestSlot(.9,slot.y,a,0,pq.placed(),labelled)?.id,slot.id);
 pq.select(a);pq.chooseSlot(slot);
}
assert(completedBoard(labelled,pq.placed(),[]));pq.check();pq.finish();pq.finish();
assert.equal(practice.outcomes.length,1);assert.deepEqual(practice.outcomes[0].learningEvidence,[]);
const rect={left:0,top:0,right:360,bottom:270,width:360,height:270};
const tray={getBoundingClientRect:()=>({top:380,left:0,right:360,bottom:560}),scrollLeft:0,scrollTop:0};
const surface={closest:()=>tray};
for(const [startX,touchTarget,wrong,pointerType] of [[45,'picture',false,'touch'],[155,'right-label',false,'touch'],[155,'right-label',true,'touch'],[155,'right-label',false,'mouse']]){
 const dragPractice=instance(labelled),dq=dragPractice.q;
 dq.board=()=>({nativeElement:{getBoundingClientRect:()=>rect}});dq.boardViewport=dq.board;
 dq.gesture={start:()=>true,owns:e=>e.pointerId===1,release(){}};
 const pointer={pointerId:1,pointerType,clientX:startX,clientY:440,target:touchTarget,currentTarget:surface,cancelable:true,isPrimary:true,button:0,preventDefault(){}};
 dq.startDrag(pointer,dragPractice.parts[0]);assert.equal(dq.drag.rail,undefined);assert(dq.drag.horizontal);assert.equal(dq.drag.part.id,dragPractice.parts[0].id);
 const target=dragPractice.slots[wrong?1:0],release={...pointer,clientX:target.x*360,clientY:target.y*270-dq.drag.offsetY};
 dq.dragMove(release);assert.equal(dq.ghostSize().width,360);assert.equal(dq.ghostSize().height,54);
 if(wrong){assert(!dq.snapped());dq.endDrag(release);assert.equal(dq.placed().length,0);assert(dq.returning());assert.equal(dq.notice(),'Passt noch nicht.');dq.stopReturn();}
 else{assert.equal(dq.snapped(),target.id);dq.endDrag(release);assert.equal(dq.placed().length,1);}
}
const resumedLabelled=instance(labelled,JSON.parse(JSON.stringify(pq.placed())),true);resumedLabelled.q.finish();assert.deepEqual(resumedLabelled.outcomes[0].learningEvidence,[]);
assert(!completedBoard(labelled,pq.placed().map((p,i)=>i===1?{...p,x:.3}:p),[]));
for(const [w,h] of [[320,568],[360,740],[390,700],[800,360],[1914,906]]){
 const portrait=h>w;
 const trayH=portrait?Math.max(163.2,Math.min(192,h*.3)):h;
 const boardWidth=Math.min(portrait?w:(w-10.4)*.575,(portrait?h-trayH-7.2:h)*4/3);
 const board=boardWidth*3/4;assert(board/5>=44);assert(boardWidth/4>=44);
 const pieceW=portrait?(w-20)/2:Math.min((w-10.4)*.425-30,384)/(h<540?2:1);
 assert(pieceW>=44);assert(!portrait||3*44+2*4.8+20<=trayH);
 console.log(`PASS labelled strips ${w}×${h}: all five equations on board, strip height ${(board/5).toFixed(1)}px, tray width ${pieceW.toFixed(1)}px`);
}
console.log('PASS labelled picture practice: exact unique sums, full row hit polygon, wrong result rejected, complete once and restored with no inferred learning evidence.');
const template=source(dir+'/assembly.html'),ts=source(dir+'/assembly.ts'),styles=sass.compile(path.join(root,dir,'assembly-scene.scss')).css+sass.compile(path.join(root,dir,'assembly-labelled.scss')).css;
assert.equal((template.match(/class="labelled-strip"/g)||[]).length,3);assert(template.includes('class="slot-caption"'));assert(template.includes('!composition() && !photoGrid()'));assert(template.includes("photoGrid() ? 'Puzzle: ' + filledSlots()"));assert.equal((template.match(/!photoGrid\(\) && !labelledPieces\(\) && !sequenceArt\(\) && tray\(\).length>4/g)||[]).length,2);assert(template.includes('[attr.data-photo-fit]'));assert(ts.includes('this.resumedSolved.set(this.done())'));assert(ts.includes('this.photoGrid() && this.resumedSolved() ? undefined'));assert(styles.includes('grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr)')||styles.includes('grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr)'));assert(styles.includes('rotate(90deg)'));assert(styles.includes('grid-template-columns: minmax(0, 3fr) minmax(0, 1fr)'));assert(styles.includes('width: 75%'));assert(styles.includes('scroll-snap-type: x proximity'));assert(styles.includes('var(--look-ui-puzzle-tray, none)')||styles.includes('var(--look-ui-puzzle-tray,none)'));
// A fitted six-piece rail permits a direct drag from any part, including a
// diagonal/parallel gesture: no scroll-intent gate is needed when nothing scrolls.
for(const pointerType of ['touch','mouse']){
 const config=fixtures[2],f=instance(config),q=f.q,rect={left:0,top:0,right:240,bottom:320,width:240,height:320};
 q.board=()=>({nativeElement:{getBoundingClientRect:()=>rect}});q.boardViewport=q.board;
 q.gesture={start:()=>true,owns:e=>e.pointerId===1,release(){}};
 q.photoTray=()=>({fits:true,horizontal:true});
 const rail={getBoundingClientRect:()=>({top:340,left:0,right:320,bottom:500}),scrollLeft:0,scrollTop:0};
 const event={pointerId:1,pointerType,clientX:240,clientY:410,currentTarget:{closest:()=>rail},cancelable:true,isPrimary:true,button:0,preventDefault(){}};
 q.startDrag(event,f.parts[5]);assert.equal(q.drag.rail,undefined);assert(q.drag.horizontal);
 const slot=f.slots[5],move={...event,clientX:slot.x*rect.width,clientY:slot.y*rect.height-q.drag.offsetY};
 q.dragMove(move);assert.equal(q.snapped(),slot.id);q.endDrag(move);assert.equal(q.placed()[0].part,f.parts[5].id);
}
// The actual shared helper fits all authored four/six-piece pictures into the
// measured tabletop. The labelled variant and real placement/replay above remain independent.
for(const [width,height,portrait] of [[320,568,true],[393,780,true],[768,1024,true],[1280,720,false],[1920,1080,false],[844,390,false]])for(const config of fixtures){
 const trayHeight=portrait?Math.max(136,Math.min(192,height*.27)):height-84;
 const trayWidth=portrait?width-18:width*.425-30;
 const r=config.ratio*config.grid.rows/config.grid.columns,n=config.grid.rows*config.grid.columns;
 const l=mod.exports.photoTrayLayout(trayWidth,trayHeight-20,n,r,portrait);
 assert(l.fits,JSON.stringify({width,height,config,l}));assert(l.columns*l.rows>=n);
 const cellW=(trayWidth-(l.columns-1)*l.gap)/l.columns;assert(cellW>=44&&l.rowHeight>=44);
 console.log(`PASS calculated ${width}×${height} ${n} pieces ${l.columns}×${l.rows}; hit ${cellW.toFixed(1)}×${l.rowHeight.toFixed(1)}`);
}
for(const portrait of [true,false]){
 const l=mod.exports.photoTrayLayout(portrait?300:180,portrait?130:240,64,.75,portrait);
 assert(!l.fits);assert(l.horizontal===portrait);assert(l.rows*l.columns>=64);assert(l.rowHeight>=44);
}
const schema=JSON.parse(fs.readFileSync(path.join(root,'../../data/_authoring/schemas/v2/content.schema.json'),'utf8'));const walk=o=>o&&typeof o==='object'?(o.properties?.ui_art?.properties?.puzzle_tray??Object.values(o).map(walk).find(Boolean)):undefined;assert.deepEqual(walk(schema),{$ref:'#/$defs/learning_raster'});assert(source('app/services/world-look.rules.ts').includes("puzzle_tray: 'puzzle-tray'"));console.log('PASS protected themed art, rotated tabletop, actual CSS compiled, deterministic geometry (not a browser/device playtest).');

// Exercise the reusable registered-image-set contract in the existing CI suite.
require("../m3/strip-image-set-probe.cjs");
