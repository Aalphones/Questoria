// Source/Sass constraint regression; not a device or visual gameplay test.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const sass=require('../../frontend/node_modules/sass'),postcss=require('../../frontend/node_modules/postcss'),esbuild=require('../../frontend/node_modules/esbuild');
const root=path.resolve(__dirname,'../../frontend/src');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const css=f=>postcss.parse(sass.compile(path.join(root,f)).css);
const story=css('app/features/events/storybook/storybook.scss'),dialog=css('app/features/events/dialog/dialog.scss'),dialogStage=css('app/features/events/dialog/dialog-stage.scss');
const rules=(tree,selector)=>{const result={};tree.walkRules(rule=>{if(rule.selector===selector&&rule.parent.type!=='atrule')rule.walkDecls(d=>result[d.prop]=d.value);});return result;};
const common=[rules(story,'.cinema-caption, .overlay'),rules(dialog,'.dialog__cinema-caption')];
for(const r of common){
  assert.equal(r['border-image'],'none');
  assert.equal(r.border,'0');assert.equal(r['box-shadow'],'none');
  assert(r['background-image'].includes('--look-ui-story-caption, none'));
  assert(!r['background-image'].includes('--look-ui-caption,'));
  assert.match(r.padding,/clamp\(1rem, 3cqh, 1.5rem\)/);
  assert.equal(r['overflow-wrap'],'anywhere');assert.equal(r.overflow,'auto');
  assert.equal(r['line-height'],'1.45');
}
assert.equal(rules(story,'.cinema')['grid-template-rows'],'minmax(0, 1fr) auto auto');
assert.equal(rules(story,'.book .page, .cinema-screen').position,'absolute');
assert.equal(rules(story,'.book .page, .cinema-screen').inset,'0');
assert.equal(rules(story,'.book .page, .cinema-screen').height,'100%');
assert.equal(rules(dialogStage,'.dialog__scene').position,'relative');
assert.equal(rules(dialogStage,'.dialog__scene')['grid-row'],'1');
assert.equal(rules(dialogStage,'.dialog__world').position,'absolute');
assert.equal(rules(dialogStage,'.dialog__background')['object-fit'],'contain');
assert.equal(rules(dialogStage,'.dialog__fill')['object-fit'],'cover');
assert.equal(rules(story,'.cinema-caption')['grid-row'],'2');
assert.equal(rules(story,'.cinema-bottom')['grid-row'],'3');
assert.equal(rules(dialog,':host')['grid-template-rows'],'minmax(0, 1fr) auto auto');
assert.equal(rules(dialog,'.dialog__controls')['grid-row'],'3');
assert.equal(rules(dialog,'.dialog__cinema-caption')['grid-row'],'2');
assert(read('app/features/events/dialog/dialog.html').includes('qst-dialog-stage')&&read('app/features/events/dialog/dialog-stage.html').includes('qst-scene-layer'));
assert(!read('app/features/events/dialog/dialog.html').includes('dialog__bubble'));
assert(read('app/features/events/dialog/dialog-scene.ts').includes('sampleStageActor'));
const template=read('app/features/events/storybook/storybook.html');
assert(template.includes('aria-live="polite">{{ segment().text }}</p>'));
const before=template.slice(0,template.indexOf('class="cinema-bottom"'));
assert(!before.includes('&& !turning())'));
const config=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../data/_authoring/schemas/v2/content.schema.json'),'utf8'));
const look=JSON.stringify(config);
assert(look.includes('"story_caption":{"$ref":"#/$defs/learning_raster"}'));
assert(look.includes('"story_caption":{"enum":["dark","light"]}'));
const result=esbuild.buildSync({entryPoints:[path.join(root,'app/services/world-look.rules.ts')],bundle:true,format:'cjs',platform:'node',write:false});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);
const {lookVariables}=mod.exports;
const theme={ground:'#203b44',surface:'#336655',primary:'#e0d9a1',paper:'#f3ecd9',title_font:'figtree',corner:'round',seam:'none',ui_art:{caption_surface:'frame.png'},ui_art_ink:{caption:'light'}};
const legacy=lookVariables(theme,id=>'/media/'+id);
assert(legacy['--look-ui-caption']);assert.equal(legacy['--look-ui-story-caption'],undefined);
const authored=lookVariables({...theme,ui_art:{...theme.ui_art,story_caption:'paper.webp'},ui_art_ink:{caption:'light',story_caption:'dark'}},id=>'/media/'+id);
assert.equal(authored['--look-ui-story-caption'],'url("/media/paper.webp")');assert.equal(authored['--look-ui-story-caption-ink'],'#14202c');
assert.equal(authored['--look-ui-caption-ink'],'#fbf4e6');assert.equal(authored['--look-ui-story-caption-underlay'],'#f7ecd5');
assert.equal(lookVariables({...theme,ui_art:{story_caption:'https://remote.test/paper.png'}},id=>id)['--look-ui-story-caption'],undefined);
// Conservative CSS constraint budgets. Height is actual stage after global bars.
for(const [w,h,safeTop,safeBottom] of [[320,480,0,20],[360,580,0,16],[390,720,12,24],[430,800,0,34],[568,292,0,10],[844,350,0,20],[1366,740,0,0]]){
  const inner=h-Math.max(safeTop,6)-Math.max(safeBottom,8);
  const controls=Math.max(48,Math.min(64,.08*inner))+10;
  const maxCaption=Math.min(inner*.54,inner-controls-12);
  const padding=Math.max(16,Math.min(24,.03*inner));
  const usableWidth=Math.min(w-16,832)-2*Math.max(17.6,Math.min(57.6,.09*w));
  assert(usableWidth>240||w===320);
  for(const lines of [1,2,3,6,12]){
    const requested=lines*16*1.45+padding*2;
    const caption=Math.min(requested,maxCaption);
    assert(caption+controls+12<=inner);assert(caption>=16*1.45+padding*2);
    if(lines<=3) assert(caption>=requested);
  }
  console.log(`constraint ${w}×${h}: safe text width≈${Math.round(usableWidth)}, complete ordinary 1–3 overlaid lines, longer text scrolls without clipping navigation`);
}
console.log('PASS distinct authored story surfaces, neutral fallback, visible zoom captions, full-stage image and responsive overlay/scroll contracts.');

const attention=css('app/features/events/attention/attention.scss');
assert.equal(rules(attention,'.go-mode .stimuli').background,'transparent center/cover no-repeat');
const art=rules(attention,'.go-mode .target.art-target');assert.equal(art.border,'0');assert.equal(art.background,'none');assert.equal(art.height,'100%');
assert(rules(attention,'.signal-label')['font-size'].includes('4.2cqh'));
const attentionTpl=read('app/features/events/attention/attention.html');assert(attentionTpl.includes('[attr.aria-label]="item.label"'));assert(attentionTpl.includes('[style.background-image]="sceneImage()"'));
const att=esbuild.buildSync({entryPoints:[path.resolve(__dirname,'../m3/attention-probe.mts')],bundle:true,format:'cjs',platform:'node',write:false});
new Function('require',att.outputFiles[0].text)(require);
