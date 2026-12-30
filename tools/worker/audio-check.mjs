/** Local, read-only dependency check. No MCP login, claim, generation, or queue change. */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { audioCapabilities } from './audio.mjs';
const comfy = async path => {
  const response = await fetch('http://127.0.0.1:8188/' + path, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('ComfyUI ' + response.status);
  return response;
};
const result = await audioCapabilities(comfy, promisify(execFile));
console.log(JSON.stringify(Object.fromEntries(['music', 'sfx'].map(type => [
  type, result.available[type] ? 'available' : result.issues[type] ?? 'disabled',
])), null, 2));
