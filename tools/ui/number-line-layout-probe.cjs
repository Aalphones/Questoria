const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild'),sass=require('../../frontend/node_modules/sass'),postcss=require('../../frontend/node_modules/postcss');
const root=path.resolve(__dirname,'../../frontend/src/app');
const built=esbuild.buildSync({stdin:{contents:"import '@angular/compiler';export * from './features/events/number-line/number-line.types';export * from './features/events/number-line/number-line';export * from './ui/pick-place/pointer-drag';",resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false});
const mod={exports:{}};new Function('module','exports',built.outputFiles[0].text)(mod,mod.exports);
const {numberLineLayout,fieldValues,railIndex,NumberLine}=mod.exports;
const fieldList=(min,max)=>fieldValues({min,max,step:1}).map(value=>({value,label:String(value)}));
for(const [min,max] of [[0,10],[10,20],[-10,0],[90,100]]){
 const fields=fieldList(min,max);assert.deepEqual(numberLineLayout(fields),{compact:true,minRem:null});
 for(const stage of [320,360,393,430]){
  // Conservative stage minus shared outer inset and compact actual padding/border.
  const available=stage-16-8-2*Math.max(8,Math.min(24,.03*(stage-16)))-4;
  assert(available/11>=24);
  for(let i=0;i<fields.length;i++){
   for(const shift of [-.49,0,.49]){
    const x=37+available*(i+.5+shift)/fields.length;
    assert.equal(railIndex(x,37,available,fields.length),i);
   }
  }
  console.log(`${stage}px: ${min}…${max} all11 ticks, ${(available/11).toFixed(1)}px tick columns, ≥44px continuous rail height`);
 }
}
assert(!numberLineLayout(fieldList(0,20)).compact);
assert(numberLineLayout(fieldList(0,20)).minRem>=68);
assert(!numberLineLayout(fieldList(1000,1010)).compact);
const signal=v=>Object.assign(()=>v,{set:x=>{v=x;}});
const fields=fieldList(10,20),state=Object.create(NumberLine.prototype);
let selected=null,stopped=0,landed=0;
Object.assign(state,{fields:()=>fields,cursor:signal(null),cursorIndex:()=>fields.findIndex(f=>f.value===state.cursor()),railDragging:signal(false),railScroll:{stop:()=>stopped++},landMarker:()=>{landed++;selected=state.cursor();}});
const width=280,left=50,rect={left,right:left+width,top:100,bottom:150,width,height:50};
state.railPointer={id:1,source:{getBoundingClientRect:()=>rect,hasPointerCapture:()=>false},threshold:12,original:null};
state.railUp({pointerId:1,clientX:left+width*4.5/11,clientY:120});
assert.equal(selected,14);assert.equal(landed,1);assert.equal(stopped,1);
state.railPointer={id:2,source:{getBoundingClientRect:()=>rect,hasPointerCapture:()=>false},threshold:12,original:14};
state.railUp({pointerId:2,clientX:left+width*8.5/11,clientY:400});
assert.equal(state.cursor(),14);assert.equal(landed,1);
const scroll={scrollWidth:300,clientWidth:300,scrollLeft:0,getBoundingClientRect:()=>({left:0})},rail={getBoundingClientRect:()=>({left:15,width:270})};
state.host={querySelector:q=>q.endsWith('scroll')?scroll:rail};state.cursorPercent=()=>95;
state.revealMarker();assert.equal(scroll.scrollLeft,0);
scroll.scrollWidth=700;rail.getBoundingClientRect=()=>({left:15,width:600});state.revealMarker();assert.equal(scroll.scrollLeft,313);
const tpl=fs.readFileSync(path.join(root,'features/events/number-line/number-line.html'),'utf8');
assert(tpl.includes('layout().minRem'));assert(!tpl.includes('fields().length * 3.1'));assert(tpl.includes('minmax(0, 1fr)'));
const css=postcss.parse(sass.compile(path.join(root,'features/events/number-line/number-line.scss')).css);
const rules=(selector)=>{const props={};css.walkRules(r=>{if(r.selector===selector)r.walkDecls(d=>props[d.prop]=d.value)});return props;};
assert.equal(rules('.number-line__scroll.compact')['overflow-x'],'hidden');
assert.equal(rules('.number-line__scroll.compact .number-line__field')['min-inline-size'],'0');
assert.equal(rules('.number-line__scroll.compact .number-line__rail')['min-block-size'],'44px');
console.log('PASS actual compact range layout, exact all tick hit geometry, actual pointer landing/cancel and keyboard scroll reveal; long ranges retain purposeful scroll.');
