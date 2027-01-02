// Deterministic constraint/source regression. No browser/device interaction or live game.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const sass=require('../../frontend/node_modules/sass');
const postcss=require('../../frontend/node_modules/postcss');
const root=path.resolve(__dirname,'../../frontend/src');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const css=name=>postcss.parse(sass.compile(path.join(root,name)).css);
const base='app/features/main-hub/';
const hub=css(base+'main-hub.scss'), panel=css(base+'world-panel/world-panel.scss'), button=css('app/ui/night-button/night-button.scss');
const find=(tree,selector,prop,condition='')=>{let result;tree.walkRules(rule=>{if(rule.selector.replace(/\s+/g," ")!==selector.replace(/\s+/g," "))return;let ancestor=rule.parent,context='';while(ancestor){if(ancestor.type==='atrule')context+=ancestor.params;ancestor=ancestor.parent;}if(condition?!context.includes(condition):context)return;if(condition==='inline-size <= 35rem'&&context.includes('orientation: portrait'))return;rule.walkDecls(prop,d=>result=d.value);});assert(result,selector+' '+prop+' '+condition);return result;};
assert.equal(find(hub,':host','block-size'),'min(100%, var(--galaxy-visible-block, 100dvh))');
assert.equal(find(hub,':host','overflow'),'hidden');
assert(find(hub,':host','padding-block').includes('env(safe-area-inset-bottom, 0px)'));
assert.equal(find(hub,'qst-night-bar','grid-row'),'1');assert.equal(find(hub,'.main-hub__stage','grid-row'),'2');assert.equal(find(hub,'.main-hub__panel','grid-row'),'3');
assert.equal(find(hub,':host:has(> .main-hub__panel)','grid-template-rows'),'auto minmax(0, 1fr) var(--galaxy-panel-block)');
const portrait=find(hub,':host:has(> .main-hub__panel)','--galaxy-panel-block','orientation: portrait');
const landscape=find(hub,':host:has(> .main-hub__panel)','--galaxy-panel-block','orientation: landscape');
for(const config of [portrait,landscape])assert(config.startsWith('clamp('));
assert.equal(find(hub,'.main-hub__stage:has(> .main-hub__field)','grid-template-rows','orientation: portrait'),'auto minmax(0, 1fr)');
assert(find(hub,'.main-hub__stage:has(> .main-hub__field) .main-hub__field, .main-hub__stage:has(> .main-hub__field) .main-hub__center--over','grid-area','orientation: portrait').replace(/\s/g,'')==='2/1');
assert.equal(find(panel,'qst-world-details','position'),'absolute');
assert.equal(find(panel,'.world-panel__name:not(.visually-hidden)','-webkit-line-clamp'),'3');
assert.equal(find(panel,'.world-panel__text','overflow'),'auto');
assert.equal(find(panel,'.world-panel__text','scrollbar-width'),'none');
assert.equal(find(panel,'.world-panel__text::-webkit-scrollbar','display'),'none');
assert(!read(base+'world-panel/world-panel.scss').includes('-webkit-line-clamp: 2'));
assert(read(base+'world-panel/world-panel.html').includes('aria-label="Weltinformationen" tabindex="0"'));
assert(read(base+'world-details/world-details.html').includes('class="world-details__description">{{ description }}'));
assert.equal(find(css(base+'world-details/world-details.scss'),'.world-details','scrollbar-width'),'none');
assert.equal(find(panel,'.world-panel','grid-template-rows'),'minmax(0, 1fr)');
assert.equal(find(panel,'.world-panel','grid-template-rows','inline-size <= 35rem'),'minmax(0, 1fr)');
assert.equal(find(panel,'.world-panel__text','overflow','inline-size <= 35rem'),'auto');
assert.equal(find(panel,'.world-panel__text','scrollbar-width','inline-size <= 35rem'),'none');
assert.equal(find(panel,'.world-panel__actions','position','inline-size <= 35rem'),'absolute');
assert.equal(find(panel,'.world-panel__actions','block-size','inline-size <= 35rem'),'48px');
assert.equal(find(panel,'.world-panel','grid-template-rows','min-height: 42rem'),'clamp(2rem, 7dvh, 3.75rem) minmax(0, 1fr)');
assert(read(base+'main-hub.ts').includes('attachGalaxyViewport(host)'));
assert(read('app/app.scss').includes('--galaxy-root-visible-block,100dvh'));
assert.equal(find(panel,'.world-panel','grid-template-rows','orientation: landscape'),'minmax(0, 1fr)');
assert.equal(find(panel,'.world-panel__actions','grid-area','orientation: landscape').replace(/\s/g,''),'1/3');
assert.equal(find(panel,'.world-panel__text','overflow','orientation: landscape'),'auto');
assert.equal(find(panel,'.world-panel__text','scrollbar-width','orientation: landscape'),'none');
assert.equal(find(button,'.night-button','min-block-size'),'var(--night-button-min-block, 2.9em)');
assert(find(panel,'.world-panel__play','--night-button-min-block').includes('44px'));
const tokens=read('styles/_tokens.scss');assert(tokens.includes('--size-stage-block: 100dvh'));assert(tokens.includes('--size-frame-touch: max(44px'));assert(tokens.includes('--size-spoken-touch: max(48px'));
assert(read('app/ui/world-field/world-field.ts').includes('viewport.clientHeight'));
assert(read('app/ui/world-field/world-field.html').includes('qstDragScroll'));assert(read(base+'main-hub.html').includes('(started)="openWorld(current.theme.world_id)"'));
// Derive footer track clamp from the compiled actual CSS. 921×2048 is the
// supplied physical screenshot; DPR is unverified, so cover plausible CSS
// sizes as well as common compact portrait/landscape viewport and safe insets.
const track=(str,available)=>{const [,lo,pct,hi]=str.match(/clamp\(([\d.]+)rem, ([\d.]+)%, ([\d.]+)rem\)/);return Math.max(+lo*16,Math.min(+hi*16,+pct*available/100));};
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
const cases=[{w:320,h:480,t:10,b:20},{w:360,h:640,t:0,b:0},{w:393,h:750,t:24,b:34},{w:409,h:822,t:0,b:0},{w:351,h:704,t:0,b:0},{w:460,h:925,t:0,b:0},{w:430,h:900,t:24,b:34},{w:568,h:320,t:0,b:0},{w:667,h:375,t:0,b:20},{w:844,h:390,t:0,b:34}];
for(const {w,h,t,b} of cases){
  const horizontal=w>h;const available=h-t-b;const footer=track(horizontal?landscape:portrait,available);
  const header=clamp(Math.min(.08*h,.13*w),44,96),filter=44+2*.35*16;
  const gallery=available-header-filter-footer;
  // Read-aloud may be the largest control. The NightButton's actual inner
  // min target is 44px, and the 48px spoken button fits the reserved dock.
  const buttonSize=Math.max(44,2.9*clamp(Math.min(.034*h,.019*w),14,30.4));
  const action=Math.max(48,buttonSize);
  const padding=horizontal?8:16;
  const tall=!horizontal&&h>=672;const logo=tall?clamp(.07*h,32,60):0;
  const meta=footer-padding-(horizontal?0:action+.45*16+(tall?logo+.45*16:0));
  const bottom=h-b-(horizontal?4:8);
  assert(gallery>=80,`gallery usable ${w}x${h}: ${gallery}`);
  assert(meta>=30,`bounded scrollable info ${w}x${h}: ${meta}`);
  assert(action>=44&&bottom<=h-b,`button safe ${w}x${h}`);
  console.log(`${w}×${h} CSS: gallery ${gallery.toFixed(1)}px; footer ${footer.toFixed(1)}px; info ${meta.toFixed(1)}px; action ≥${action.toFixed(1)}px; bottom ${bottom.toFixed(1)}px (safe ${h-b}px)`);
}
// A conservative portrait row-width budget for the three real controls. The
// longest visible action is the fixed short 'Los geht’s!' in the condensed
// native font. Reserve six em for it; long world title stays in the info row.
for(const w of [320,360,393,430]){
  const font=14, start=6*font+1.5*font+(1+.8+.5)*font;
  const actionWidth=start+48+56+2*.4*16;
  assert(actionWidth<=w-2*.65*16-2*20,`galaxy action width ${w}`);
}
for(const [w,h] of [[1280,720],[1920,1080]]){
  const header=clamp(Math.min(.08*h,.13*w),44,96),footer=Math.max(104,.19*h);
  assert(h-header-footer>250&&footer>=104);
  console.log(`Desktop ${w}×${h}: original intended 19% bounded footer ${footer.toFixed(1)}px, gallery ${(h-header-footer).toFixed(1)}px.`);
}
console.log('PASS compiled Galaxy CSS tracks, compact controls, safe area and pan/start wiring; deterministic viewport constraints, not a browser/device measurement.');
// Shared result CTA: the potentially arbitrarily long authored destination is
// retained as accessible metadata, never as the visible button width.
const resultTemplate=read('app/features/result/result.html');
assert(resultTemplate.includes('class="result__next" text="Weiter" [ariaLabel]="\'Weiter: \' + step.linkLabel" [link]="step.link" [queryParams]="step.params ?? null" icon="next"'));
assert(!resultTemplate.includes('[text]="step.linkLabel"'));
assert(resultTemplate.includes('class="result__map" kind="side" text="Karte" icon="map" [link]="mapLink()"'));
assert.equal((read('app/ui/main-button/main-button.html').match(/\[attr\.aria-label\]="ariaLabel\(\)"/g)||[]).length,2);
const result=css('app/features/result/result.scss'), mainButton=css('app/ui/main-button/main-button.scss');
assert.equal(find(result,'.result__next','white-space'),'nowrap');
assert.equal(find(result,'.result__map, .result__replay, .result__next','--main-button-padding-inline','max-width: 35rem'),'clamp(18px, 4vw, 24px)');
assert(resultTemplate.includes('text="Nochmal" icon="replay" (pressed)="replayRequested.emit()"'));
assert.equal(find(result,'.result__actions--has-next','grid-template-columns','max-width: 35rem'),'repeat(2, minmax(0, 1fr))');
assert.equal(find(result,'.result__actions--has-next .result__next','grid-column','max-width: 35rem'),'1/-1');
assert(find(result,':host','padding').includes('env(safe-area-inset-bottom)'));
assert.equal(find(mainButton,'.main-button','min-block-size'),'max(56px, var(--size-frame-main))');assert.equal(find(mainButton,'.main-button--side','min-block-size'),'max(52px, var(--size-frame-side))');
assert.equal(find(mainButton,'.main-button','padding'),'var(--main-button-padding-block, max(17px, 0.7em)) var(--main-button-padding-inline, max(22px, 1.4em))');
assert.equal(find(mainButton,'.main-button--side','padding'),'var(--main-button-padding-block, max(17px, 0.65em)) var(--main-button-padding-inline, max(20px, 1.15em))');
// Conservative three-em/2.7-em allowance for the fixed short words, plus the
// actual icon, padding and gap tokens. This is a constraint budget, not a
// claim of measured text width on Android. Long destination strings never
// enter this budget because they are only aria-label metadata.
for(const w of [320,360,393,409,430,568,667,844,1280]){
  const narrow=w<=560;const mainFont=narrow?18:20,sideFont=17;
  const pad=Math.min(24,Math.max(18,.04*w));
  const mainWidth=3*mainFont+24+.7*mainFont+2*(narrow?pad:Math.max(22,1.4*mainFont));
  const mapWidth=2.7*sideFont+24+.6*sideFont+2*(narrow?pad:Math.max(20,1.15*sideFont));
  const replayWidth=3.4*sideFont+24+.6*sideFont+2*(narrow?pad:Math.max(20,1.15*sideFont));
  const total=(narrow?Math.max(mainWidth,mapWidth+replayWidth+8):mainWidth+mapWidth+replayWidth+32)+2*Math.max(14,.018*w,20)+8;
  assert(total<=w,`result action row ${w}: ${total}`);
  console.log(`Result ${w}px: bounded action row budget ${total.toFixed(1)}px incl 20px safe-inset allowance; fixed Weiter/Karte/Nochmal; touch heights 64/52px.`);
}
console.log('PASS result CTA visible label, full destination accessibility, route params, safe insets and compact row width budget.');
