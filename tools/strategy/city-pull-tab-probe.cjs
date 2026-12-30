const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({entryPoints:[path.join(__dirname,'../../frontend/src/app/ui/pull-tab/pull-tab.ts')],bundle:true,write:false,platform:'node',format:'cjs'});
const m={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(require,m,m.exports);
const {deliberatePull,pullDirectionFor}=m.exports;
for(const [edge,dx,dy] of [['top',0,40],['bottom',0,-40],['left',40,0],['right',-40,0]]){
 assert(deliberatePull(pullDirectionFor(edge,false),dx,dy));
 assert(deliberatePull(pullDirectionFor(edge,true),-dx,-dy));
 assert(!deliberatePull(pullDirectionFor(edge,false),-dx,-dy));
}
assert(!deliberatePull('up',35,-32));assert(!deliberatePull('down',0,10));
const base=path.join(__dirname,'../../frontend/src/app/features');
const city=fs.readFileSync(path.join(base,'city/city.html'),'utf8'),footer=fs.readFileSync(path.join(base,'city/city-footer/city-footer.html'),'utf8'),strategy=fs.readFileSync(path.join(base,'events/strategy/strategy.html'),'utf8');
assert(city.includes("pullDirectionFor('top',toolsOpen())"));assert(city.includes('pullDirectionFor(buildEdge(),true)'));
assert(city.includes('pullDirectionFor(detailEdge(),detailsOpen())'));assert(footer.includes('[qstPullTab]="buildPull()"'));
assert(strategy.includes("pullDirectionFor('top',shellToolsOpen())"));assert(strategy.includes("pullDirectionFor('right',shellDrawerOpen())"));
assert(!footer.includes('isViewOpen'));assert(city.includes('collectableCount()'));
const css=fs.readFileSync(path.join(base,'city/city.scss'),'utf8');
assert(css.includes('pointer-events:none'));assert(css.includes('@media(orientation:landscape)'));assert(css.includes('env(safe-area-inset-bottom)'));
console.log('PASS same pull directions for desktop/phone edges, reverse/cross-axis rejection, city and strategy use the shared handle, responsive safe-area CSS and one options shell.');
