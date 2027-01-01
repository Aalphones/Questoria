const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild'),sass=require('../../frontend/node_modules/sass'),postcss=require('../../frontend/node_modules/postcss');
const root=path.resolve(__dirname,'../../frontend/src');
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/\r\n/g,'\n');
const src=f=>path.join(root,f);
const compiled=esbuild.buildSync({entryPoints:[src('app/ui/game-menu/local-game-options.ts')],bundle:true,format:'cjs',platform:'node',write:false});
const mod={exports:{}};new Function('module','exports',compiled.outputFiles[0].text)(mod,mod.exports);
const {closeLocalOptions,openLocalOptions,localOptionsTrigger}=mod.exports;
global.HTMLButtonElement=class HTMLButtonElement {disabled=false;click(){this.clicked=(this.clicked??0)+1;}closest(){return null;}};
const details={open:false,querySelector:()=>({focus:()=>focused++})};let focused=0;
const summary={closest:()=>details};
let trigger=summary,customClose=null;
const host={querySelector:q=>q.includes('[open]')?(details.open?details:null):q==='[data-qst-local-options-close]'?customClose:trigger};
assert.equal(localOptionsTrigger(host),summary);
assert(openLocalOptions(host));assert(details.open);assert.equal(focused,1);
assert(closeLocalOptions(host));assert(!details.open);assert(!closeLocalOptions(host));
trigger=new HTMLButtonElement();assert(openLocalOptions(host));assert.equal(trigger.clicked,1);
trigger.disabled=true;assert(!openLocalOptions(host));assert.equal(trigger.clicked,1);
customClose=new HTMLButtonElement();assert(closeLocalOptions(host));assert.equal(customClose.clicked,1);
trigger=null;assert(!openLocalOptions(host));
const episode=read('app/features/episode/episode.html'),styles=postcss.parse(sass.compile(src('app/features/episode/episode.scss')).css);
assert.equal((episode.match(/class="episode__gear"/g)||[]).length,1);assert(!episode.includes('episode__hud'));assert(!episode.includes('presentation-pause'));
assert(episode.includes('[hasTrigger]="false"')&&episode.includes('[(isOpen)]="pause.isOpen"')&&episode.includes('game-menu-content'));
let hostRows,gear={};styles.walkRules(r=>{if(r.selector===':host')r.walkDecls('grid-template-rows',d=>hostRows=d.value);if(r.selector==='.episode__gear')r.walkDecls(d=>gear[d.prop]=d.value)});
assert.equal(hostRows,'minmax(0, 1fr)');assert.equal(gear['inline-size'],'clamp(56px, 8vmin, 68px)');assert.equal(gear['block-size'],'clamp(56px, 8vmin, 68px)');assert.equal(gear['min-inline-size'],'56px');assert.equal(gear['background'],'var(--look-ui-button, none) center/100% 100% no-repeat');
const gs=read('styles/_game-options.scss');assert(gs.includes('.episode--single-menu .qst-mechanic-options > summary'));assert(gs.includes('[data-qst-local-options-close]')===false);
assert(gs.includes('(min-width:960px) and (min-height:500px) and (pointer:fine)'));
const menu=read('app/ui/game-menu/game-menu.ts');assert(menu.includes('this.close();\n    way.run?.();'));assert(menu.includes('this.isOpen.set(false);')&&menu.includes('this.closingProgrammatically=true;dialog.close();')&&menu.includes('this.resumeGame()?.()'));
for(const [event,name] of [['dialog','dialog'],['storybook','storybook']]){
  const t=read(`app/features/events/${event}/${name}.html`),c=read(`app/features/events/${event}/${name}.ts`);
  assert(t.includes('data-gamepad-default'));assert(c.includes('this.menu.ways.set('));
}
for(const [name,expected] of [['micro-rally','openSettings()'],['card-duel','toggleHelp()'],['lane-tower','settings()'],['squad-battle','setOptions(true)']]){
  const t=read(`app/features/events/${name}/${name==='squad-battle'?'squad':name}.html`);
  assert(t.includes('data-qst-local-options')&&t.includes(expected)&&t.includes('data-qst-local-options-close'));
}
for(const event of ['runner','platformer','hill-climb','micro-rally']){
  const t=read(`app/features/events/${event}/${event}.html`);assert(t.includes('game-key-legend'));assert(t.includes("inputMode.mode()!=='touch'"));
}
console.log('PASS one corner gear, actual context options routing/open/close, original handlers, full stage, story manual advance, wide-only real movement legends; DOM/CSS contracts not a device measurement.');
// Exercise actual component methods and runtime state, not just selectors.
const componentBundle=esbuild.buildSync({stdin:{contents:"import '@angular/compiler';export * from './app/ui/game-menu/game-menu';export * from './app/features/events/runner/runner';export * from './app/features/events/hill-climb/hill-climb';export * from './app/features/events/micro-rally/micro-rally';",resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false});
const comp={exports:{}};new Function('module','exports',componentBundle.outputFiles[0].text)(comp,comp.exports);
const {GameMenu,Runner,HillClimb,MicroRally}=comp.exports;
const signal=value=>Object.assign(()=>value,{set:v=>value=v});
const state=Object.create(GameMenu.prototype);let resumed=0,local=0;
const dialog={open:true,close(){this.open=false;}};
Object.assign(state,{isOpen:signal(true),dialog:()=>({nativeElement:dialog}),closingProgrammatically:false,resumeGame:()=>()=>{assert(!state.isOpen());resumed++;},openLocalOptions:{emit(){assert(!state.isOpen());local++;}}});
state.close(true);assert.equal(resumed,1);state.closed();assert.equal(resumed,1);
state.isOpen.set(true);dialog.open=true;state.launchLocalOptions();state.closed();assert.equal(local,1);assert.equal(resumed,1);
state.isOpen.set(true);dialog.open=true;state.follow({run(){assert(!state.isOpen());resumed++;}});state.closed();assert.equal(resumed,2);
state.isOpen.set(true);dialog.open=false;state.closed();assert.equal(resumed,3);
global.document={hidden:false};
for(const [type,method] of [[Runner,'start'],[HillClimb,'resume'],[MicroRally,'start']]){
  assert(type);let calls=0;const instance=Object.create(type.prototype);instance[method]=()=>calls++;
  instance.resumeAfterStage=true;instance.resumeFromStage();assert.equal(calls,1);
  instance.resumeFromStage();assert.equal(calls,1);instance.resumeAfterStage=true;
  document.hidden=true;instance.resumeFromStage();document.hidden=false;assert.equal(calls,1);
}
console.log('PASS actual GameMenu close/action/local handoff once, explicit previous-running action resume only once and hidden-page suppression.');
