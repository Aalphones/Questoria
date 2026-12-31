import { constants } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { createHash } from 'node:crypto';

const limit = 8 * 1024 * 1024;
const chunkSize = 360 * 1024;
const maxAge = 7 * 86400000;
const idPattern = /^[a-f0-9]{32}$/;
const signature = Buffer.from('89504e470d0a1a0a', 'hex');
const end = Buffer.from('0000000049454e44ae426082', 'hex');

async function retainedRaw(qaRoot, id) {
  const root = resolve(qaRoot);
  const dir = join(root, `job-${id}-image`);
  const path = join(dir, 'raw.png');
  for (const folder of [dirname(root), root, dir]) {
    const info = await lstat(folder);
    if (!info.isDirectory() || info.isSymbolicLink()) throw Error('diagnostic directory');
  }
  const actual = await realpath(path);
  if (process.platform === 'win32' ? actual.toLowerCase() !== path.toLowerCase() : actual !== path) throw Error('diagnostic path');
  const before = await lstat(path);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size < 33 || before.size > limit
    || Date.now() - before.mtimeMs > maxAge || before.mtimeMs > Date.now() + 60000) throw Error('diagnostic file');
  const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const info = await file.stat();
    if (!info.isFile() || info.ino !== before.ino || info.dev !== before.dev || info.size !== before.size
      || info.mtimeMs !== before.mtimeMs) throw Error('diagnostic changed');
    const data = Buffer.alloc(info.size);
    let received = 0;
    while (received < data.length) {
      const { bytesRead } = await file.read(data, received, data.length - received, received);
      if (!bytesRead) throw Error('diagnostic incomplete');
      received += bytesRead;
    }
    const after = await file.stat();
    if (after.size !== info.size || after.mtimeMs !== info.mtimeMs || !data.subarray(0, 8).equals(signature)
      || !data.subarray(12, 16).equals(Buffer.from('IHDR')) || !data.subarray(-12).equals(end)
      || data.readUInt32BE(16) < 1 || data.readUInt32BE(20) < 1
      || data.readUInt32BE(16) * data.readUInt32BE(20) > 2000000) throw Error('diagnostic image');
    return data;
  } finally {
    await file.close();
  }
}

/** No ComfyUI calls, no media claims and no other local path is reachable. */
export async function recoverDiagnostic(call, qaRoot) {
  const claim = await call('claim_job_diagnostic', {});
  if (!claim.job_id) return;
  const { job_id, lease_token } = claim;
  if (typeof job_id !== 'string' || typeof lease_token !== 'string' || !idPattern.test(job_id) || !idPattern.test(lease_token)) throw Error('invalid diagnostic claim');
  let raw;
  try {
    raw = await retainedRaw(qaRoot, job_id);
  } catch {
    await call('append_job_diagnostic', { job_id, lease_token, unavailable: true });
    return;
  }
  const sha256 = createHash('sha256').update(raw).digest('hex');
  for (let offset = 0; offset < raw.length; offset += chunkSize) {
    const chunk = raw.subarray(offset, offset + chunkSize);
    const result = await call('append_job_diagnostic', { job_id, lease_token, offset, total_bytes: raw.length, sha256, content_base64: chunk.toString('base64') });
    if (offset + chunk.length < raw.length ? result.bytes !== offset + chunk.length : result.status !== 'ready') throw Error('diagnostic delivery failed');
  }
}
