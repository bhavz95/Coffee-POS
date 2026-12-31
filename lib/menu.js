import { getCache } from '@vercel/functions';
import { DEFAULTS } from './defaults.js';

// The menu sits in the same cache as the orders. The newest version wins. Phones and tablets that
// use the site keep a copy too, and hand it back if the cache ever drops it (see public/menu.js).
const MONTH = 30 * 24 * 60 * 60;
const UNITS = ['tsp', 'pump', 'shot', 'splash'];
export const MAX = 6; // most of one sweetener, in steps of 0.5

let mine = DEFAULTS;
const cache = () => getCache({ namespace: 'coffee-pos' });

export async function getMenu() {
  let shared = await cache().get('menu');
  if (!shared && !mine.rev) shared = await cache().get('menu'); // a failed read looks like an empty one
  if (shared && shared.rev > mine.rev) mine = shared;
  return mine;
}

const plural = { tsp: 'tsp', pump: 'pumps', shot: 'shots', splash: 'splashes' };
/** "1.5 pumps vanilla" */
export const amount = (x, n) => `${n} ${n > 1 ? plural[x.unit] : x.unit} ${x.name.toLowerCase()}`;

const isColor = (c) => /^#[0-9a-f]{6}$/i.test(c);

function item(list, x) {
  const id = String(x?.id ?? ''), name = String(x?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
  if (!/^[a-z0-9-]{1,40}$/.test(id) || !name || list.some((o) => o.id === id)) return null;
  return x.off ? { id, name, off: true } : { id, name };
}

/** Keeps only what a menu may hold. */
function clean(input) {
  const drinks = [], extras = [];
  for (const d of Array.isArray(input?.drinks) ? input.drinks.slice(0, 40) : []) {
    const o = item(drinks, d);
    if (!o) continue;
    o.layers = [];
    let left = 0.95;
    for (const [color, share] of Array.isArray(d.layers) ? d.layers.slice(0, 12).filter(Array.isArray) : []) {
      const s = Math.min(left, Math.round(Number(share) * 100) / 100);
      if (!isColor(color) || !(s >= 0.01)) continue;
      o.layers.push([color, s]);
      left = Math.round((left - s) * 100) / 100;
    }
    drinks.push(o);
  }
  for (const x of Array.isArray(input?.extras) ? input.extras.slice(0, 20) : []) {
    const o = item(extras, x);
    if (o) extras.push({ ...o, unit: UNITS.includes(x.unit) ? x.unit : 'pump', color: isColor(x.color) ? x.color : '#ffffff' });
  }
  return { drinks, extras };
}

/** Saves an edited menu. With `restore`, saves a device's copy only if it is newer than ours. */
export async function saveMenu(input, restore) {
  const now = await getMenu();
  if (!Array.isArray(input?.drinks) || !Array.isArray(input?.extras)) return null;
  const rev = restore ? Number(input.rev) : Math.max(Date.now(), now.rev + 1);
  if (!(rev > now.rev) || rev > Date.now() + 60000) return now;
  mine = { rev, ...clean(input) };
  await cache().set('menu', mine, { ttl: MONTH });
  return mine;
}
