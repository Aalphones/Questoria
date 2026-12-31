/** Exercise actual component actions with small DOM/signal doubles. No hardware/device claim. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:`import '@angular/compiler';export * from './features/events/lane-tower/lane-tower';export * from './features/events/lane-tower/lane-tower.rules';export * from './features/events/squad-battle/squad';export * from './features/events/squad-battle/squad.rules';export * from './features/events/pokemon-catch/pokemon-catch';export * from './features/hero-rpg/hero-rpg';export * from './features/events/mobile-board-drag';`,resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);
const {LaneTower,initialState,SquadBattle,HeroRpg,PokemonCatch,movement,isSquadConfig}=mod.exports;
const signal=state=>Object.assign(()=>state,{set:x=>{state=x;},update:f=>{state=f(state);}});
const mode={mode:()=> 'gamepad',gamepad:()=>null};
const noOp=()=>{};

// A tower palette scroll isn't a drop; vertical upward gesture remains a drag.
assert.equal(movement(32,2,'up'),'scroll');
assert.equal(movement(1,-32,'up'),'drag');
assert.equal(movement(3,-2,'up'),'wait');
const config={title:'Test',instruction:'Aufstellen',lanes:2,depth:3,initial_supply:10,supply_interval:10,supply_amount:2,resource_label:'Vorrat',lives:1,last_defense:true,collect_supply:true,defenders:[{id:'one',label:'Eine',role:'shooter',cost:2,health:10,cooldown:10,interval:10,power:2,range:3}],enemies:[],waves:[{at:0,groups:[]}]};
const tower=Object.create(LaneTower.prototype);const paused=signal(false);
Object.assign(tower,{config:()=>config,state:signal(initialState(config)),saved:signal(null),selected:signal(null),shovel:signal(false),paused,stage:{isOpen:paused},settingsOpen:signal(false),document:{hidden:false},canInteract:()=>!paused(),wave:()=>1,incomeFlights:signal([]),touchDrag:{cancel:noOp},notice:signal(''),sound:{play:noOp},inputMode:mode,supplyHud:()=>null,launchIncome:noOp});
tower.choose(0);assert.equal(tower.selected(),0);tower.tap(0,0);assert.equal(tower.state().placed.length,1);assert.equal(tower.state().supply,8);
tower.chooseShovel();assert(tower.shovel());tower.tap(0,0);assert.equal(tower.state().placed.length,0);assert(!tower.shovel());assert.equal(tower.selected(),null);
tower.state.update(s=>({...s,pending:3}));paused.set(true);tower.gather();assert.equal(tower.state().pending,3);tower.start();assert.equal(tower.state().phase,'planning');
paused.set(false);tower.gather();assert.equal(tower.state().pending,0);tower.start();assert.equal(tower.state().phase,'running');

// Tap-select and tap-place use the same validated compact formation as drag.
const basic={id:'basic',label:'Grund',effect:'damage',target:'enemy',power:100,cooldown:0};
const spell={id:'spell',label:'Heilen',effect:'heal',target:'ally',power:50,cooldown:2,sprite_asset_id:'heilen.webp'};
const heroes=['a','b','c'].map(id=>({id,name:id,role:'tank',hp:30,attack:10,speed:5,starter:true,abilities:[basic,spell]}));
const squadConfig={title:'Kampf',roster_id:'test',team_size:3,heroes,waves:[[heroes[0]]],control_art:{bezel:'rim.webp'}};
assert(isSquadConfig(squadConfig));
assert(!isSquadConfig({...squadConfig,heroes:[{...heroes[0],abilities:[basic,{...spell,sprite_asset_id:'../unsafe.webp'}]},heroes[1]]}));
const squad=Object.create(SquadBattle.prototype);
const session=signal({team:['a','b'],started:false,purchases:[],moves:[],queued:[],revision:0,auto:false});
Object.assign(squad,{session,save:session.set,config:()=>squadConfig,prep:()=>({roster:{team:session().team,levels:{a:1,b:1,c:1}}}),teamSlots:()=>Array.from({length:3},(_,i)=>heroes.find(h=>h.id===session().team[i])??null),pause:{isOpen:paused},preparing:()=>true,pickedHeroId:signal(null),selectedHeroId:signal(null),inputMode:mode,optionsOpen:signal(false),hidden:signal(false),specialReady:()=>true});
squad.selectHero('a');assert(squad.validSlot(1));squad.tapSlot(1);assert.deepEqual(session().team,['b','a']);assert.equal(squad.pickedHeroId(),null);
squad.selectHero('c');squad.tapSlot(0);assert.deepEqual(session().team,['c','a']);
squad.selectHero('b');squad.tapSlot(2);assert.deepEqual(session().team,['c','a','b']);
const unit={key:'special-c',side:'hero',hero:heroes[2]};
squad.special(unit);assert.deepEqual(session().queued,['special-c']);paused.set(true);squad.special(unit);assert.deepEqual(session().queued,['special-c']);paused.set(false);
squad.toggleAuto();assert(session().auto);assert.deepEqual(session().queued,[]);

// Hero campaign team uses the same tap swap/replace; native focus-click is the action.
const rpg=Object.create(HeroRpg.prototype);let team=['a','b'];
Object.assign(rpg,{owned:()=>({roster:{team,levels:{a:1,b:1,c:1}}}),config:()=>squadConfig,selected:()=> 'team',ready:()=>true,busy:()=>false,selectedReserve:signal(null),selectedMember:signal(null),teamSlots:()=>heroes.filter(h=>team.includes(h.id)).sort((a,b)=>team.indexOf(a.id)-team.indexOf(b.id)),inputMode:mode,change:(_p,next)=>{team=next;}});
rpg.tapSlot(0);assert.equal(rpg.selectedMember(),'a');rpg.tapSlot(1);assert.deepEqual(team,['b','a']);
rpg.selectReserve('c');rpg.tapSlot(0);assert.deepEqual(team,['c','a']);assert.equal(rpg.selectedReserve(),null);

// Keyboard/controller activation is a native ball action through actual throwBall.
const ball=Object.create(PokemonCatch.prototype),throwState=signal('bereit'),suspended=signal(false);
let feedback=0;
const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
Object.assign(ball,{throwState,suspended,throwCount:signal(0),reducedMotion:()=>true,targetSlot:()=> 'mitte',targetElement:()=>({nativeElement:{getBoundingClientRect:()=>rect(10,50,80,80),parentElement:{getBoundingClientRect:()=>rect(0,0,320,300)}}}),ballElement:()=>({nativeElement:{getBoundingClientRect:()=>rect(130,250,60,60)}}),hostElement:{nativeElement:{style:{setProperty:noOp}}},introVisible:signal(true),missed:signal(false),weakFlick:signal(false),quality:signal(null),narration:{stop:noOp},sound:{play:noOp},inputMode:mode,watchCatch:()=>feedback++,flightTimer:null,catchTimer:null,document:{defaultView:null},celebrated:signal(false),caught:()=>throwState()==='gefangen'});
suspended.set(true);ball.throwBall();assert.equal(throwState(),'bereit');suspended.set(false);ball.throwBall();assert.equal(throwState(),'gefangen');assert.equal(feedback,1);assert.equal(ball.quality(),'Gefangen');ball.throwBall();assert.equal(ball.throwCount(),1);
const target={};suspended.set(true);ball.onCatchEnd({target,currentTarget:target,animationName:'eqPokeballCatch'});assert(!ball.celebrated());suspended.set(false);ball.onCatchEnd({target,currentTarget:target,animationName:'eqPokeballCatch'});assert(ball.celebrated());

// The actual release method accepts a short touch flick, understands a
// deliberate mouse drag, and cannot launch a held gesture after pause.
const gesture=Object.create(PokemonCatch.prototype);let launches=[],returns=0;
Object.assign(gesture,{suspended,stageElement:()=>({nativeElement:{getBoundingClientRect:()=>rect(0,0,320,500)}}),flickSamples:[{x:60,y:300,time:0},{x:70,y:140,time:180}],dragOffset:{x:10,y:-160},isTouchThrow:true,weakFlick:signal(false),launch:f=>launches.push(f),returnBall:()=>returns++});
gesture.release();assert.equal(launches.length,1);assert(launches[0].y<0);
gesture.isTouchThrow=false;gesture.release();assert.equal(launches.length,2);
suspended.set(true);gesture.release();assert.equal(launches.length,2);assert.equal(returns,1);suspended.set(false);
gesture.isTouchThrow=true;gesture.flickSamples=[{x:1,y:1,time:0},{x:2,y:1,time:100}];gesture.dragOffset={x:1,y:0};gesture.release();assert.equal(launches.length,2);assert(gesture.weakFlick());assert.equal(returns,2);

const read=rel=>fs.readFileSync(path.join(__dirname,'../../frontend/src/app/features',rel),'utf8');
assert(read('events/pokemon-catch/pokemon-catch.html').includes('data-gamepad-default'));
assert(read('events/lane-tower/lane-tower-mobile.scss').includes('touch-action:pan-x'));
assert(!read('events/squad-battle/squad.html').includes('[attr.inert]="pauseOpen()'));
assert(read('events/squad-battle/squad.html').includes('role="dialog"'));
clearTimeout(tower.noticeTimer);
console.log('PASS actual combat input actions: tower placement/swipe intent/removal/paused collection, squad and RPG tap-formation, auto queue, skill-art validation, catch native assisted throw and paused animation completion.');
