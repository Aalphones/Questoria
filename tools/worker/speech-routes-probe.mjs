import assert from 'node:assert/strict';
import { speechRoute } from './speech-routes.mjs';
import { speechCapabilities } from './speech-capabilities.mjs';
assert.equal(speechRoute({engine:'orpheus',voice:'Sophie'}).voice,'qwen_serena');
assert.equal(speechRoute({engine:'orpheus',voice:'Jakob'}).voice,'piper_thorsten');
assert.equal(speechRoute({engine:'orpheus',voice:'unknown'}),null);
assert.equal(speechRoute({engine:'qwen3',voice:'qwen_serena'}).env,'.venv-qwen3');
assert.equal(speechRoute({engine:'piper',voice:'piper_kerstin'}).env,'.venv-piper');
const routes = [];
const run = async (exe,args) => {
  if(exe==='ffmpeg') return {};
  routes.push([exe,args[1]]);
  if(args[1]==='qwen3') return {stdout:'["qwen_serena"]'};
  if(args[1]==='piper') return {stdout:'["piper_thorsten"]'};
  throw Error('missing');
};
assert.deepEqual(await speechCapabilities(run,'/tools'),{voices:['qwen_serena','piper_thorsten'],models:['Qwen3-TTS','Piper']});
assert(routes.every(([exe,route])=>!exe.includes('orpheus')&&route!=='orpheus'));
console.log('Speech routes and offline availability: OK');
