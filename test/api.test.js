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
assert.deepEqual(await call('', 'POST', { name: '  Maya  R ', drink: 'latte' }), [201, { id: 1, name: 'Maya R', label: 'Latte', layers: [['#3b1d12', 0.22], ['#dfc3a0', 0.55], ['#fffaf0', 0.1]], adds: [] }]);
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
await Promise.all([a.add({ name: 'FromA', drink: 'latte' }), b.add({ name: 'FromB', drink: 'latte' })]);
await a.list(); await b.list(); await a.list();
for (const s of [a, b]) assert.deepEqual((await s.list()).map((o) => o.name).filter((n) => n.startsWith('From')).sort(), ['FromA', 'FromB']);

// Cache trouble does not wipe the queue
failing = true;
await a.add({ name: 'Late', drink: 'latte' });
failing = false;
assert.equal((await b.list()).length, 23);

// Menu: edits, stock, order snapshots, cleaning, restore
const menuCall = async (path = '', method = 'GET', body) => {
  const r = await fetch(`http://localhost:3987/api/menu${path}`, { method, body: body && JSON.stringify(body) });
  return [r.status, await r.json()];
};
let [, m] = await menuCall();
assert.equal(m.rev, 0);
m.drinks.push({ id: 'd-1', name: ' Iced  Matcha ', layers: [['#8fae5a', 0.5], ['red;"><script>', 0.2], ['#fffaf0', 9]] }, { id: 'd-1', name: 'Twin' }, { id: 'BAD ID', name: 'x' }, { id: 'd-2', name: '' });
m.extras.push({ id: 'e-1', name: 'Honey', unit: 'gallon', color: '#d9962f' });
m.drinks.find((d) => d.id === 'latte').off = true;
m.extras.find((x) => x.id === 'sugar').off = true;
[, m] = await menuCall('', 'PUT', m);
assert.deepEqual(m.drinks.at(-1), { id: 'd-1', name: 'Iced Matcha', layers: [['#8fae5a', 0.5], ['#fffaf0', 0.45]] });
assert.equal(m.drinks.length, 9);
assert.equal(m.extras.at(-1).unit, 'pump');
assert.deepEqual((await call('', 'POST', { name: 'A', drink: 'latte' })), [409, { error: 'Latte just ran out' }]);
const [, iced] = await call('', 'POST', { name: 'Zed', drink: 'd-1', extras: { 'e-1': 1.5, sugar: 2 } });
assert.deepEqual([iced.label, iced.adds], ['Iced Matcha', [{ n: 1.5, text: '1.5 pumps honey', color: '#d9962f' }]]);
const backup = structuredClone(m);
[, m] = await menuCall('', 'PUT', { ...m, drinks: m.drinks.filter((d) => d.id !== 'd-1'), extras: [] });
const zed = (await call(''))[1].making.find((o) => o.name === 'Zed');
assert.deepEqual([zed.label, zed.text], ['Iced Matcha', 'Iced Matcha, 1.5 pumps honey']);
assert.equal((await menuCall('?restore=1', 'PUT', backup))[1].rev, m.rev); // an older copy never wins
kv.clear();
const cold = await import('../lib/menu.js?cold');
assert.equal((await cold.getMenu()).rev, 0);
assert.equal((await cold.saveMenu(m, true)).rev, m.rev); // a newer one does
assert.equal((await menuCall('', 'PUT', { nope: 1 }))[0], 400);
console.log('API tests pass');
server.close();
