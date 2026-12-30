import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { speechCapabilities } from './speech-capabilities.mjs';
console.log(JSON.stringify(await speechCapabilities(promisify(execFile),
  resolve(import.meta.dirname,'../../data/_authoring/voice-tools')),null,2));
