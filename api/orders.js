import { add, list, mark } from '../lib/store.js';
import { DEFAULTS } from '../lib/defaults.js';
import { amount, getMenu, MAX } from '../lib/menu.js';

const READY_SHOWN_MS = 30 * 60 * 1000;
const MAX_OPEN = 100;

// Changes with every deploy, so open pages know to reload.
const v = process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || 'dev';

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

// Keeps sweeteners that are on the menu and in stock, in halves, within the limit.
function pickExtras(menu, input) {
  const out = {};
  for (const x of menu.extras) {
    const n = Math.min(MAX, Math.round(Number(input?.[x.id]) * 2) / 2);
    if (n > 0 && !x.off) out[x.id] = n;
  }
  return out;
}

// What an order looks like is saved with it, so later menu edits leave it alone.
const look = (menu, drink, extras) => ({
  label: drink.name,
  layers: drink.layers,
  adds: menu.extras.filter((x) => extras[x.id]).map((x) => ({ n: extras[x.id], text: amount(x, extras[x.id]), color: x.color })),
});

const complete = (o) =>
  o.label ? o : { ...o, ...look(DEFAULTS, DEFAULTS.drinks.find((d) => d.id === o.drink) || { name: o.drink, layers: [] }, o.extras || {}) };

// The guest board. ?all=1 is the barista's view, with times.
export const GET = guard(async (req) => {
  const orders = (await list()).map(complete).sort((a, b) => a.id - b.id || a.at - b.at);
  const making = orders.filter((o) => o.status === 'making');
  const ready = orders.filter((o) => o.status === 'ready').sort((a, b) => b.readyAt - a.readyAt);
  if (new URL(req.url).searchParams.has('all')) return json({ v, making, ready, now: Date.now() });

  // `text` is the line shown in phone alerts.
  const slim = ({ id, uid, name, drink, extras, label, layers, adds }) =>
    ({ id, uid, name, drink, extras, label, layers, adds, text: [label, ...adds.map((x) => x.text)].join(', ') });
  return json(
    {
      v,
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
  const menu = await getMenu();
  const drink = menu.drinks.find((d) => d.id === body?.drink);
  if (!name) return json({ error: 'Add your name' }, 400);
  if (!drink) return json({ error: 'Pick a drink' }, 400);
  if (drink.off) return json({ error: `${drink.name} just ran out` }, 409);
  if ((await list()).length >= MAX_OPEN) return json({ error: 'Queue is full' }, 429);
  const extras = pickExtras(menu, body.extras);
  const seen = look(menu, drink, extras);
  const { id } = await add({ name, drink: drink.id, extras, ...seen });
  return json({ id, name, ...seen }, 201);
});

export const PATCH = guard(async (req) => {
  const { uid, status } = (await req.json().catch(() => null)) || {};
  if (!['making', 'ready', 'picked'].includes(status)) return json({ error: 'Bad status' }, 400);
  const order = await mark(String(uid), status);
  return order ? json(order) : json({ error: 'Order is gone' }, 404);
});
