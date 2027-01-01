// Actual compiled editor handlers. Minimal injected services/signals, no browser or real account actions.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const esbuild=require('../../frontend/node_modules/esbuild');
const sass=require('../../frontend/node_modules/sass');
const root=path.resolve(__dirname,'../../frontend/src/app');
const mocks={
 ng:`export const Component=()=>()=>undefined; export const ChangeDetectionStrategy={OnPush:0}; export const DestroyRef=class{}; export const DatePipe=class{}; export const computed=f=>f; export const effect=()=>{}; export const inject=()=>{throw Error('test supplies real handler dependencies');}; export const input={required:()=>()=>null}; export const signal=x=>{const f=()=>x;f.set=v=>x=v;return f;}; export const untracked=f=>f(); export const viewChild={required:()=>()=>null}; export const takeUntilDestroyed=()=>x=>x;`,
 rx:`export const firstValueFrom=x=>Promise.resolve(x);`,
 service:`export class WorldGuideService {}`,
 error:`export const errorStatus=e=>e?.status??null; export const apiError=(e,f)=>e?.message??f;`,
 ui:`export class PageFrame{}; export class ConfirmDialog{};`,
};
(async()=>{
const compiled=await esbuild.build({entryPoints:[path.join(root,'features/world-guides/world-guide-detail.ts')],bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'world-guide-test',setup(b){b.onResolve({filter:/^@angular\//},()=>({path:'ng',namespace:'mock'}));b.onResolve({filter:/^rxjs$/},()=>({path:'rx',namespace:'mock'}));b.onResolve({filter:/world-guide\.service$/},()=>({path:'service',namespace:'mock'}));b.onResolve({filter:/api-error$/},()=>({path:'error',namespace:'mock'}));b.onResolve({filter:/\/(confirm-dialog|page-frame)$/},()=>({path:'ui',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:mocks[a.path],loader:'ts'}));}}]});
const result={exports:{}};new Function('module','exports',compiled.outputFiles[0].text)(result,result.exports);
const {WorldGuideDetail,utf8Bytes,worldGuideInput}=result.exports;
const sig=x=>{const f=()=>x;f.set=v=>x=v;return f;};
const make=(id,revision,purpose,rules,can_edit=true)=>({world:{world_id:id,title:id,revision,can_edit},guide:{world_id:id,current_revision:revision,revision,purpose,rules,can_edit,versions:[]}});
const wrap=promise=>({pipe:()=>promise});
const reject=status=>wrap(Promise.reject({status,message:'fixture error'}));
 const editor=Object.create(WorldGuideDetail.prototype);
 Object.assign(editor,{worldId:sig('a'),data:sig(null),purpose:sig(''),rules:sig(''),remote:sig(null),history:sig(null),loading:sig(false),busy:sig(false),error:sig(''),notice:sig(''),requestKey:null,requestBody:'',destroy:{},maxPurpose:8192,maxRules:32768});
 editor.dirty=()=>!!editor.data()&&(editor.data().guide.purpose!==editor.purpose()||editor.data().guide.rules!==editor.rules());
 editor.valid=()=>true;
 let current=make('a',1,'old purpose','old rules'),saveMode='conflict',confirm=false,requests=[],versions=0;
 editor.confirmation=()=>({ask:async()=>confirm});
 editor.service={get:(id,revision)=>wrap(Promise.resolve(revision!==undefined?(versions++,make(id,revision,'history','old version')):current)),save:(id,input)=>{
  requests.push({id,input});
  if(saveMode==='conflict')return reject(409);
  if(saveMode==='offline')return reject(0);
  current=make(id,input.expected_revision+1,input.purpose,input.rules);return wrap(Promise.resolve(current));
 }};
 await editor.load('a');assert.equal(editor.purpose(),'old purpose');assert.equal(editor.rules(),'old rules');
 editor.purpose.set('My purpose');editor.rules.set('<script>literal text</script>');
 current=make('a',2,'remote purpose','remote rules');await editor.save();
 assert.equal(editor.purpose(),'My purpose');assert.equal(editor.rules(),'<script>literal text</script>');assert.equal(editor.remote().guide.current_revision,2);
 assert.equal(requests[0].input.expected_revision,1);await editor.useRemote(false);assert(editor.remote(),'decline discard retains local text and conflict');
 await editor.useRemote(true);assert.equal(editor.data().guide.current_revision,2);assert.equal(editor.rules(),'<script>literal text</script>');assert(editor.dirty());
 saveMode='ok';await editor.save();assert.equal(requests[1].input.expected_revision,2);assert.notEqual(requests[1].input.idempotency_key,requests[0].input.idempotency_key);assert.equal(editor.data().guide.revision,3);assert(!editor.dirty());
 editor.rules.set('my next text');saveMode='offline';await editor.save();assert.equal(editor.rules(),'my next text');const key=requests.at(-1).input.idempotency_key;
 saveMode='ok';await editor.save();assert.equal(requests.at(-1).input.idempotency_key,key);assert(!editor.dirty());
 editor.rules.set('still typed');await editor.showVersion(1);assert.equal(editor.history().rules,'old version');assert.equal(editor.rules(),'still typed');assert.equal(versions,1);
 editor.worldId.set('b');const count=requests.length;await editor.save();assert.equal(requests.length,count,'Never write stale world data to new route');
 current=make('b',0,'','');await editor.load('b');assert.equal(editor.data().world.world_id,'b');assert.equal(editor.rules(),'');assert(!editor.dirty());
 assert.equal(utf8Bytes('ä'),2);assert.equal(utf8Bytes('😀'),4);assert.deepEqual(worldGuideInput(current.guide,'p','r','key'),{expected_revision:0,purpose:'p',rules:'r',idempotency_key:'key'});
 const html=fs.readFileSync(path.join(root,'features/world-guides/world-guide-detail.html'),'utf8');assert(!html.includes('innerHTML'));assert(html.includes('[value]="purpose()"')&&html.includes('[value]="rules()"')&&html.includes('useRemote(true)')&&html.includes('useRemote(false)'));
 const routes=fs.readFileSync(path.join(root,'app.routes.ts'),'utf8');assert(routes.includes("path: 'world-guides/:worldId'")&&routes.includes('canDeactivate: [unsavedChangesGuard]'));
 const detailCss=sass.compile(path.join(root,'features/world-guides/world-guide-detail.scss')).css;assert(detailCss.includes('min-height: 48px')&&detailCss.includes('white-space: pre-wrap')&&detailCss.includes('minmax(0, 1fr)'));
 const api=fs.readFileSync(path.join(root,'services/world-guide.service.ts'),'utf8');assert(api.includes('/api/authoring/world-guides')&&api.includes('encodeURIComponent(world)'));
 console.log('PASS actual editor handlers: missing/newer revision, explicit conflict choice, typed text/history preserved, retry key, cross-world guard, UTF-8 limits, protected route and literal text/scroll CSS. No actual browser measurement.');
})().catch(error=>{console.error(error);process.exitCode=1;});
