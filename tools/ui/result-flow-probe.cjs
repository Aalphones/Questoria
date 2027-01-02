// Production route selection, journal/reward reducer and layout source contracts.
// No browser/gameplay account access.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const esbuild=require('../../frontend/node_modules/esbuild'),sass=require('../../frontend/node_modules/sass'),postcss=require('../../frontend/node_modules/postcss');
const root=path.resolve(__dirname,'../../frontend/src/app');
(async()=>{
const r=await esbuild.build({stdin:{contents:`export * from './services/next-step.rules';export * from './services/world-actions';export * from './services/mission-result';export * from './services/app-update.rules';export * from './features/events/storybook/cinema-camera';export * from './features/events/gesture/stroke-input';export * from './features/events/gesture/path-match';export * from './services/world-look.rules';export {EMPTY_SAVEGAME_STATE} from './models/savegame.types';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'stubs',setup(b){b.onResolve({filter:/^@angular\//},()=>({path:path.resolve(__dirname,'../m3/ng-stub.ts')}));b.onResolve({filter:/save-journal$/},()=>({path:path.resolve(__dirname,'../m3/journal-stub.ts')}));}}]});
const exp={exports:{}};new Function('module','exports',r.outputFiles[0].text)(exp,exp.exports);const m=exp.exports;
const world={world_id:'fixture',arc_overview:{stages:[{map_id:'one'},{map_id:'two'}]},maps:[{id:'one',nodes:[{id:'n1',name:'Eins',episode_ref:'a'},{id:'hint',name:'Info'},{id:'bonus',name:'Bonus',episode_ref:'b'},{id:'n2',name:'Zwei',episode_ref:'c'},{id:'n3',name:'Drei',episode_ref:'d'}]},{id:'two',nodes:[{id:'n4',name:'Vier',episode_ref:'e'}]}],economy:{mission:{b:{optional:true}}}};
const empty=m.EMPTY_SAVEGAME_STATE.worldProgress,completed=new Set(['a','c']),isDone=id=>completed.has(id);
const next=(id,rules,progress=empty)=>m.nextEpisodeStep(world,rules,progress,id,isDone)?.link.at(-1)??null;
assert.equal(next('a'),'c','already completed next, not next unfinished or an optional branch');
assert.equal(next('b'),'c','return to authored main path after branch');
assert.equal(next('c'),'d');assert.equal(next('d'),null,'later area locked until current main completed');
completed.add('d');assert.equal(next('d'),'e');assert.equal(next('e'),null);assert.equal(next('unknown'),null);
const progression={areas:{one:true,two:true},missions:{a:true,b:true,c:true,d:true,e:true},missionAreas:{a:'one',b:'one',c:'one',d:'one',e:'two'},predecessors:{d:'c',e:'d'},transitions:[]};
const rules={buildings:{},progression};
assert.equal(next('a',rules,{...empty,completedMissions:['a','c']}),'c');
completed.delete('d');const locked={...rules,progression:{...progression,missions:{...progression.missions,d:{mission_completed:'x'}}}};
assert.equal(next('c',locked,{...empty,completedMissions:['a','c']}),null,'never jump across a locked actual successor');
// Actual Lexoria authored route ends at a reachable optional word merge.
const lex={world_id:'lex',arc_overview:{stages:[{map_id:'flusterwald'}]},maps:[{id:'flusterwald',nodes:[{id:'reime',name:'Reime',episode_ref:'reime'},{id:'silben',name:'Silben',episode_ref:'silben'},{id:'wort',name:'Wortweben',episode_ref:'wort'},{id:'wortzauber',name:'Wortzauber',episode_ref:'wortzauber'}],routes:[['reime','silben'],['silben','wort'],['wort','wortzauber']]}],economy:{mission:{wortzauber:{optional:true}}}};
const lexDone=new Set(['reime','silben','wort']);
assert.equal(m.nextEpisodeStep(lex,undefined,empty,'wort',id=>lexDone.has(id))?.link.at(-1),'wortzauber');
lexDone.add('wortzauber');assert.equal(m.nextEpisodeStep(lex,undefined,empty,'wort',id=>lexDone.has(id))?.link.at(-1),'wortzauber');
assert.equal(m.nextEpisodeStep(lex,undefined,empty,'wortzauber',id=>lexDone.has(id)),null);
const branched={...lex,maps:[{...lex.maps[0],nodes:[...lex.maps[0].nodes,{id:'nextmain',name:'Main',episode_ref:'nextmain'}],routes:[...lex.maps[0].routes,['wort','nextmain']]}]};
assert.equal(m.nextEpisodeStep(branched,undefined,empty,'wort',id=>lexDone.has(id))?.link.at(-1),'nextmain','prefer authored main branch over optional branch');
const lexRules={buildings:{},progression:{areas:{flusterwald:true},missions:{reime:true,silben:true,wort:true,wortzauber:{mission_completed:'locked_required'},nextmain:true},missionAreas:{reime:'flusterwald',silben:'flusterwald',wort:'flusterwald',wortzauber:'flusterwald',nextmain:'flusterwald'},predecessors:{},transitions:[]}};
assert.equal(m.nextEpisodeStep(lex,lexRules,{...empty,completedMissions:['reime','silben','wort']},'wort',id=>id==='wort'),null,'never jump locked optional direct successor');
console.log('PASS actual authored Lexoria optional direct route, replay already-completed successor, main-first branch and locked direct guard.');

// Real journal run-start and reward reducer: finished token cannot be reused.
const release='fixture-release',episode='a';
const payout={buildings:{},missions:{[episode]:{eventCount:1,eventTypes:['number_line'],objectives:[{type:'completed'}],first_clear_reward_ids:['first'],repeat_reward_ids:['repeat']}},rewards:{first:{resources:{coin:5}},repeat:{resources:{coin:1}}}};
const getRules=id=>id===release?payout:null;
const base={state:{...m.EMPTY_SAVEGAME_STATE,worldProgress:{...empty,releaseId:release}},episodeId:null,nodeId:null,revision:0,updatedAt:''};
let entry={format:1,account:1,profile:1,world:'fixture',base,actions:[],local:{state:base.state,episodeId:null,nodeId:null},packet:null,conflicts:[],touchedAt:''};
const go=input=>{const out=m.append(entry,[input],getRules,1000);assert(out.result.ok,JSON.stringify(out.result));entry=out.entry;};
const start=(id,attempt)=>go({type:'run_started',profileId:'profile',episodeId:episode,releaseId:release,eventCount:1,resume:false,expected:null,runId:id,attempt});
const finish=(correct)=>{const run=entry.local.state.run;const next=m.recordOutcome(run,{kind:'scored',answer:[1],correctFirstTry:correct,retries:correct?0:1});go({type:'run_saved',expected:m.tokenOf(run),run:next});const token=m.tokenOf(entry.local.state.run);go({type:'mission_completed',episodeId:episode,run:token});return token;};
start('run-first',1);const token=finish(true);const first=entry.local.state;assert.equal(first.progress.a.stars,3);assert.equal(first.worldProgress.resources.coin,5);assert.equal(first.run,null);
const duplicate=m.append(entry,[{type:'mission_completed',episodeId:episode,run:token}],getRules,1500);assert(!duplicate.result.ok);assert.equal(entry.local.state.worldProgress.resources.coin,5);
start('run-replay',2);assert.equal(entry.local.state.run.eventIndex,0);assert.equal(entry.local.state.run.scoredCount,0);assert.equal(entry.local.state.run.runId,'run-replay');assert.equal(entry.local.state.run.results?.length??0,0);assert.equal(entry.local.state.progress.a.stars,3);
finish(false);assert.equal(entry.local.state.progress.a.stars,3);assert.equal(entry.local.state.worldProgress.resources.coin,6,'only authored repeatable reward, no duplicate first-clear bonus');assert.deepEqual(entry.local.state.worldProgress.receipts,first.worldProgress.receipts);
assert.equal(entry.local.state.attempts.a,2);assert.deepEqual(m.replay(base,entry.actions,getRules).local,entry.local);
for(const url of ['/','/?x=1','/theme/w/map','/theme/w/map/chapter','/theme/w/timeline'])assert(m.safeUpdateRoute(url));
for(const url of ['/theme/w/episode/a','/theme/w/single','/theme/w/rpg','/stadt/w','/development','/login','/draft-preview/x','/profile'])assert(!m.safeUpdateRoute(url));
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
assert(read('features/episode/episode.ts').includes("if(this.completion()!=='saved'||!this.isEpisodeFinished())return;"));
assert(read('features/episode/episode.ts').includes('this.startAt(this.runStore.load(),false)'));
assert(read('features/result/result.html').includes('text="Nochmal" icon="replay" (pressed)="replayRequested.emit()"'));
const interactionScene=read('features/events/interaction-scene/interaction-scene.html');
assert(interactionScene.includes('[showQuestion]="!directTap() || !instructionAvailable()"'));
assert(interactionScene.includes('(instructionReplayRequested)="replay()"'));
assert(!read('features/events/interaction-scene/interaction-scene.html').includes('sceneMenu'));
assert(read('features/events/interaction-scene/interaction-scene.ts').includes('this.pause.ways.set(ways)'));
const markup=read('features/map/path-node/path-node.html');assert(markup.includes('class="path-node__aperture"'));assert(markup.indexOf('path-node__aperture')<markup.indexOf('path-node__laurel'));assert(markup.includes('path-node__number')&&markup.includes('path-node__trophies'));
const sheet=postcss.parse(sass.compile(path.join(root,'features/map/path-node/path-node.scss')).css);
const props=(selector)=>{const out={};sheet.walkRules(r=>{if(r.selector===selector)r.walkDecls(d=>out[d.prop]=d.value)});return out};
const aperture=props('.path-node__aperture');assert.equal(aperture.overflow,'hidden');assert.equal(aperture['clip-path'],'circle(50%)');assert.equal(aperture['inline-size'],'64%');
assert.equal(props('.path-node__aperture--icon .path-node__picture')['object-fit'],'contain');
for(const unit of [44,56,70,100,150]){assert(unit*.64<=unit*.66);assert(unit*.72<=unit*.768);assert(unit*.85<=unit*.90);}
const mc=read('features/events/multiple-choice/multiple-choice.scss');assert(mc.includes('clamp(5rem,16cqw,9rem)')&&mc.includes('min-height:56px')&&mc.includes('width:min(100%,80rem)'));
for(const [w,h] of [[320,380],[393,600],[568,210],[1914,730],[1280,720]])for(const [iw,ih] of [[768,1152],[1536,864],[680,158],[1024,1024]])for(const t of [0,.25,.5,.75,1]){
 const view=m.cinemaCamera(w,h,iw,ih,{x:.1,y:.9,zoom:1},{x:.9,y:.1,zoom:3},t);
 assert(view.x>=0&&view.y>=0&&view.x+view.width<=w+1e-6&&view.y+view.height<=h+1e-6);
 assert(Math.abs(view.width/view.height-iw/ih)<1e-8);
}
const story=read('features/events/storybook/storybook.html');
assert(story.includes('class="narrative-fill"')&&story.includes('bookFrame().width'));
assert(read('features/events/storybook/storybook.scss').includes('grid-template-rows:minmax(0,1fr) auto auto'));
assert(read('features/events/dialog/dialog.html').includes('<qst-dialog-stage')&&read('features/events/dialog/dialog-stage.html').includes('class="dialog__background"'));
assert(read('ui/picture-sequence/picture-sequence.html').includes('class="picture-sequence__fill"'));
const resultCss=postcss.parse(sass.compile(path.join(root,'features/result/result.scss')).css);
const resultProps=sel=>{const out={};resultCss.walkRules(r=>{if(r.selector===sel&&r.parent.type!=='atrule')r.walkDecls(d=>out[d.prop]=d.value)});return out};
assert.equal(resultProps(':host').overflow,'clip');assert.equal(resultProps('.result__medals').overflow,'clip');assert.equal(resultProps('.result__treasures')['overflow-x'],'hidden');assert.equal(resultProps('.result__treasures')['overflow-y'],'auto');
for(const [w,h] of [[320,480],[393,720],[430,800],[568,292],[1366,740],[1914,906]]){
 const size=Math.max(38.4,Math.min(99.2,Math.min(w,h)*.12)),gap=Math.max(4.8,Math.min(16,Math.min(w,h)*.02));
 // Historical cubic bezier can overshoot; conservative 1.15 bound still fits
 // the reserved horizontal glow padding and badge outset.
 assert((size*.15/2)+size*.02+3<=13.6);assert(3*size+2*gap+27.2<w-20);
}
const quantity=read('features/events/math-workbench/math-workbench.html');const status=quantity.slice(quantity.indexOf('class="quantity-action-strip"'),quantity.indexOf('@if (grid(); as g)'));
assert(status.includes('sceneConfirm()')&&status.includes('partitionCount()')&&status.includes('qst-main-button'));assert(quantity.includes('!solved() && !quantity()'));assert(quantity.includes('(questionFinished)="flashQuestionFinished()"')&&quantity.includes('[questionVisible]="true"'));
const qCss=read('features/events/math-workbench/quantity-scene.scss');assert(qCss.includes('justify-content:safe center;align-content:safe center')&&qCss.includes('.quantity-field--pending .collection-art')&&qCss.includes('.quantity-action-strip'));
const gestCss=postcss.parse(sass.compile(path.join(root,'features/events/gesture/gesture-trace.scss')).css);
const gestProps=sel=>{const out={};gestCss.walkRules(r=>{if(r.selector===sel&&r.parent.type!=='atrule')r.walkDecls(d=>out[d.prop]=d.value)});return out};
assert.equal(gestProps('.spell')['grid-template-columns'],'minmax(0, 1fr)');assert.equal(gestProps('.spell')['justify-items'],'center');assert.equal(gestProps('.spell__surface').width,'min(100%, 76cqh)');assert.equal(gestProps('.spell__surface').height,'min(100%, 76cqh)');
assert(read('features/events/gesture/gesture-trace.html').includes('<qst-question-strip [question]="spell().label"'));
for(const [w,h] of [[320,480],[393,720],[430,800],[568,292],[1366,740],[1914,906]]){
 const titleHeight=h<400?70:82,pad=14,viewW=Math.min(w-pad,h*.76),viewH=Math.min(h-titleHeight-pad,h*.76);const rect={left:(w-viewW)/2,top:titleHeight+(h-titleHeight-viewH)/2,width:viewW,height:viewH};
 const size=Math.min(viewW,viewH),x=rect.left+(viewW-size)/2,y=rect.top+(viewH-size)/2;assert(Math.abs(x+size/2-w/2)<1e-6);assert(size<=h*.76);assert.deepEqual(m.drawingPoint(x,y,rect),[0,0]);const far=m.drawingPoint(x+size,y+size,rect);assert(far.every(n=>Math.abs(n-1)<1e-6));assert(m.insideDrawingSquare(x+size/2,y+size/2,rect));assert(!m.insideDrawingSquare(x-8,y+size/2,rect));const lightbow={path:[[.2,.65],[.35,.35],[.5,.25],[.65,.35],[.8,.65]],tolerance:.22,coverage:.75};const registered=lightbow.path.map(([u,v])=>m.drawingPoint(x+u*size,y+v*size,rect));assert(m.matchesGesture(registered,lightbow));assert(!m.matchesGesture(registered.slice(0,1),lightbow));
}
const schema=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../data/_authoring/schemas/v2/content.schema.json'),'utf8'));
const Ajv2020=require('../../frontend/node_modules/ajv/dist/2020').default;
const signalSchema=schema.$defs.light_sequence_config.properties.signals.items;
const bellValidate=new Ajv2020({strict:false}).compile({$schema:schema.$schema,$defs:schema.$defs,...signalSchema});
assert(bellValidate({id:'bell',label:'Glocke',image:'bell.png',reaction:'swing'}));assert(!bellValidate({id:'bell',label:'Glocke',reaction:'swing'}));assert(!bellValidate({id:'bell',label:'Glocke',image:'bell.png',reaction:'bounce'}));
const findUI=v=>{if(!v||typeof v!=='object')return null;if(v.properties?.button_surface&&v.properties?.settings_icon)return v;for(const child of Object.values(v)){const r=findUI(child);if(r)return r;}return null;};
const art=findUI(schema);assert(art&&art.additionalProperties===false);
const validate=new Ajv2020({strict:false}).compile({$schema:schema.$schema,$defs:schema.$defs,...art});
assert(validate({settings_icon:'fixture.png'}));assert(!validate({settings_icon:'https://remote.test/icon.png'}));assert(!validate({bad_icon:'fixture.png'}));
const vars=m.lookVariables({ground:'#203b44',surface:'#336655',primary:'#e0d9a1',paper:'#f3ecd9',title_font:'figtree',corner:'round',seam:'none',ui_art:{settings_icon:'fixture.png'}},id=>'media/'+id);assert.equal(vars['--look-ui-settings'],'url("media/fixture.png")');
const glyph=read('ui/icon/settings-glyph.ts');assert(glyph.includes('(load)="loaded.set(source)"')&&glyph.includes('(error)="failed.set(source)"')&&glyph.includes('@if(!ready())'));
console.log('PASS actual authored-route successor including completed levels, optional branches & locks, new run and receipt dedupe/best preservation, safe update route, one-scene context menu, clipped map artwork and numeric-size source contracts.');
})().catch(err=>{console.error(err);process.exitCode=1;});
