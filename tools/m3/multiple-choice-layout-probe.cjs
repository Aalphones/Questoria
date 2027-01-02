const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const sass=require('../../frontend/node_modules/sass');
const postcss=require('../../frontend/node_modules/postcss');
const dir=path.join(__dirname,'../../frontend/src/app/features/events/multiple-choice');
const result=esbuild.buildSync({entryPoints:[path.join(dir,'multiple-choice.types.ts')],bundle:true,write:false,platform:'node',format:'cjs'});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);
const {authoredAnswerImage,isMultipleChoiceConfig}=mod.exports;
const f4={question:'An welcher Leine hängt genau eine Socke weniger als an der roten?',options:[{label:'rote Leine',image:'ecb67fec7b68a9ef0008c21f98d60ce0.webp'},{label:'blaue Leine',image:'b0b95468e85e765a8b3b2377e79b079b.webp'},{label:'gelbe Leine',image:'6c75b4f3d9263bd11b20e93a3ac88de2.webp'},{label:'grüne Leine',image:'0c6d3645443158aee5e4083bfff8501e.webp'}],correct_index:0};
const f5={...f4,options:f4.options.map((o,i)=>({...o,image:['f9de1a38733f5d899b37c7af2ed4e007.webp','8ee00d50f9df24a5160ac97a72863836.webp','6c75b4f3d9263bd11b20e93a3ac88de2.webp','ce6cb9858e6091f4eaec06baa664093e.webp'][i]}))};
for(const c of [f4,f5]){assert(isMultipleChoiceConfig(c));assert.deepEqual(c.options.map(authoredAnswerImage),c.options.map(o=>o.image));}
assert.equal(authoredAnswerImage({label:'nur Text'}),null);
const ts=fs.readFileSync(path.join(dir,'multiple-choice.ts'),'utf8'),html=fs.readFileSync(path.join(dir,'multiple-choice.html'),'utf8');
assert(ts.includes('authoredAnswerImage(option)!==null'));assert(!ts.includes("narration.mode() === 'listen'"));assert(html.includes('@if (answer.imageUrl; as image)'));assert(html.includes('[attr.data-count]="answers().length"'));
const css=sass.compile(path.join(dir,'multiple-choice.scss')).css;
const parsed=postcss.parse(css),rules=[];
parsed.walkRules(r=>{let props=Object.fromEntries(r.nodes.filter(n=>n.type==='decl').map(n=>[n.prop,n.value]));rules.push({selector:r.selector,props,context:r.parent.type==='atrule'?r.parent.params:''});});
const base=rules.find(r=>r.selector==='.multiple-choice__options'&&!r.context);
assert.equal(base.props['--tracks'],'6');assert.equal(base.props['align-self'],'center');assert.equal(base.props['grid-template-columns'],'repeat(var(--tracks), minmax(0, 1fr))');
const four=rules.find(r=>r.selector.includes('[data-count="4"]')&&!r.context&&r.props['--tracks']);assert.equal(four.props['--tracks'],'4');
assert(rules.some(r=>r.selector.includes('[data-count="4"]')&&!r.context&&r.props['--rows']==='2'));
assert(!rules.some(r=>r.context.includes('max-height:24rem')&&r.selector.includes('[data-count="4"]')&&r.props['--tracks']==='8'));
assert(rules.some(r=>r.selector.includes('[data-count="5"]')&&r.selector.includes('nth-child(4)')&&r.props['grid-column']==='2/span 2'));
const things=rules.find(r=>r.selector==='.multiple-choice__options--things'&&!r.context);assert(things.props['block-size'].includes('min(100%'));
// An authored parchment/wood frame is freestanding, and explicit dark/light
// ink must not be overwritten by the world button surface color.
assert(html.includes('[class.multiple-choice__options--art]="!!answerArt()"'));
const framed=rules.find(r=>r.selector==='.multiple-choice__options--art .multiple-choice__answer:not(.multiple-choice__answer--image)');
assert.equal(framed.props['background-color'],'transparent');assert.equal(framed.props['background-size'],'contain');
assert.equal(framed.props['box-shadow'],'none');assert(framed.props.color.startsWith('var(--answer-ink,'));
assert(rules.some(r=>r.selector==='.multiple-choice__options[data-ink=dark]'&&r.props['--answer-ink']==='#14202c'));
const plain=rules.find(r=>r.selector==='.multiple-choice__options:not(.multiple-choice__options--art) .multiple-choice__answer:not(.multiple-choice__answer--image)');
assert(plain.props['background-color'].includes('--look-surface'));assert(plain.props.color.includes('--look-on-surface'));
console.log('Multiple-choice: both live asset sets retained, template image binding, uniform four-option portrait grid, centered odd row, bounded image and compact text SCSS compiled.');

