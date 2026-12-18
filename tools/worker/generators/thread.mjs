import { parentPort, workerData } from 'node:worker_threads';
import { build } from './building-modular.mjs';

const bytes = await build(workerData.params, workerData.textures);
parentPort.postMessage(bytes, [bytes.buffer]);
