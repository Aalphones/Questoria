import { join } from 'node:path';

const legacyMale = new Set('Jakob Anton Julian Jan Alexander Emil Ben Elias Felix Jonas Noah Maximilian'.split(' '));
const legacyFemale = new Set('Sophie Marie Mia Maria Sophia Lina Lea'.split(' '));
export const PHONEME_PROMPTS=Object.freeze({m:'Mmmmmm','a-long':'Aaaaaaa','o-long':'Ooooooo',sch:'Schhhhh',n:'Nnnnnn',l:'Llllll',f:'Ffffff',s:'Ssssss'});
export function speechRoute(input) {
  if(input.speech_mode!==undefined||input.phoneme_id!==undefined||input.role==='phoneme_candidate'){
    if(input.speech_mode!=='phoneme'||input.role!=='phoneme_candidate'||input.voice!=='qwen_serena'||input.engine!=='qwen3'||!Object.hasOwn(PHONEME_PROMPTS,input.phoneme_id)||PHONEME_PROMPTS[input.phoneme_id]!==input.prompt)return null;
    return {engine:'qwen3',voice:'qwen_serena',env:'.venv-qwen3',model:'Qwen3-TTS',phoneme:true};
  }
  let {engine,voice}=input;
  if(engine==='orpheus') {
    if(legacyMale.has(voice)) { engine='piper';voice='piper_thorsten'; }
    else if(legacyFemale.has(voice)) { engine='qwen3';voice='qwen_serena'; }
    else return null;
  }
  if(engine==='qwen3' && voice==='qwen_serena') return {engine,voice,env:'.venv-qwen3',model:'Qwen3-TTS'};
  if(engine==='piper' && ['piper_thorsten','piper_kerstin'].includes(voice)) return {engine,voice,env:'.venv-piper',model:'Piper'};
  if(engine==='kokoro') return {engine,voice,env:'.venv-kokoro',model:'Kokoro'};
  return null;
}
export function speechPython(tools,env) {
  return process.platform==='win32' ? join(tools,env,'Scripts/python.exe') : join(tools,env,'bin/python');
}