// A real active Rapunzel release with authored index 0, 1 and 2. The
// component is executed with only Angular/service doubles; its actual seeded
// shuffle, selection, notices, markers, scoring and template remain in use.
const live=[
 {question:'Blu-me. Welches Bild passt?',labels:['Blume','Stein','Turm'],images:['08f9fd781088471f93c4020b0f42e369.png','b8f73e4a99324beb9763f372d02431f6.png','c9ad82a941c44077adb79c247d26d8c3.png'],correct_index:0,question_audio_path:'8b68233d8512491cafb2af754b675d35.mp3'},
 {question:'La-ter-ne. Welches Bild passt?',labels:['Krone','Laterne','Blume'],images:['ba5a7c34245c488e8daa330b0e2a21d7.png','856f32bcf33c4edd84f2ed67d4b189ee.png','08f9fd781088471f93c4020b0f42e369.png'],correct_index:1,question_audio_path:'d017da6282e5429a94277571a00c01d2.mp3'},
 {question:'Turm. Welches Bild passt?',labels:['Stein','Krone','Turm'],images:['b8f73e4a99324beb9763f372d02431f6.png','ba5a7c34245c488e8daa330b0e2a21d7.png','c9ad82a941c44077adb79c247d26d8c3.png'],correct_index:2,question_audio_path:'36f8230aa9d34adeb6b4f6e958547217.mp3'},
].map(({labels,images,...c})=>({...c,options:labels.map((label,i)=>({label,image:images[i]})),presentation:'scene'}));
assert(html.includes('[successBadge]="false"'));
assert(html.indexOf('@for (answer of answers(); track answer.index)')<html.indexOf('(click)="pick(answer.index)"'));
assert(html.indexOf('(click)="pick(answer.index)"')<html.indexOf('@if (answer.mark; as mark)'));
assert(html.indexOf('@if (answer.mark; as mark)')<html.indexOf('</button>',html.indexOf('@if (answer.mark; as mark)')));
assert(html.includes("answer.label + (answer.stateLabel ? ', '+answer.stateLabel : '')"));
const mark=rules.find(r=>r.selector==='.multiple-choice__mark');
assert.equal(mark.props.position,'absolute');assert.equal(mark.props['pointer-events'],'none');
assert(rules.some(r=>r.selector==='.multiple-choice__answer--image .multiple-choice__mark'&&r.props.left==='50%'&&r.props.translate==='-50% 0'));
assert(rules.some(r=>r.selector.includes('.multiple-choice__mark')&&r.context.includes('prefers-reduced-motion')&&r.props.animation==='none'));

