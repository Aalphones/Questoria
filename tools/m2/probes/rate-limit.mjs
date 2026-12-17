// Manuelle HTTP-Probe mit einer eigenen, bislang unbenutzten Verbindung.
// Direktes HTTP erhält Status, Retry-After und den Fehlerinhalt unverändert.
const token = process.env.QUESTORIA_MCP_ACCESS;
if (!/^[a-f0-9]{64}$/.test(token ?? '')) {
  throw new Error('Frisches Zugriffstoken nur im Prozess als QUESTORIA_MCP_ACCESS bereitstellen.');
}

const total = 121;
let windowStart;
for (let id = 1; id <= total; id++) {
  console.log(`[${id}/${total}] MCP-Ping`);
  const response = await fetch('https://questoria.info/mcp', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'MCP-Protocol-Version': '2025-11-25',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id, method: 'ping' }),
  });
  const minute = Math.floor(Date.parse(response.headers.get('date')) / 60000);
  windowStart ??= minute;
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error(`Keine JSON-Antwort (HTTP ${response.status}).`);
  }
  const body = await response.json();
  if (id < total) {
    if (response.status !== 200 || body.id !== id || !body.result) {
      throw new Error(`Unerwartete Antwort bei Ping ${id} (HTTP ${response.status}).`);
    }
  } else if (response.status === 429 && body.code === 'RATE_LIMITED' &&
    Number.isInteger(body.retry_after) && body.retry_after >= 1 && body.retry_after <= 60 &&
    response.headers.get('retry-after') === String(body.retry_after)) {
    console.log(`HTTP 429 RATE_LIMITED nach 120 Aufrufen, Wartezeit ${body.retry_after} s.`);
  } else if (Number.isFinite(minute) && minute !== windowStart) {
    throw new Error('Minutenwechsel während der Probe. Zu Beginn einer neuen Minute wiederholen.');
  } else {
    throw new Error(`Grenze oder Wartezeit nicht bestätigt (HTTP ${response.status}).`);
  }
}
