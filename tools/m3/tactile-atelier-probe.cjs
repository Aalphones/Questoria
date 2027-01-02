const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const root=path.resolve(__dirname,'../../frontend/src');
const built=esbuild.buildSync({stdin:{contents:`import '@angular/compiler';export * from './app/features/events/creative/creative.rules';export * from './app/features/events/interaction-scene/interaction-rules';export * from './app/features/events/interaction-scene/interaction-scene.types';export * from './app/features/events/interaction-scene/scene-layout';export {Creative} from './app/features/events/creative/creative';export {InteractionScene} from './app/features/events/interaction-scene/interaction-scene';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false}).outputFiles[0].text;
const mod={exports:{}};new Function('module','exports',built)(mod,mod.exports);const m=mod.exports;
const positions=[[.179,.301],[.701,.129],[.872,.352],[.483,.493],[.155,.575],[.835,.615],[.312,.808],[.653,.838]];
const art={palette:'0ea6348ab49d43e2ba28992e6dc31026.png',dab:'2fc24539fb0540b8bd4a7c49f2f47d0c.png',brush:'61d30d3c34474ef591a230a32be4b04e.png',erase:'7bb57bdaf26b420aa6d2be9a2c5bd4a8.png',undo:'3d9bd0da4dfa4ad7a81948d8c6b0f501.png',aspect:576/691,positions};
const colors=[['gold','#F4C04B'],['lila','#A779BD'],['rosa','#E9ABC9'],['blau','#527EB7'],['gruen','#78A56A'],['rot','#C65968'],['creme','#F5E7C8'],['braun','#8E624C']].map(([id,hex])=>({id,label:id,hex}));
const paint={id:'turm_malerin',mode:'free',question:'Male, was dir gefällt!',palette:colors,frames:1,layers:2,painting_art:art};
assert(m.isCreativeConfig(paint));assert(m.isCreativeConfig({...paint,painting_art:undefined}));
assert(!m.isCreativeConfig({...paint,painting_art:{...art,positions:[[.2,.2],[.21,.21]]}}));
assert.deepEqual(m.paintingPage(colors,positions,0).map(x=>x.entry),colors);
const twenty=Array.from({length:20},(_,i)=>({id:i}));
assert.deepEqual(m.paintingPage(twenty,positions,2).map(x=>x.entry.id),[16,17,18,19]);
assert.deepEqual(m.paintingPage(twenty,positions,99).map(x=>x.entry.id),[16,17,18,19]);
const signal=v=>Object.assign(()=>v,{set:x=>{v=x},update:f=>{v=f(v)}});
const drawing=Object.create(m.Creative.prototype),old={fills:{},strokes:[],stickers:[]},newer={...old,strokes:[{color:'gold',size:3,layer:0,points:[[.2,.3]]}]};
let saved=0;Object.assign(drawing,{pointer:{active:false},history:signal([old]),redoHistory:signal([]),readOnly:()=>false,art:signal(newer),setArt:x=>drawing.art.set(x),save:()=>saved++});drawing.undo();assert.deepEqual(drawing.art(),old);assert.equal(saved,1);drawing.redo();assert.deepEqual(drawing.art(),newer);assert.equal(saved,2);
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
for(const [w,h,coarse] of [[1914,906,false],[1024,768,true],[1280,800,true],[820,1180,true],[360,800,true],[390,700,true],[800,360,true]]){
 const portrait=h>w||w<=680,short=!portrait&&h<=540;
 let bodyW,bodyH;
 if(!portrait){bodyW=Math.min(short?256:384,w*(short?.36:.32),short?h*.52*art.aspect:Infinity);bodyH=bodyW/art.aspect;}
 else {bodyH=Math.min(280,w*.73);bodyW=bodyH*art.aspect;}
 const points=positions.map(([x,y])=>portrait?[(1-y)*bodyH,x*bodyW]:[x*bodyW,y*bodyH]);
 const separation=Math.min(...points.flatMap(([x,y],i)=>points.slice(i+1).map(([a,b])=>Math.hypot(x-a,y-b))));
 const target=clamp(bodyW*.21,44,portrait?62:90);
 // Short landscape may scroll the side dock, but no touch tablet is sent to portrait.
 if(!short){assert(separation>=44,`Hit separation ${separation}`);assert(target<=separation+1e-6);}
 assert(!coarse||portrait||w>680);
 console.log(`PASS calculated ${w}×${h} palette on ${portrait?'bottom':'right'}, centers ≥${separation.toFixed(1)}px / target ${target.toFixed(1)}px`);
}
// Actual illustrated tool strip: active selection changes art, not the hit slot.
const css=fs.readFileSync(path.join(root,'app/features/events/creative/creative-painting-art.scss'),'utf8');
const html=fs.readFileSync(path.join(root,'app/features/events/creative/creative.html'),'utf8');
assert(css.includes('width:76%;height:76%')&&css.includes('scale:1.24'));
assert(css.includes('width:clamp(62px,9vmin,96px)')&&css.includes('flex:0 0 clamp(56px,16vw,72px)'));
assert(css.includes('gap:clamp(.5rem,1.2vmin,.85rem)')&&css.includes('gap:.5rem'));
assert(css.includes('.painting-tools.toolbar button img {transition:none;}'));
for(const tool of ['brush','erase'])assert(html.includes(`[attr.aria-pressed]="tool() === '${tool}'"`));
assert(!html.match(/\(click\)="undo\(\)"[^>]*aria-pressed/));
const painter=Object.create(m.Creative.prototype);
let mixReset=0;Object.assign(painter,{pointer:{active:false},stirPointer:{active:false},tool:signal('brush'),brushPoint:signal([.2,.3]),resetMix:()=>mixReset++});
painter.setTool('erase');assert.equal(painter.tool(),'erase');assert.equal(painter.brushPoint(),null);
painter.pointer.active=true;painter.setTool('brush');assert.equal(painter.tool(),'erase');painter.pointer.active=false;
painter.setTool('brush');assert.equal(painter.tool(),'brush');assert.equal(mixReset,2);
for(const [w,h,coarse] of [[1914,906,false],[1024,768,true],[1280,800,true],[820,1180,true],[360,740,true],[390,700,true],[320,568,true],[800,360,true]]){
 const portrait=h>w||w<=680,short=!portrait&&h<=540;
 const vmin=Math.min(w,h),rail=portrait?clamp(w*.16,56,72):clamp(w*(short?.36:.32),short?144:208,short?256:384);
 const slotW=portrait?rail:short?clamp(w*.07,44,64):clamp(vmin*.09,62,96);
 const slotH=portrait?clamp(w*.16,54,68):short?clamp(vmin*.14,44,64):clamp(vmin*.11,64,104);
 const gap=portrait?8:short?4:clamp(vmin*.012,8,13.6);
 assert(slotW>=44&&slotH>=44);
 assert(.76*1.24<1);
 if(portrait)assert(Math.min(w*.73,280)+rail+8<=w);
 else assert(slotW*3+gap*2<=rail);
 console.log(`PASS calculated ${w}×${h} tool slot ${slotW.toFixed(1)}×${slotH.toFixed(1)} / gap ${gap.toFixed(1)}px / active ${(1.24*.76*100).toFixed(1)}% of slot`);
}
const zone={x:.39,y:.7,width:.57,height:.26},cells=[0,2,4,7,9,11,13,15,20,22,25,28,30,33,35];
const a={id:'boden',scene:'zimmer',label:'Boden',prompt:'Wisch den Boden sauber.',tool:'schwamm',zone,gesture:'stroke',effect:'clean',mask:{sprite:'1ec83d78e4ac4ad29fa21f0b5bade340.png',cells},goal:cells.length};
const c={mode:'process',scored:true,start_scene:'zimmer',scenes:[{id:'zimmer',label:'Turmzimmer',background:'9fae8d83ccce4f4d99bad76519ebdc68.webp',aspect:1.5,layers:[]}],tools:[{id:'schwamm',label:'Schwamm',sprite:'d04ee91267134f28ab2981de2dbd85b3.png',home:{scene:'zimmer',x:.25,y:.49,width:.12,height:.18}}],variables:[],actions:[a],allow_skip:false};
assert(m.isInteractionConfig(c));
for(const bad of [{...a,goal:2},{...a,gesture:'tap'},{...a,mask:{...a.mask,cells:[0,0]}},{...a,mask:{...a.mask,cells:[36]}}])assert(!m.isInteractionConfig({...c,actions:[bad]}));
assert(!m.isInteractionConfig({...c,tools:[{...c.tools[0],home:{...c.tools[0].home,x:.99}}]}));
const point=(x,y)=>({x:zone.x+x*zone.width,y:zone.y+y*zone.height});
let state=m.initialState(c);
assert.deepEqual(m.deliberateStroke(zone,point(.05,.05),point(.05,.05),.9),[]);
assert.equal(m.addProgress(c,state,a,[1,3,6]),state);
const first=m.deliberateStroke(zone,point(.02,.08),point(.2,.08),.9);
state=m.addProgress(c,state,a,first);assert(state.progress.boden.length>0&&state.progress.boden.length<cells.length);assert(!m.solved(c,state));
const savedState=JSON.parse(JSON.stringify(state));assert.deepEqual(m.restoreState(c,savedState),savedState);
for(let row=0;row<6;row++)state=m.addProgress(c,state,a,m.deliberateStroke(zone,point(.01,(row+.5)/6),point(.99,(row+.5)/6),.9));
assert(m.solved(c,state));assert.equal(m.percent(a,state),100);assert.deepEqual([...state.progress.boden].sort((a,b)=>a-b),cells);
const soap={...a,id:'soap',effect:'foam'},rinse={...a,id:'rinse',effect:'water',after:['soap'],mask_remove:['soap']};const wash={...c,actions:[soap,rinse]};
assert(m.isInteractionConfig(wash));let ws=m.initialState(wash);ws=m.addProgress(wash,ws,soap,cells);assert(ws.completed.includes('soap'));ws=m.addProgress(wash,ws,rinse,cells.slice(0,4));assert.equal(ws.progress.soap.length,cells.length-4);ws=m.restoreState(wash,JSON.parse(JSON.stringify(ws)));assert.equal(ws.progress.soap.length,cells.length-4);ws=m.addProgress(wash,ws,rinse,cells);assert(m.solved(wash,ws));assert.equal(ws.progress.soap.length,0);assert.equal(m.restoreState(wash,ws).progress.soap.length,0);
const home=Object.create(m.InteractionScene.prototype);let chosen=[];Object.assign(home,{pointer:{active:false},presentationPaused:()=>false,complete:()=>false,chooseTool:x=>chosen.push(x)});home.homeToolStart('schwamm');home.pointer.active=true;home.homeToolStart('other');assert.deepEqual(chosen,['schwamm']);
for(const [w,h] of [[1914,906],[360,800],[390,700],[800,360]]){const r=m.fitInteractionScene(w,h,undefined,1.5);assert.equal(r.width/r.height,1.5);assert(r.width<=w&&r.height<=h);assert(r.top>=0&&r.left>=0);}
console.log('PASS actual free paint legacy/page/undo/redo, sparse authored strokes, stationary tap/empty cells, real contact sweep, save/reload/rinse, hand-grab pointer lease and natural scene aspect; deterministic technical probe, no live game play.');

// Actual shared care fixture: Heimat unicorn, two sequential 36-unit strokes.
// The same visible torso band must finish; it never was a 36-cell dirt stencil.
const unicorn={"mode":"guided","start_scene":"pflege","scenes":[{"id":"pflege","label":"Einhornwiese","background":"777efa2ce03e44b4b614ee33c3453d41.webp","layers":[{"id":"einhorn","sprite":"555fa040282e4198b7cd9d6327a1374c.png","x":0.31,"y":0.015,"width":0.38,"height":0.94}]}],"tools":[{"id":"hand","label":"✋ Streicheln"},{"id":"brush","label":"Bürste","sprite":"e2494c4347bbe5d3fd7d0fb0bfcce121.webp"}],"variables":[],"actions":[{"id":"pet","scene":"pflege","label":"Streicheln","prompt":"Streichle das Einhorn mit langen sanften Bewegungen.","tool":"hand","zone":{"x":0.37,"y":0.25,"width":0.26,"height":0.56},"gesture":"stroke","effect":"sparkle","goal":36},{"id":"rinse","scene":"pflege","label":"Bürsten","prompt":"Bürste das Fell mit langen, sanften Bewegungen.","tool":"brush","zone":{"x":0.37,"y":0.25,"width":0.26,"height":0.56},"gesture":"stroke","effect":"sparkle","after":["pet"],"goal":36}],"help":"on_request"};
assert(m.isInteractionConfig(unicorn));
const [pet,brush]=unicorn.actions;
const cp=(x,y)=>({x:pet.zone.x+x*pet.zone.width,y:pet.zone.y+y*pet.zone.height});
assert(m.isCareStroke(pet)&&m.isCareStroke(brush)&&!m.isCareStroke(a)&&!m.isCareStroke({...pet,mask:{sprite:'real.png',cells:[1,2]}}));
let legacy=m.initialState(unicorn);
for(let i=0;i<12;i++)legacy=m.addProgress(unicorn,legacy,pet,m.deliberateStroke(pet.zone,cp(.22,.55),cp(.78,.55)));
assert(!legacy.completed.includes('pet')&&legacy.progress.pet.length<36);
let care=m.restoreState(unicorn,JSON.parse(JSON.stringify(legacy)));
const previous=care.progress.pet.length;
const same=m.careStrokeStep(pet.zone,cp(.5,.5),cp(.5,.5));assert.equal(same.units,0);
for(let i=0;i<100;i++)assert.equal(m.careStrokeStep(pet.zone,cp(.5,.5),cp(.5+(i%2?.001:-.001),.501)).units,0);
assert.equal(m.careStrokeStep(pet.zone,cp(-1,.5),cp(1,.5)).units,0);
assert.equal(m.careStrokeStep(pet.zone,cp(-.05,.2),cp(-.05,.21)).units,0);
const firstCare=m.careStrokeStep(pet.zone,cp(.22,.55),cp(.78,.55));
assert(firstCare.units>=5&&firstCare.units<36);
assert.equal(m.addProgress(unicorn,care,brush,m.careProgressCells(care,brush,firstCare.units)),care);
care=m.addProgress(unicorn,care,pet,m.careProgressCells(care,pet,firstCare.units));
assert(care.progress.pet.length>previous&&!m.solved(unicorn,care));
care=m.restoreState(unicorn,JSON.parse(JSON.stringify(care)));
for(let i=0;i<16&&!care.completed.includes('pet');i++) {
 const from=cp(i%2?.78:.22,.55),to=cp(i%2?.22:.78,.55);
 const step=m.careStrokeStep(pet.zone,from,to);
 care=m.addProgress(unicorn,care,pet,m.careProgressCells(care,pet,step.units));
}
assert.deepEqual(care.completed,['pet']);assert.equal(m.percent(pet,care),100);
assert.equal(m.addProgress(unicorn,care,pet,[0,1]),care);
for(let i=0;i<16&&!m.solved(unicorn,care);i++){
 const step=m.careStrokeStep(brush.zone,cp(.5,i%2?.8:.2),cp(.5,i%2?.2:.8));
 care=m.addProgress(unicorn,care,brush,m.careProgressCells(care,brush,step.units));
}
assert(m.solved(unicorn,care));assert.deepEqual(care.completed,['pet','rinse']);assert.deepEqual(m.restoreState(unicorn,care),care);
assert.equal(m.addProgress(unicorn,care,brush,[0,1]),care);
const amount=(points)=>{let accum=0,anchor=points[0];for(let i=1;i<points.length;i++){const step=m.careStrokeStep(pet.zone,anchor,points[i]);accum+=step.units;anchor=step.anchor;}return accum;};
const dense=Array.from({length:61},(_,i)=>cp(.2+.6*i/60,.55));
assert.equal(amount(dense),amount([dense[0],dense.at(-1)]));
assert.equal(amount(dense),6);
const renderer=Object.create(m.InteractionScene.prototype);assert.equal(renderer.showSurface(pet),false);
assert.equal(renderer.showSurface(brush),false);assert.equal(renderer.showSurface(a),true);
assert.equal(renderer.showSurface({...pet,mask:{sprite:'real.png',cells:[1,2]}}),true);
for(const [w,h] of [[320,568],[393,750],[768,1024],[820,1180],[844,390],[1280,720],[1906,901]]) {
 const scene=unicorn.scenes[0],focus=m.taskFocus(pet.zone,scene.layers),rect=m.fitInteractionScene(w,h,focus,16/9);
 for(const p of [cp(.22,.55),cp(.78,.55),cp(.5,.2),cp(.5,.8)]) {
   const x=rect.left+rect.width*p.x,y=rect.top+rect.height*p.y;
   assert(x>=0&&x<=w&&y>=0&&y<=h,JSON.stringify({w,h,x,y,rect}));
 }
}
console.log('PASS actual Heimat unicorn: old coverage stalls, deliberate repeated central care strokes complete both tools; stationary/jitter/outside input rejected, dense/coarse travel agrees, saved partial progress preserved, authored dirt mask remains visible, 7 responsive stage geometries.');
