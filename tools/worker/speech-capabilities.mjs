import { join } from 'node:path';

// Offline, read-only package/cache discovery. Claim only exact voices that have
// all required local model files. Missing or unverified variants remain queued.
export async function speechCapabilities(run, tools) {
  try { await run('ffmpeg', ['-version'], {timeout: 5000, windowsHide: true}); }
  catch { return {voices: [], models: []}; }
  const route = async (engine, env) => {
    try {
      const result = await run(join(tools, env, 'Scripts/python.exe'), [join(tools,'check_local.py'),engine],
        {timeout: 10000,windowsHide:true,env:{...process.env,HF_HUB_OFFLINE:'1',TRANSFORMERS_OFFLINE:'1',PYTHONIOENCODING:'utf-8'}});
      const values = JSON.parse(String(result.stdout).trim().split(/\r?\n/).at(-1));
      return Array.isArray(values) ? values.filter(name=>typeof name==='string' && /^[a-zA-Z0-9_]{1,32}$/.test(name)) : [];
    } catch { return []; }
  };
  const [orpheus,kokoro,martin] = await Promise.all([
    route('orpheus','.venv-orpheus'),route('kokoro','.venv-kokoro'),route('http','.venv-orpheus'),
  ]);
  return {voices:[...new Set([...orpheus,...kokoro,...martin])].slice(0,80),
    models:[...(orpheus.length?['Orpheus']:[]),...(kokoro.length||martin.length?['Kokoro']:[])]};
}
