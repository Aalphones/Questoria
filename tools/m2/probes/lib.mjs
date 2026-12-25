// Gemeinsame Bausteine der Server-Proben gegen questoria.info.
// Zugangsdaten kommen aus deploy.env (nie aus dem Repository), Tokens liegen im
// Zustandsordner, den der Aufruf mit --state <ordner> nennt (außerhalb des Repos).
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const sdk = (path) => import(pathToFileURL(join(root, 'frontend/node_modules/@modelcontextprotocol/sdk/dist/esm', path)).href);
const { Client } = await sdk('client/index.js');
const { StreamableHTTPClientTransport } = await sdk('client/streamableHttp.js');

export const BASE = 'https://questoria.info';
export const RESOURCE = `${BASE}/mcp`;
// Rechte der M2-Proben ohne Moderation, Konzepte und Leitfäden.
export const ALL_SCOPES = [
  'content:read', 'draft:write', 'assets:write', 'preview:read', 'release:submit', 'release:publish', 'release:rollback',
  'jobs:work', 'world:share', 'world:share:revoke', 'community:publish', 'contribution:create', 'contribution:submit',
  'contribution:review', 'contribution:merge', 'world:report',
];

export function env() {
  const text = readFileSync(join(root, 'deploy.env'), 'utf8');
  return Object.fromEntries(text.split(/\r?\n/).filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^'(.*)'$/, '$1')]));
}

export function stateDir() {
  const index = process.argv.indexOf('--state');
  if (index < 0 || !process.argv[index + 1]) {
    throw new Error('Zustandsordner außerhalb des Repositorys mit --state <ordner> angeben.');
  }
  const dir = resolve(process.argv[index + 1]);
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function loadState(dir) {
  const file = join(dir, 'probe-state.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

export function saveState(dir, state) {
  writeFileSync(join(dir, 'probe-state.json'), JSON.stringify(state, null, 2));
}

const b64url = (buffer) => buffer.toString('base64url');

async function form(url, fields, cookie) {
  return fetch(url, {
    method: 'POST', redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(cookie ? { Cookie: cookie } : {}) },
    body: new URLSearchParams(fields),
  });
}

const cookieOf = (response) => (response.headers.get('set-cookie') ?? '').split(';')[0];
const requestId = (html) => /name="request_id" value="([a-f0-9]{32})"/.exec(html)?.[1];

/**
 * OAuth-Anmeldung mit PKCE. Mit `credentials` füllt das Skript Login und Zustimmung selbst
 * aus. Die Zustimmung erteilt immer alle Rechte des Kontos; was nicht in `grant` steht, schaltet
 * das Skript danach im Profil ab. Ohne `credentials` wartet es auf den Browser.
 */
export async function oauthLogin({ clientName, scopes, credentials, grant, onUrl }) {
  const server = createServer();
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const redirect = `http://127.0.0.1:${server.address().port}/callback`;
  try {
    const registration = await fetch(`${BASE}/oauth/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_name: clientName, redirect_uris: [redirect], token_endpoint_auth_method: 'none' }),
    }).then((r) => r.json());
    const verifier = b64url(randomBytes(32));
    const state = b64url(randomBytes(16));
    const url = `${BASE}/oauth/authorize?` + new URLSearchParams({
      response_type: 'code', client_id: registration.client_id, redirect_uri: redirect,
      code_challenge: b64url(createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256',
      state, scope: (grant ?? scopes).join(' '), resource: RESOURCE,
    });
    let callback;
    if (credentials) {
      const first = await fetch(url, { redirect: 'manual' });
      const login = await form(`${BASE}/oauth/authorize`, {
        request_id: requestId(await first.text()), decision: 'login', ...credentials,
      }, cookieOf(first));
      const page = await login.text();
      if (login.status !== 200) throw new Error(`Anmeldung abgelehnt (HTTP ${login.status}): ${page.slice(0, 200)}`);
      const reviewed = /name="reviewed" value="([^"]+)"/.exec(page)?.[1];
      const offered = reviewed?.split(' ') ?? [];
      if ((grant ?? scopes).some((scope) => !offered.includes(scope))) {
        throw new Error('Angefragte Rechte fehlen auf der Zustimmungsseite.');
      }
      const allow = await form(`${BASE}/oauth/authorize`, {
        request_id: requestId(page), decision: 'allow', reviewed,
      }, cookieOf(login));
      callback = new URL(allow.headers.get('location'));
    } else {
      const arrived = new Promise((done) => server.on('request', (req, res) => {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Anmeldung angekommen. Das Fenster kann zu.');
        done(new URL(req.url, redirect));
      }));
      onUrl(url);
      callback = await arrived;
    }
    if (callback.searchParams.get('state') !== state || !callback.searchParams.get('code')) {
      throw new Error(`Rücksprung ohne Code: ${callback.searchParams.get('error') ?? 'state falsch'}`);
    }
    const token = await fetch(`${BASE}/oauth/token`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code', code: callback.searchParams.get('code'), redirect_uri: redirect,
        client_id: registration.client_id, code_verifier: verifier, resource: RESOURCE,
      }),
    }).then((r) => r.json());
    if (!token.access_token) throw new Error(`Token-Tausch fehlgeschlagen: ${JSON.stringify(token)}`);
    if (credentials && grant) {
      await disableOthers(credentials, clientName, token.scope.split(' ').filter((scope) => !grant.includes(scope)));
    }
    return { client_id: registration.client_id, ...token, expires_at: Date.now() + token.expires_in * 1000 };
  } finally {
    server.close();
  }
}

/** Schaltet Rechte der jüngsten Verbindung mit diesem Namen unter „Verbundene Apps“ ab. */
async function disableOthers({ email, password }, clientName, scopes) {
  const session = await player(email, password);
  const { apps } = await session('/api/account/apps').then((r) => r.json());
  const family = apps.find((app) => app.client_name === clientName)?.family;
  for (const scope of scopes) {
    const response = await session(`/api/account/apps/${family}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scope, enabled: false }),
    });
    if (response.status !== 200) throw new Error(`Recht ${scope} nicht abgeschaltet (HTTP ${response.status}).`);
  }
}

