import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, rm, symlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { recoverDiagnostic } from './diagnostic.mjs';

const temp = await mkdtemp(join(tmpdir(), 'questoria-diagnostic-probe-'));
const root = join(temp, 'alpha-qa');
const id = 'a'.repeat(32), lease = 'b'.repeat(32);
const dir = join(root, `job-${id}-image`), file = join(dir, 'raw.png');
const uint = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
function crc32(data) {
  let crc = ~0;
  for (const byte of data) {
    crc ^= byte;
    for (let b = 0; b < 8; b++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (~crc) >>> 0;
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([uint(data.length), body, uint(crc32(body))]);
}
const pixels = randomBytes(512 * (512 * 3 + 1));
for (let offset = 0; offset < pixels.length; offset += 1537) pixels[offset] = 0;
const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', Buffer.concat([uint(512), uint(512), Buffer.from([8, 2, 0, 0, 0])])), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
let calls;
let data;
function fake(job = id) {
  calls = [];
  data = Buffer.alloc(0);
  return async (name, args) => {
    calls.push({ name, args });
    if (name === 'claim_job_diagnostic') return { job_id: job, lease_token: lease };
    assert.equal(name, 'append_job_diagnostic');
    assert.equal(args.job_id, job);
    assert.equal(args.lease_token, lease);
    if (args.unavailable) return { status: 'unavailable' };
    assert.equal(args.offset, data.length);
    assert.equal(args.sha256, createHash('sha256').update(png).digest('hex'));
    assert.equal(args.total_bytes, png.length);
    assert.ok(JSON.stringify({ jsonrpc: '2.0', method: 'tools/call', params: { name, arguments: args }, id: 8 }).length < 524288);
    data = Buffer.concat([data, Buffer.from(args.content_base64, 'base64')]);
    return { status: data.length === png.length ? 'ready' : 'claimed', bytes: data.length };
  };
}
try {
  await mkdir(dir, { recursive: true });
  await writeFile(file, png);
  await recoverDiagnostic(fake(), root);
  assert.deepEqual(data, png);
  assert.ok(calls.length > 3);
  await recoverDiagnostic(fake(null), root);
  assert.equal(calls.length, 1);
  await assert.rejects(() => recoverDiagnostic(fake('../private'), root));
  assert.equal(calls.length, 1);
  await utimes(file, new Date(0), new Date(0));
  await recoverDiagnostic(fake(), root);
  assert.equal(calls.at(-1).args.unavailable, true);
  await rm(file);
  await recoverDiagnostic(fake(), root);
  assert.equal(calls.at(-1).args.unavailable, true);
  await writeFile(file, Buffer.alloc(8 * 1024 * 1024 + 1));
  await recoverDiagnostic(fake(), root);
  assert.equal(calls.at(-1).args.unavailable, true);
  await rm(file);
  await writeFile(file, Buffer.from('not PNG'));
  await recoverDiagnostic(fake(), root);
  assert.equal(calls.at(-1).args.unavailable, true);
  if (process.platform !== 'win32') {
    await rm(file);
    await writeFile(join(temp, 'private.png'), png);
    await symlink(join(temp, 'private.png'), file);
    await recoverDiagnostic(fake(), root);
    assert.equal(calls.at(-1).args.unavailable, true);
    await rm(root, { recursive: true });
    await mkdir(join(temp, 'other', `job-${id}-image`), { recursive: true });
    await writeFile(join(temp, 'other', `job-${id}-image`, 'raw.png'), png);
    await symlink(join(temp, 'other'), root);
    await recoverDiagnostic(fake(), root);
    assert.equal(calls.at(-1).args.unavailable, true);
  }
  console.log('Diagnostic probe: exact chunk bytes, SHA, request size, empty queue, invalid claim, old/missing/oversized/non-PNG and symlink rejection OK');
} finally {
  await rm(temp, { recursive: true, force: true });
}