(async()=>{
const root=path.resolve(__dirname,'../../frontend/src/app');
const mock={core:`export const Component=()=>t=>t,DestroyRef=Symbol('destroy'),ChangeDetectionStrategy={OnPush:0};export const inject=t=>globalThis.choiceInject.get(t);export const signal=v=>{const f=()=>v;f.set=n=>v=n;f.update=g=>v=g(v);return f};export const input=Object.assign(v=>signal(v),{required:()=>signal(undefined)}),computed=f=>f,linkedSignal=o=>()=>o.computation(o.source());`,content:'export const ContentService=Symbol("content");',sound:'export const GameSound=Symbol("sound");',narration:'export const NarrationService=Symbol("narration");',task:'export const TaskCard=Symbol("task");',run:'export const EpisodeRun=Symbol("run");',controls:'export const learningControls=()=>{};',haptic:'export const learningHaptic=()=>()=>{};',question:'export const questionAudioUrlOf=(_s,_c,id)=>id;',image:'export const ImageSlot=Symbol("image");',read:'export const ReadAloudButton=Symbol("read");',tasktypes:'export const MISS_NOTICE="Versuche es noch einmal.";'};
const result=await esbuild.build({stdin:{contents:`export * from './features/events/multiple-choice/multiple-choice';export {DestroyRef} from '@angular/core';export {ContentService} from './services/content.service';export {GameSound} from './services/game-sound.service';export {NarrationService} from './services/narration.service';export {EpisodeRun} from './features/episode/episode-run';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'choice-doubles',setup(b){b.onResolve({filter:/^@angular\/core$/},()=>({path:'core',namespace:'mock'}));for(const [file,key] of Object.entries({'content.service':'content','game-sound.service':'sound','narration.service':'narration','task-card':'task','episode-run':'run','learning-controls':'controls','learning-haptic':'haptic','question-audio':'question','image-slot':'image','read-aloud-button':'read','task-card.types':'tasktypes'}))b.onResolve({filter:new RegExp('(^|/)'+file.replaceAll('.','\\.')+'$')},()=>({path:key,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:mock[a.path],loader:'js'}));}}]});
const exports={exports:{}};new Function('module','exports',result.outputFiles[0].text)(exports,exports.exports);const m=exports.exports;
const outcomes=[],sounds=[];
function make(cfg,seed){globalThis.choiceInject=new Map([[m.DestroyRef,{onDestroy(){}}],[m.ContentService,{assetUrl:(_c,id)=>id}],[m.GameSound,{play:id=>sounds.push(id)}],[m.NarrationService,{spokenEverything:()=>false,textFor:t=>t,stop(){}}],[m.EpisodeRun,{eventSeed:()=>seed,bindFinish:()=>o=>outcomes.push(o),trackInteraction(){}}]]);const g=new m.MultipleChoice();g.config.set(cfg);g.context.set({});return g;}
for(const cfg of live){const places=new Set();for(let seed=0;seed<24;seed++){const g=make(cfg,seed);assert(isMultipleChoiceConfig(cfg));const order=g.answers();assert.equal(order.length,3);assert.equal(new Set(order.map(a=>a.index)).size,3);places.add(order.findIndex(a=>a.index===cfg.correct_index));const wrong=order.find(a=>a.index!==cfg.correct_index);g.pick(wrong.index);assert.equal(g.answers().find(a=>a.index===wrong.index).mark,'✕');assert.equal(g.answers().filter(a=>a.mark==='✓').length,0);g.pick(cfg.correct_index);assert(g.solved());const correct=g.answers().find(a=>a.mark==='✓');assert.equal(correct.index,cfg.correct_index);assert.equal(correct.imageUrl,cfg.options[cfg.correct_index].image);g.finish();assert.deepEqual(outcomes.at(-1),{kind:'scored',answer:wrong.index,retries:1,correctFirstTry:false});const first=make(cfg,seed);first.pick(cfg.correct_index);first.finish();assert.deepEqual(outcomes.at(-1),{kind:'scored',answer:cfg.correct_index,retries:0,correctFirstTry:true});}assert.equal(places.size,3);}
const multi=make({question:'Wähle zwei',options:[{label:'A'},{label:'B'},{label:'C'}],correct_indices:[0,2]},1);
multi.pick(0);multi.pick(1);multi.confirm();assert(!multi.solved());assert.equal(multi.answers().filter(a=>a.mark==='✓').length,0);multi.pick(1);multi.pick(2);multi.confirm();assert(multi.solved());assert.deepEqual(multi.answers().filter(a=>a.mark==='✓').map(a=>a.index).sort(),[0,2]);multi.finish();assert.deepEqual(outcomes.at(-1),{kind:'scored',answer:[0,1],retries:1,correctFirstTry:false});
console.log('PASS actual active Rapunzel a433aa02… events 1–3, 24 seeded orders each cover all three positions; local marks on chosen identity; wrong/first-try/multi-select scoring unchanged; compiled responsive/reduced-motion CSS, central solved badge opt-out only.');
})().catch(err=>{console.error(err);process.exitCode=1;});
