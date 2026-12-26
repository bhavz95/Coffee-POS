import { add, list, mark } from '../lib/store.js';
import { EXTRAS, MENU } from '../public/menu.js';

const READY_SHOWN_MS = 30 * 60 * 1000;
const MAX_OPEN = 100;

const json = (body, status = 200, cache = 'no-store') =>
  Response.json(body, { status, headers: { 'Cache-Control': cache } });

const guard = (fn) => async (req) => {
  try {
    return await fn(req);
  } catch (e) {
    console.error(e);
    return json({ error: 'Try again' }, 500);
  }
};

// Keeps known extras only, in halves, within the limit.
function pickExtras(input) {
  const out = {};
  for (const x of EXTRAS) {
    const n = Math.min(x.max, Math.round(Number(input?.[x.id]) * 2) / 2);
    if (n > 0) out[x.id] = n;
  }
  return out;
}

// The guest board. ?all=1 is the barista's view, with times.
export const GET = guard(async (req) => {
  const orders = (await list()).sort((a, b) => a.id - b.id || a.at - b.at);
  const making = orders.filter((o) => o.status === 'making');
  const ready = orders.filter((o) => o.status === 'ready').sort((a, b) => b.readyAt - a.readyAt);
  if (new URL(req.url).searchParams.has('all')) return json({ making, ready, now: Date.now() });

  const slim = ({ id, uid, name, drink }) => ({ id, uid, name, drink });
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
  if ((await list()).length >= MAX_OPEN) return json({ error: 'Queue is full' }, 429);
  const { id } = await add(name, drink.id, pickExtras(body.extras));
  return json({ id, name, drink: drink.id }, 201);
});

export const PATCH = guard(async (req) => {
  const { uid, status } = (await req.json().catch(() => null)) || {};
  if (!['making', 'ready', 'picked'].includes(status)) return json({ error: 'Bad status' }, 400);
  const order = await mark(String(uid), status);
  return order ? json(order) : json({ error: 'Order is gone' }, 404);
});