/** Frisches Zugriffstoken aus dem gespeicherten Eintrag, bei Bedarf per Refresh-Token erneuert. */
export async function accessToken(dir, state, name) {
  const entry = state[name] ?? (() => { throw new Error(`Kein Token „${name}“ im Zustand. Zuerst login.mjs.`); })();
  if (entry.expires_at - Date.now() > 120000) return entry.access_token;
  const token = await fetch(`${BASE}/oauth/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: entry.refresh_token, client_id: entry.client_id, resource: RESOURCE }),
  }).then((r) => r.json());
  if (!token.access_token) throw new Error(`Erneuerung für ${name} fehlgeschlagen: ${JSON.stringify(token)}`);
  state[name] = { ...entry, ...token, expires_at: Date.now() + token.expires_in * 1000 };
  saveState(dir, state);
  return token.access_token;
}

/** MCP-Verbindung mit dem JS-SDK. `call` liefert das ausgewertete Ergebnis samt `isError`. */
export async function mcp(token) {
  const client = new Client({ name: 'questoria-schlussprobe', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(RESOURCE), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  }));
  return {
    client,
    async call(name, args = {}) {
      let result;
      for (let attempt = 0; ; attempt++) {
        try {
          result = await client.callTool({ name, arguments: args });
          break;
        } catch (error) {
          // Das Anfragelimit je Token antwortet mit 429 und retry_after; Proben warten und wiederholen.
          const wait = /RATE_LIMITED.*?"retry_after":\s*(\d+)/s.exec(String(error.message))?.[1];
          if (wait === undefined || attempt >= 3) throw error;
          await new Promise((done) => setTimeout(done, (Number(wait) + 1) * 1000));
        }
      }
      const data = result.structuredContent ?? JSON.parse(result.content?.[0]?.text ?? '{}');
      return { isError: Boolean(result.isError), ...data };
    },
    close: () => client.close(),
  };
}

/** Spieler-Sitzung über die öffentliche Anmeldung; liefert einen fetch mit Sitzungscookie. */
export async function player(email, password) {
  const response = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  });
  if (response.status !== 200) throw new Error(`Spieler-Anmeldung abgelehnt (HTTP ${response.status}).`);
  const cookie = cookieOf(response);
  return (path, init = {}) => fetch(`${BASE}${path}`, {
    ...init, redirect: 'manual', headers: { ...(init.headers ?? {}), Cookie: cookie },
  });
}

let step = 0;
export function report(total) {
  const results = [];
  return {
    check(label, ok, finding = '') {
      step += 1;
      results.push(ok);
      console.log(`[${step}/${total}] ${label}: ${ok ? 'ok' : `FEHLER ${finding}`}`);
    },
    open(label, why) {
      step += 1;
      console.log(`[${step}/${total}] ${label}: OFFEN ${why}`);
    },
    done() {
      const failed = results.filter((ok) => !ok).length;
      console.log(failed ? `${failed} von ${results.length} Punkten fehlgeschlagen.` : `Alle ${results.length} Punkte ok.`);
      process.exitCode = failed ? 1 : 0;
    },
  };
}

export const anon = (id) => (typeof id === 'string' && id.length >= 8 ? `${id.slice(0, 4)}…` : id);
