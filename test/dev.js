// Local server with a throwaway in-memory database: npm run dev, then open localhost:3000 (PIN 123456)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname, join, normalize } from 'node:path';

const root = fileURLToPath(new URL('../public', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const port = Number(process.env.PORT || 3000);
Object.assign(process.env, { KV_REST_API_URL: `http://localhost:${port}/_db`, KV_REST_API_TOKEN: 'dev' });
process.env.BARISTA_PIN ??= '123456';
const api = await import('../api/orders.js');

const orders = new Map(), history = [];
let next = 0;
const run = ([cmd, , a, b]) => ({
  HVALS: () => [...orders.values()],
  HLEN: () => orders.size,
  INCR: () => ++next,
  HGET: () => orders.get(a) ?? null,
  HSET: () => (orders.set(a, b), 1),
  HDEL: () => Number(orders.delete(a)),
  RPUSH: () => history.push(a),
})[cmd]();

export const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  if (url.pathname === '/_db/multi-exec') return res.end(JSON.stringify(JSON.parse(body).map((c) => ({ result: run(c) }))));
  if (url.pathname === '/api/orders') {
    const r = await api[req.method](new Request(url, { method: req.method, headers: req.headers, body: body.length ? body : undefined }));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    return res.end(await r.text());
  }
  let path = normalize(url.pathname === '/' ? '/index.html' : url.pathname);
  if (!extname(path)) path += '.html';
  try {
    const file = await readFile(join(root, path));
    res.writeHead(200, { 'Content-Type': types[extname(path)] || 'text/plain' });
    res.end(file);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port);
