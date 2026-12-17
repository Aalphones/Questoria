import { createHash, randomBytes } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const issuer = process.env.QUESTORIA_ISSUER ?? 'http://localhost:8000';
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$|^https:\/\/questoria\.info$/.test(issuer)) {
  throw new Error('Ungültiger QUESTORIA_ISSUER');
}
const resource = issuer + '/mcp';
const redirect = 'http://127.0.0.1:8765/callback';
const scopes = ['content:read', 'assets:write', 'jobs:work'];
const file = join(import.meta.dirname, '.tokens.json');

async function oauth(path, body) {
  const response = await fetch(issuer + '/oauth/' + path, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: body instanceof URLSearchParams ? {} : { 'Content-Type': 'application/json' },
    body: body instanceof URLSearchParams ? body : JSON.stringify(body),
  });
  if (!response.ok) throw new Error('OAuth ' + response.status);
  return response.json();
}

async function exchange(client_id, fields) {
  const token = await oauth('token', new URLSearchParams({ client_id, resource, ...fields }));
  if (!token.access_token || !token.refresh_token || !scopes.every(s => token.scope.split(' ').includes(s))) {
    throw new Error('Freigaben fehlen');
  }
  const saved = { issuer, client_id, ...token, expires: Date.now() + token.expires_in * 1000 };
  await writeFile(file + '.new', JSON.stringify(saved), { mode: 0o600 });
  await rename(file + '.new', file);
  return saved;
}

async function login() {
  const state = randomBytes(32).toString('hex');
  const verifier = randomBytes(48).toString('base64url');
  const { client_id } = await oauth('register', {
    client_name: 'Questoria Desktop-Worker', redirect_uris: [redirect], token_endpoint_auth_method: 'none',
  });
  const params = new URLSearchParams({
    client_id, redirect_uri: redirect, state, resource, response_type: 'code',
    scope: [...scopes, 'offline_access'].join(' '), code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  });
  const server = createServer((request, response) => {
    const params = new URLSearchParams(request.url.slice(request.url.indexOf('?') + 1));
    if (request.method !== 'GET' || request.url.split('?')[0] !== '/callback' || params.get('state') !== state) {
      response.writeHead(400).end();
      return;
    }
    response.writeHead(200, { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
      .end('Zurueck zum Worker wechseln. Dieses Fenster kann geschlossen werden.');
    server.emit('callback', params.get('code'));
  });
  try {
    server.listen(8765, '127.0.0.1');
    await once(server, 'listening');
    console.log('[1/2] Im Browser öffnen und alle vier Rechte erlauben: ' + issuer + '/oauth/authorize?' + params);
    const [code] = await once(server, 'callback', { signal: AbortSignal.timeout(600000) });
    if (!code) throw new Error('Anmeldung abgelehnt');
    return await exchange(client_id, { grant_type: 'authorization_code', redirect_uri: redirect, code, code_verifier: verifier });
  } finally {
    server.close();
  }
}

export async function connect() {
  let token;
  try {
    token = JSON.parse(await readFile(file, 'utf8'));
    if (token.issuer !== issuer) throw new Error('Anderer Aussteller');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    token = await login();
  }
  let refresh;
  async function authorizedFetch(url, options) {
    if (String(url) !== resource) throw new Error('Falscher MCP-Endpunkt');
    if (Date.now() >= token.expires - 60000) {
      refresh ??= exchange(token.client_id, { grant_type: 'refresh_token', refresh_token: token.refresh_token })
        .finally(() => { refresh = undefined; });
      token = await refresh;
    }
    const headers = new Headers(options.headers);
    headers.set('Authorization', 'Bearer ' + token.access_token);
    return fetch(url, { ...options, headers, redirect: 'error' });
  }
  const client = new Client({ name: 'questoria-worker', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(resource), { fetch: authorizedFetch }));
  console.log('[2/2] MCP verbunden mit ' + issuer);
  return async (name, args) => {
    const response = await client.callTool({ name, arguments: args });
    const data = response.structuredContent;
    if (response.isError || !data?.ok) throw new ToolError(data?.code);
    return data;
  };
}

export class ToolError extends Error {}

export async function put(url, bytes, mime) {
  const target = new URL(url);
  if (target.origin !== issuer || !target.pathname.startsWith('/upload/')) throw new Error('Uploadziel ungültig');
  const response = await fetch(target, {
    method: 'PUT', body: bytes, headers: { 'Content-Type': mime }, redirect: 'error', signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error('Upload fehlgeschlagen');
}
