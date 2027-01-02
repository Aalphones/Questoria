// Actual shared QuestionStrip and gesture validator; deterministic effect/audio
// doubles to test lifecycle, not a physical or production gameplay test.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const esbuild=require('../../frontend/node_modules/esbuild');
const root=path.resolve(__dirname,'../../frontend/src/app');
const stubs={core:`export const ChangeDetectionStrategy={OnPush:0};export const Component=()=>t=>t;export const InjectionToken=class{};export const signal=v=>{const f=()=>v;f.set=x=>v=x;return f};export const input=Object.assign(signal,{required:()=>signal(undefined)});export const computed=f=>f;export const viewChild=()=>signal(undefined);export const output=()=>({emit(){}});export const inject=t=>globalThis.__instructionProviders.get(t);export const untracked=f=>f();export const effect=f=>globalThis.__instructionEffects.push(f);`,narration:`export class NarrationService{}`,button:`export class ReadAloudButton{}`,task:`export const MISS_NOTICE='miss'`};
(async()=>{const built=(await esbuild.build({stdin:{contents:`export {QuestionStrip} from './ui/question-strip/question-strip';export {NarrationService} from './services/narration.service';export {isGestureConfig} from './features/events/gesture/gesture.types';export {questionAudioUrlOf} from './features/events/question-audio';`,resolveDir:root,loader:'ts'},bundle:true,format:'cjs',platform:'node',write:false,plugins:[{name:'effects',setup(b){b.onResolve({filter:/^@angular\/core$|\/narration\.service$|\/read-aloud-button$|\/task-card\.types$/},a=>({path:a.path==='@angular/core'?'core':a.path.endsWith('narration.service')?'narration':a.path.endsWith('task-card.types')?'task':'button',namespace:'test'}));b.onLoad({filter:/.*/,namespace:'test'},a=>({contents:stubs[a.path],loader:'ts'}));}}]})).outputFiles[0].text;
const mod={exports:{}};new Function('module','exports',built)(mod,mod.exports);const m=mod.exports;
const label='Zeichne den Lichtbogen nach.',url='world/voice.mp3',calls=[],state={sound:true,auto:true,line:null,stops:0};
const n={spokenEverything:()=>false,canSpeak:(t,u)=>!!(t||u),autoSpeaks:()=>state.auto&&state.sound,spokenLine:()=>state.line,speak(t,u){calls.push([t,u]);state.line={text:t,audioUrl:u}},stop(){state.stops++;state.line=null;}};
globalThis.__instructionProviders=new Map([[m.NarrationService,n]]);globalThis.__instructionEffects=[];
const strip=new m.QuestionStrip();assert.equal(globalThis.__instructionEffects.length,1);const run=globalThis.__instructionEffects[0];let cleanup;
strip.question.set(label);strip.audioUrl.set(url);strip.autoNarrate.set(true);run(f=>cleanup=f);assert.deepEqual(calls,[[label,url]]);
strip.instructionButton.set({toggle(){n.speak(strip.question(),strip.audioUrl());}});strip.replayInstruction();assert.deepEqual(calls.at(-1),[label,url]);
cleanup();assert.equal(state.stops,1);assert.equal(state.line,null);
state.auto=false;run(f=>cleanup=f);assert.equal(calls.length,2);strip.replayInstruction();assert.equal(calls.length,3);cleanup();
state.auto=true;state.sound=false;run(f=>cleanup=f);assert.equal(calls.length,3);cleanup();
state.sound=true;strip.audioUrl.set(undefined);run(f=>cleanup=f);assert.deepEqual(calls.at(-1),[label,undefined]);state.line={text:'Other scene',audioUrl:'other.mp3'};cleanup();assert.equal(state.line.text,'Other scene');
strip.externalInstructionReplay.set(true);let registered=false;run(()=>registered=true);assert.equal(registered,false);assert.equal(calls.length,4);
const gesture={id:'light',label,path:[[.1,.8],[.5,.1],[.9,.8]],effect:{kind:'light'},sound:'gate_right'};assert(m.isGestureConfig(gesture));assert(m.isGestureConfig({...gesture,question_audio_path:'voice.mp3'}));assert(!m.isGestureConfig({...gesture,question_audio_path:4}));assert(!m.isGestureConfig({...gesture,question_audio_path:' '}));
assert.equal(m.questionAudioUrlOf({assetUrl:(_c,id)=>'world/'+id},{},'voice.mp3'),url);assert.equal(m.questionAudioUrlOf({}, {},undefined),undefined);
const source=f=>fs.readFileSync(path.join(root,f),'utf8');assert(source('features/events/gesture/gesture.ts').includes('[instructionAudioUrl]="instructionAudio()"'));assert(source('features/events/gesture/gesture-trace.html').includes('[audioUrl]="instructionAudioUrl()" [autoNarrate]="autoNarrate()"'));
assert(source('features/events/image-search/image-search.html').includes('[audioUrl]="questionAudioUrl()"'));assert(source('features/events/image-search/image-search.ts').includes('this.instruction()?.replayInstruction()'));
assert(source('features/events/assembly/assembly.html').includes('[questionAudioUrl]="questionAudio()"'));assert(source('features/events/trace-path/trace-story.html').includes('[questionAudioUrl]="questionAudio()"'));assert(!source('features/events/trace-path/trace-story.html').includes('questionVisible]="false"'));
assert(source('features/events/semantic-path/semantic-path.html').includes('(instructionReplayRequested)="hearInstruction()"'));assert(source('features/events/semantic-path/semantic-path.html').includes('Laute noch einmal anhören'));
console.log('PASS gesture real config guard and shared instruction autoplay, replay, mute/read opt-out, TTS fallback, scoped cleanup, external owner, image-search/puzzle/trace/phoneme bindings.');

})().catch(err=>{console.error(err);process.exitCode=1;});
