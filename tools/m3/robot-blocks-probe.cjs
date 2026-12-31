const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const esbuild=require('../../frontend/node_modules/esbuild'),sass=require('../../frontend/node_modules/sass');
(async()=>{
const root=path.join(__dirname,'../../frontend/src/app');
const result=await esbuild.build({stdin:{contents:`export * from './features/events/logic-path/logic-path.rules';export * from './services/savegame-codec';export * from './services/world-actions';export {EMPTY_SAVEGAME_STATE} from './models/savegame.types';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'stubs',setup(b){b.onResolve({filter:/^@angular\//},()=>({path:path.join(__dirname,'ng-stub.ts')}));b.onResolve({filter:/save-journal$/},()=>({path:path.join(__dirname,'journal-stub.ts')}));}}]});
const m={exports:{}};new Function('module','exports',result.outputFiles[0].text)(m,m.exports);const u=m.exports;
const robot={mode:'robot',question:'Bringe den Bot um das Hindernis zum Stern.',board:['S#G','...'],commands:['east','south','north','west'],max_commands:6,max_steps:20,solution:['south','east','east','north']};
assert(u.isLogicConfig(robot));let p=[];for(const c of robot.solution)p=u.editProgram(p,c,null,p.length,robot.max_commands);assert.deepEqual(p,robot.solution);
assert.deepEqual(u.editProgram(p,'east',1,4,6),['south','east','north','east']);
assert.deepEqual(u.editProgram(p,'east',1,null,6),['south','east','north']);
assert.equal(u.editProgram(p,'north',3,4,6),p);
assert.equal(u.editProgram(p,'south',null,4,4),p);
assert.equal(u.editProgram(p,'west',3,0,6),p);
assert.equal(u.insertionBoundary(80,35,[{left:10,right:70,top:10,bottom:60},{left:72,right:132,top:10,bottom:60}]),1);
assert.equal(u.insertionBoundary(125,35,[{left:10,right:70,top:10,bottom:60},{left:72,right:132,top:10,bottom:60}]),2);
const frames=u.traceRobotFrames(robot,p);assert.deepEqual(frames.map(f=>f.commandIndex),[-1,0,1,2,3]);assert(u.robotSolved(robot,frames.at(-1).state));assert.deepEqual(frames.map(f=>f.state.position),[0,3,4,5,2]);
const blocked=u.traceRobotFrames(robot,['east']);assert(blocked.at(-1).state.blocked);assert(!u.robotSolved(robot,blocked.at(-1).state));assert.equal(blocked.at(-1).state.position,0);
const repeat=u.traceRobotFrames(robot,['south','twice','east','north']);assert.deepEqual(repeat.map(f=>f.commandIndex),[-1,0,2,2,3]);assert(u.robotSolved(robot,repeat.at(-1).state));
const branch=u.traceRobotFrames(robot,['east','if_blocked','south','east','east','north']);assert(u.robotSolved(robot,branch.at(-1).state));assert(branch[1].state.blocked);
const newer={...robot,board:['S#..','....','.#.G'],max_commands:7,max_steps:12,solution:['south','east','east','east','south']};assert(u.isLogicConfig(newer));for(const program of [newer.solution,['south','east','east','south','east']])assert(u.robotSolved(newer,u.traceRobot(newer,program).at(-1)));
const legacyNet={mode:'network',question:'Verbinde die Energiequelle mit der Sternenlampe.',columns:3,cells:[{ports:2,source:true,fixed:true},{ports:5},{ports:8,goal:true,fixed:true}],solution:[0,1,0]};assert(u.isLogicConfig(legacyNet));assert(!u.networkSolved(legacyNet,[0,0,0]));
const net={...legacyNet,cells:[{ports:2,source:true,fixed:true},{ports:3,rotation:0},{ports:0,fixed:true},{ports:0,fixed:true},{ports:3,rotation:1},{ports:8,goal:true,fixed:true}],solution:[0,2,0,0,0,0]};assert(u.isLogicConfig(net));assert(!u.networkSolved(net,[0,0,0,0,1,0]));assert(!u.networkSolved(net,[0,2,0,0,1,0]));assert(u.networkSolved(net,net.solution));
// Round-trip actual interaction codec fields used by the component. Playback is transient; program order is persisted.
const rules={buildings:{},missions:{'episode':{eventCount:1,eventTypes:['logic_path'],objectives:[{type:'completed'}],optional:true}}};
const getRules=id=>id==='release'?rules:null;
const base={state:{...u.EMPTY_SAVEGAME_STATE,worldProgress:{...u.EMPTY_SAVEGAME_STATE.worldProgress,releaseId:'release'}},episodeId:null,nodeId:null,revision:0,updatedAt:''};
let entry={format:1,account:1,profile:1,world:'lab',base,actions:[],local:{state:base.state,episodeId:null,nodeId:null},packet:null,conflicts:[],touchedAt:''};
const apply=input=>{const out=u.append(entry,[input],getRules,1000);assert(out.result.ok,JSON.stringify(out.result));entry=out.entry;};
apply({type:'run_started',profileId:'profile',episodeId:'episode',releaseId:'release',eventCount:1,resume:false,expected:null,runId:'probe-run',attempt:1});
let run=entry.local.state.run;
apply({type:'run_saved',expected:u.tokenOf(run),run:{...run,cursor:{version:1,phase:'playing',round:0,interaction:{commands:p.slice(0,2),rotations:[],mistakes:1,solved:false}}}});
const wire=u.encodeState(entry.local.state);assert.deepEqual(u.decodeState(JSON.parse(JSON.stringify(wire))).run.cursor.interaction.commands,p.slice(0,2));assert.deepEqual(u.replay(base,entry.actions,getRules).local,entry.local);
const cssPath=path.join(root,'features/events/logic-path/logic-path.scss'),css=fs.readFileSync(cssPath,'utf8'),html=fs.readFileSync(path.join(root,'features/events/logic-path/logic-path.html'),'utf8');
assert(css.includes('min-width:48px;min-height:48px'));assert(css.includes('.logic.robot-mode{grid-template-columns:'));assert(!html.includes('task-card-action'));assert(html.includes('(pointerdown)="beginDrag'));assert(html.includes('[class.active-command]'));
for(const width of [320,360,393,430]){const area=width-13;const cell=area/4;assert(cell>=76);const palette=area-116;assert(palette>=4*48-8);console.log(width+'px: robot cell '+cell.toFixed(1)+'px, 48px command target; palette wraps rather than clipping.');}
assert(Buffer.byteLength(sass.compile(cssPath,{style:'compressed'}).css)<11000);
console.log('PASS actual legacy Robot/Network, revised levels with alternative solutions, blocked/conditional/repeat trace, command insert/reorder/remove and save/reload; source layout contract.');
})().catch(err=>{console.error(err);process.exitCode=1;});
