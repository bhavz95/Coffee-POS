import { randomUUID } from 'node:crypto';
import { getCache } from '@vercel/functions';

// Orders live in Vercel's built-in cache, so there is no database to set up.
// The cache has no transactions, so each server also keeps its own copy and the
// two are merged on every read: an order lost in a clash comes back by itself.
// A day without changes clears the list and numbering starts at 1 again.
const DAY = 24 * 60 * 60 * 1000;
const KEEP_PICKED = 60 * 60 * 1000;
const empty = () => ({ last: 0, changed: 0, orders: {} });

let mine = empty();
let queue = Promise.resolve();

function merge(a, b) {
  const orders = { ...a.orders };
  for (const [uid, o] of Object.entries(b.orders)) if (!orders[uid] || o.rev > orders[uid].rev) orders[uid] = o;
  for (const [uid, o] of Object.entries(orders)) if (o.status === 'picked' && Date.now() - o.rev > KEEP_PICKED) delete orders[uid];
  return { last: Math.max(a.last, b.last), changed: Math.max(a.changed, b.changed), orders };
}

const stamp = (s) => Object.entries(s.orders).map(([uid, o]) => uid + o.rev).sort().join() + s.last;

async function sync(change) {
  const cache = getCache({ namespace: 'coffee-pos' });
  if (mine.changed < Date.now() - DAY) mine = empty();
  let shared = await cache.get('orders');
  if (!shared && !mine.last) shared = await cache.get('orders'); // a failed read looks like an empty one
  mine = merge(mine, shared || empty());
  const result = change?.(mine);
  if (result) mine.changed = Date.now();
  if (result || (mine.last && (!shared || stamp(shared) !== stamp(mine)))) {
    await cache.set('orders', mine, { ttl: DAY / 1000 });
  }
  return result;
}

// One at a time within a server.
const locked = (change) => {
  const run = queue.then(() => sync(change));
  queue = run.catch(() => {});
  return run;
};

export async function list() {
  await locked();
  return Object.entries(mine.orders).map(([uid, o]) => ({ uid, ...o })).filter((o) => o.status !== 'picked');
}

export const add = (name, drink, extras = {}) =>
  locked((s) => {
    const order = { id: ++s.last, name, drink, extras, status: 'making', at: Date.now(), rev: Date.now() };
    s.orders[randomUUID()] = order;
    return order;
  });

export const mark = (uid, status) =>
  locked((s) => {
    const o = s.orders[uid];
    if (!o || o.status === 'picked') return null;
    const now = Math.max(Date.now(), o.rev + 1);
    return (s.orders[uid] = { ...o, status, rev: now, readyAt: status === 'ready' ? now : undefined });
  });
