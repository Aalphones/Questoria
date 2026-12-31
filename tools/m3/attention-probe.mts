import assert from 'node:assert/strict';
import {advanceAttentionClock,canonicalSignal,presentedSignal,expected,canSelect,isAttentionConfig,DEFAULT_WAIT_MS,type AttentionConfig,type AttentionRound,type AttentionClock} from '../../frontend/src/app/features/events/attention/attention.rules.ts';
// Representative exact stop/go sequence; media IDs immaterial to pure rule test.
const c:AttentionConfig={mode:'go_no_go',question:'Steuere die Landung: Bei Stopp warten, beim grünen Signal tippen.',rounds:[{instruction:'Warte beim Schild!',items:[{id:'stopp',label:'Stopp',image:'0f8747ebb97c5f4ecf9d560e1197b59d.svg',tags:['stopp']}],tags:['los'],wait_ms:900},{instruction:'Tippe auf das Lichtwesen!',items:[{id:'los',label:'Los',image:'b4da3e3ded6ed54b7f5b54a271347cbc.svg',tags:['los']}],tags:['los']},{instruction:'Noch einmal warten!',items:[{id:'stopp2',label:'Stopp',image:'0f8747ebb97c5f4ecf9d560e1197b59d.svg',tags:['stopp']}],tags:['los'],wait_ms:900},{instruction:'Jetzt landen!',items:[{id:'los2',label:'Los',image:'b4da3e3ded6ed54b7f5b54a271347cbc.svg',tags:['los']}],tags:['los']}]};
assert(isAttentionConfig(c));assert.deepEqual(c.rounds.map(r=>canonicalSignal(c,r,r.items[0])),['stop','go','stop','go']);
const stop=c.rounds[0],go=c.rounds[1];assert.equal(expected(c,stop).length,0);assert(!canSelect(c,stop,[],'stopp'));assert(canSelect(c,go,[],'los'));
let clock:AttentionClock={elapsed:0,dwell:0};function tick(r:AttentionRound,ms:number,active=true,held=false,slow=false,all=false){const output=advanceAttentionClock(c,r,clock,ms,active,all,held,slow);clock=output.clock;return output.withheld;}
for(let i=0;i<8;i++)assert.equal(tick(stop,100),false);assert.equal(clock.dwell,800);const before=clock;assert(!tick(stop,100000,false));assert.deepEqual(clock,before); // shared pause, hidden page, narration, local gear
assert(!tick(stop,250,true,true));assert.equal(clock.dwell,800);assert(tick(stop,100));assert.equal(clock.dwell,900);
clock={elapsed:0,dwell:0};for(let i=0;i<50;i++)assert(!tick(go,250));assert.equal(clock.dwell,0); // unlimited go time
clock={elapsed:0,dwell:0};assert(!tick(stop,250));assert(!tick(stop,250));clock={...clock,dwell:0}; // wrong tap resets only no-go dwell, not the trial
for(let i=0;i<8;i++)assert(!tick(stop,100));assert(tick(stop,100));
const delayed={...stop,wait_ms:undefined,items:[{...stop.items[0],spawn_ms:500}]};clock={elapsed:0,dwell:0};assert(!tick(delayed,250));assert(!tick(delayed,250));assert.equal(clock.dwell,0);for(let i=0;i<3;i++)assert(!tick(delayed,250));assert(tick(delayed,250));assert.equal(clock.dwell,DEFAULT_WAIT_MS);
clock={elapsed:0,dwell:0};for(let i=0;i<7;i++)assert(!tick(stop,250,true,false,true));assert(tick(stop,50,true,false,true));assert.equal(clock.dwell,900);
const generic={...stop,items:[{id:'shield',label:'Schild',tags:['object'],image:'shield.svg'}]};assert.equal(canonicalSignal(c,generic,generic.items[0]),null);const reverse={...stop,tags:['stopp']};assert.equal(canonicalSignal(c,reverse,reverse.items[0]),null);
console.log('PASS exact 4-round live signals, 900ms auto-withhold, pause/hidden/narration/settings hold, held pointer prevents early success, wrong tap restarts dwell, delayed spawn+1000ms default, slow and unlimited GO response; generic and conflicting labels not answer-coloured.');

const awake={...go.items[0],image:'lightling-awake.png'},sleep={...stop.items[0],image:'lightling-asleep.webp'};
assert.equal(presentedSignal(c,go,awake),null);assert.equal(presentedSignal(c,stop,sleep),null);
assert.equal(presentedSignal(c,go,go.items[0]),'go');assert.equal(presentedSignal(c,stop,stop.items[0]),'stop');
assert(canSelect(c,{...go,items:[awake]},[],awake.id));assert(!canSelect(c,{...stop,items:[sleep]},[],sleep.id));
console.log('PASS actual authored image takes presentation precedence; canonical legacy signal and stop/go response rules unchanged.');
