import { defineConfig, type Connect } from 'vite';
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const results: Connect.NextHandleFunction = async (req, res, next) => {
  if (req.url !== '/__m0/results' || req.method !== 'POST') return next();
  const reply = (status: number): void => {
    res.writeHead(status).end();
  };
  const chunks: Buffer[] = [];
  let bytes = 0;
  try {
    for await (const chunk of req) {
      bytes += chunk.length;
      if (bytes > 1_000_000) return reply(413);
      chunks.push(chunk);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (
      !['babylon', 'three'].includes(body?.renderer) ||
      typeof body.device?.id !== 'string' ||
      !/^[a-z0-9-]{1,80}$/.test(body.device.id)
    )
      return reply(400);
    const file = [
      body.renderer,
      body.device.id,
      new Date().toISOString().replaceAll(':', '-'),
    ].join('-');
    await mkdir('results', { recursive: true });
    await writeFile(resolve('results', file + '.json'), JSON.stringify(body, null, 2) + '\n', {
      flag: 'wx',
    });
    reply(201);
  } catch (error) {
    reply(error instanceof SyntaxError ? 400 : 500);
  }
};
const server = { host: true, port: 5180, strictPort: true };
export default defineConfig({
  server,
  preview: server,
  define: { __BUILD__: JSON.stringify(new Date().toISOString()) },
  build: { rolldownOptions: { input: ['index.html', 'babylon.html', 'three.html'] } },
  plugins: [
    {
      name: 'm0-results',
      configureServer({ middlewares }) {
        middlewares.use(results);
      },
      configurePreviewServer({ middlewares }) {
        middlewares.use(results);
      },
    },
  ],
});
