import assert from 'node:assert/strict';
process.env.PORT = '3987';

// Stand-in for Vercel's cache that can be slow or fail.
const kv = new Map();
let delay = 0, failing = false;
const cache = {
  get: async (k) => { await new Promise((r) => setTimeout(r, delay)); return failing || !kv.has(k) ? null : JSON.parse(kv.get(k)); },
  set: async (k, v) => { await new Promise((r) => setTimeout(r, delay)); kv.set(k, JSON.stringify(v)); },
};
globalThis[Symbol.for('@vercel/request-context')] = { get: () => ({ cache }) };

const { server } = await import('./dev.js');
const call = async (path, method = 'GET', body) => {
  const r = await fetch(`http://localhost:3987/api/orders${path}`, { method, body: body && JSON.stringify(body) });
  return [r.status, await r.json()];
};
const names = (l) => l.map((o) => `${o.id} ${o.name}`);
const board = async () => { const [, b] = await call(''); return [names(b.making), names(b.ready)]; };

assert.equal((await call('', 'POST', { name: ' ', drink: 'latte' }))[0], 400);
assert.equal((await call('', 'POST', { name: 'A', drink: 'tea' }))[0], 400);
assert.deepEqual(await call('', 'POST', { name: '  Maya  R ', drink: 'latte' }), [201, { id: 1, name: 'Maya R', drink: 'latte' }]);
const { uid } = (await call('?all=1'))[1].making[0];
await call('', 'PATCH', { uid, status: 'ready' });
assert.deepEqual(await board(), [[], ['1 Maya R']]);
await call('', 'PATCH', { uid, status: 'making' });
assert.deepEqual(await board(), [['1 Maya R'], []]);
await call('', 'PATCH', { uid, status: 'picked' });
assert.deepEqual(await board(), [[], []]);
assert.equal((await call('', 'PATCH', { uid, status: 'ready' }))[0], 404);

// Extras: halves only, capped, unknown ones dropped
await call('', 'POST', { name: 'X', drink: 'latte', extras: { sugar: 1.5, vanilla: 99, lavender: -1, rum: 2 } });
const x = (await call('?all=1'))[1].making[0];
assert.deepEqual(x.extras, { sugar: 1.5, vanilla: 6 });
const g = (await call(''))[1].making[0];
assert.deepEqual(g.extras, x.extras);
assert.equal(g.text, 'Latte, 1.5 tsp sugar, 6 pumps vanilla');
await call('', 'PATCH', { uid: x.uid, status: 'picked' });

// 20 at once: every order kept, numbers 3 to 22
delay = 5;
const ids = await Promise.all([...Array(20)].map(async (_, i) => (await call('', 'POST', { name: `G${i}`, drink: 'mocha' }))[1].id));
assert.deepEqual(ids.sort((a, b) => a - b), [...Array(20)].map((_, i) => i + 3));

// A second server sees them; both writing at the same moment loses nothing
const a = await import('../lib/store.js'), b = await import('../lib/store.js?second');
assert.equal((await b.list()).length, 20);
await Promise.all([a.add('FromA', 'latte'), b.add('FromB', 'latte')]);
await a.list(); await b.list(); await a.list();
for (const s of [a, b]) assert.deepEqual((await s.list()).map((o) => o.name).filter((n) => n.startsWith('From')).sort(), ['FromA', 'FromB']);

// Cache trouble does not wipe the queue
failing = true;
await a.add('Late', 'latte');
failing = false;
assert.equal((await b.list()).length, 23);
console.log('API tests pass');
server.close();
