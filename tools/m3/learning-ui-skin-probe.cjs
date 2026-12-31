const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const result=esbuild.buildSync({stdin:{contents:"export * from './ui/learning-skin/learning-skin';export * from './features/events/number-line/number-line.types';export * from './features/events/text-input/text-input.types';export * from './features/events/math-workbench/math-workbench.types';",resolveDir:path.join(__dirname,'../../frontend/src/app'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs'});
const mod={exports:{}};new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);const m=mod.exports;
const resolve=id=>'/authorized/world/'+id;
assert.equal(m.frameImage(undefined,resolve),null);assert.equal(m.keycapImage(undefined,'1',0,resolve),null);assert.equal(m.skinInk(undefined),'theme');
assert.match(m.frameImage({preset:'wood'},resolve),/learning-wood-plank\.webp/);assert.match(m.keycapImage({preset:'wood'},'2',1,resolve),/learning-wood-keycap\.webp/);
const sea={frame_asset_id:'shell-frame.webp',ink:'light',keycaps:[{sprite_asset_id:'shell-a.webp'},{sprite_asset_id:'shell-b.webp'},{sprite_asset_id:'shell-seven.webp',key:'7'}]};
assert(m.validLearningSkin(sea,true));assert.match(m.frameImage(sea,resolve),/authorized\/world\/shell-frame/);
assert.match(m.keycapImage(sea,'7',4,resolve),/shell-seven/);assert.match(m.keycapImage(sea,'1',0,resolve),/shell-a/);assert.match(m.keycapImage(sea,'2',1,resolve),/shell-b/);assert.match(m.keycapImage(sea,'3',2,resolve),/shell-a/);
assert(!m.validLearningSkin({frame_asset_id:'https://outside.test/a.png'}));assert(!m.validLearningSkin({frame_asset_id:'../a.png'}));assert(!m.validLearningSkin({frame_asset_id:'a.svg'}));assert(!m.validLearningSkin({...sea,keycaps:[{sprite_asset_id:'a.webp',key:'1'},{sprite_asset_id:'b.webp',key:'1'}]},true));
assert(!m.validLearningSkin(sea,false));
assert(m.isNumberLineConfig({question:'Wo liegt die 4?',min:0,max:10,target:4,ui_skin:{preset:'wood'}}));
assert.deepEqual(m.fieldValues({min:0,max:10,step:2}),[0,2,4,6,8,10]);
assert(m.isTextInputConfig({question:'Zahl',input_type:'number',accepted_answers:['7'],ui_skin:sea}));
assert(m.matchesAcceptedAnswer(' 7 ',{accepted_answers:['7']}));
assert(m.isInstrumentConfig({question:'Messen',instrument:'ruler',min:0,max:10,initial:0,increment:1,target_value:5,ui_skin:{preset:'wood'}}));
assert(!m.isInstrumentConfig({question:'Uhr',instrument:'clock',min:0,max:10,initial:0,increment:1,target_value:5,ui_skin:{preset:'wood'}}));
for(const file of ['learning-wood-plank.webp','learning-wood-keycap.webp'])assert(fs.statSync(path.join(__dirname,'../../frontend/public/deco',file)).size>5000);
console.log('PASS default theme not wood, reusable named preset, alternate and keyed custom sprites, invalid media and duplicate mappings rejected, dynamic values and existing input/scale rules unchanged.');

const baseClock={question:'Uhrzeit',instrument:'clock',min:0,max:1439,initial:0,increment:1,target_value:195};
const clock={...baseClock,ui_skin:{frame_asset_id:'8607fa1465273990d2082680b5c6c57c.png',ink:'dark'},instrument_window:{x:72/512,y:72/512,w:368/512,h:368/512,aspect:1}};
assert(m.isInstrumentConfig(baseClock));assert(m.isInstrumentConfig(clock));
assert(!m.isInstrumentConfig({...clock,ui_skin:undefined}));assert(!m.isInstrumentConfig({...clock,instrument_window:{...clock.instrument_window,h:.5}}));
assert(!m.isInstrumentConfig({...clock,instrument_window:{...clock.instrument_window,x:.5}}));
assert(!m.isInstrumentConfig({...clock,instrument:'balance'}));
for(const size of [112,280,512,760]){
  const {x,y,w,h}=clock.instrument_window;
  const rect={left:10+x*size,top:25+y*size,width:w*size,height:h*size};
  const fromDial=(x,y)=>m.clockPoint(rect,rect.left+rect.width/2+x*rect.width/200,rect.top+rect.height/2+y*rect.height/200);
  for(const [x,y] of [[0,0],[0,-67],[47,0],[0,94],[-94,0]]){const p=fromDial(x,y);assert(Math.abs(p.x-x)<1e-8&&Math.abs(p.y-y)<1e-8);}
  for(let minute=0;minute<60;minute++){const theta=minute*Math.PI/30,p=fromDial(67*Math.sin(theta),-67*Math.cos(theta));const result=Math.round(((Math.atan2(p.x,-p.y)+2*Math.PI)%(2*Math.PI))/Math.PI*30)%60;assert.equal(result,minute);}
}
assert.equal(m.clockDragMinute(179,59,0,0,1439),180);assert.equal(m.clockDragMinute(180,0,59,0,1439),179);
console.log('PASS registered real clock face, circular geometry, no-art legacy, 4 display sizes × 60 minute angles, exact hand hit points and wrap.');
