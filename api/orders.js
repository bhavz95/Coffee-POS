import { createHash, timingSafeEqual } from 'node:crypto';
import { db } from '../lib/db.js';
import { MENU } from '../public/menu.js';

const READY_SHOWN_MS = 30 * 60 * 1000;
const MAX_OPEN = 100;

const json = (body, status = 200, cache = 'no-store') =>
  Response.json(body, { status, headers: { 'Cache-Control': cache } });

const hash = (s) => createHash('sha256').update(s).digest();

async function isBarista(req) {
  const pin = process.env.BARISTA_PIN;
  if (!pin) return false; // locked until a PIN is set
  const ok = timingSafeEqual(hash(req.headers.get('x-pin') || ''), hash(pin));
  if (!ok) await new Promise((r) => setTimeout(r, 500));
  return ok;
}

const guard = (fn) => async (req) => {
  try {
    return await fn(req);
  } catch (e) {
    console.error(e);
    return json({ error: e.message === 'No database connected' ? e.message : 'Try again' }, 500);
  }
};

// Everyone sees the board. ?all=1 needs the PIN and adds times.
export const GET = guard(async (req) => {
  const all = new URL(req.url).searchParams.has('all');
  if (all && !(await isBarista(req))) return json({ error: 'Wrong PIN' }, 401);

  const [values] = await db(['HVALS', 'orders']);
  const orders = values.map((v) => JSON.parse(v)).sort((a, b) => a.id - b.id);
  const making = orders.filter((o) => o.status === 'making');
  const ready = orders.filter((o) => o.status === 'ready').sort((a, b) => b.readyAt - a.readyAt);
  if (all) return json({ making, ready, now: Date.now() });

  const slim = ({ id, name, drink }) => ({ id, name, drink });
  return json(
    {
      making: making.map(slim),
      ready: ready.filter((o) => Date.now() - o.readyAt < READY_SHOWN_MS).map(slim),
    },
    200,
    'public, max-age=0, s-maxage=1'
  );
});

export const POST = guard(async (req) => {
  const body = await req.json().catch(() => null);
  const name = String(body?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
  const drink = MENU.find((d) => d.id === body?.drink);
  if (!name) return json({ error: 'Add your name' }, 400);
  if (!drink) return json({ error: 'Pick a drink' }, 400);

  const [open, id] = await db(['HLEN', 'orders'], ['INCR', 'next-id']);
  if (open >= MAX_OPEN) return json({ error: 'Queue is full' }, 429);

  const order = { id, name, drink: drink.id, status: 'making', at: Date.now() };
  await db(['HSET', 'orders', String(id), JSON.stringify(order)]);
  return json({ id, name, drink: drink.id }, 201);
});

export const PATCH = guard(async (req) => {
  if (!(await isBarista(req))) return json({ error: 'Wrong PIN' }, 401);
  const { id, status } = (await req.json().catch(() => null)) || {};
  if (!['making', 'ready', 'picked'].includes(status)) return json({ error: 'Bad status' }, 400);

  const [raw] = await db(['HGET', 'orders', String(id)]);
  if (!raw) return json({ error: 'Order is gone' }, 404);
  const order = { ...JSON.parse(raw), status };

  if (status === 'picked') {
    order.pickedAt = Date.now();
    await db(['HDEL', 'orders', String(id)], ['RPUSH', 'history', JSON.stringify(order)]);
  } else {
    if (status === 'ready') order.readyAt = Date.now();
    else delete order.readyAt;
    await db(['HSET', 'orders', String(id), JSON.stringify(order)]);
  }
  return json(order);
});
