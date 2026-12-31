import { join } from 'node:path';
import { speechPython } from './speech-routes.mjs';

// Offline, read-only package/cache discovery. Claim only exact voices that have
// all required local model files. Missing or unverified variants remain queued.
export async function speechCapabilities(run, tools) {
  try { await run('ffmpeg', ['-version'], {timeout: 5000, windowsHide: true}); }
  catch { return {voices: [], models: []}; }
  const route = async (engine, env) => {
    try {
      const result = await run(speechPython(tools,env), [join(tools,'check_local.py'),engine],
        {timeout: 10000,windowsHide:true,env:{...process.env,HF_HUB_OFFLINE:'1',TRANSFORMERS_OFFLINE:'1',PYTHONIOENCODING:'utf-8'}});
      const values = JSON.parse(String(result.stdout).trim().split(/\r?\n/).at(-1));
      return Array.isArray(values) ? values.filter(name=>typeof name==='string' && /^[a-zA-Z0-9_]{1,32}$/.test(name)) : [];
    } catch { return []; }
  };
  const [qwen,piper,kokoro,martin] = await Promise.all([
    route('qwen3','.venv-qwen3'),route('piper','.venv-piper'),
    route('kokoro','.venv-kokoro'),route('http','.venv-kokoro'),
  ]);
  return {voices:[...new Set([...qwen,...piper,...kokoro,...martin])].slice(0,80),
    models:[...(qwen.length?['Qwen3-TTS']:[]),...(piper.length?['Piper']:[]),...(kokoro.length||martin.length?['Kokoro']:[])]};
}
