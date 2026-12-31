// The board runs in older TV browsers, so this file and display.js avoid newer syntax (?. ?? replaceChildren).
import { amount, EXTRAS, MENU } from './menu.js';

export const drinks = MENU.reduce((all, d) => { all[d.id] = d; return all; }, {});
export const drinkName = (id) => (drinks[id] ? drinks[id].name : id);
export const $ = (s) => document.querySelector(s);

export function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

export function dot(x) {
  const n = el('i', 'dot');
  n.style.background = x.color;
  return n;
}

// Sweeteners: colored dots with amounts, or spelled out in full.
export function chips(o, full) {
  const box = el('span', 'chips');
  for (const x of EXTRAS) {
    const n = o.extras && o.extras[x.id];
    if (!n) continue;
    const chip = el('span', 'chip');
    chip.append(dot(x), full ? amount(x, n) : `${n}`);
    if (!full) { chip.setAttribute('role', 'img'); chip.setAttribute('aria-label', amount(x, n)); }
    box.append(chip);
  }
  return box;
}

// Reloads the page once the site has been updated.
let version;
export function keepFresh(v) {
  version = version || v;
  if (v !== version) location.reload();
}

export function who(o) {
  const n = el('span', 'who');
  n.append(el('span', 'num', `#${o.id}`), ` ${o.name}`);
  return n;
}

let uid = 0;
// The glass shows what is really in the drink.
export function glass(id) {
  const c = `g${++uid}`;
  let y = 53;
  const layers = (drinks[id] ? drinks[id].layers : []).map(([fill, share]) => {
    const h = share * 46;
    y -= h;
    return `<rect x="0" y="${y.toFixed(2)}" width="44" height="${(h + 0.4).toFixed(2)}" fill="${fill}"/>`;
  });
  const span = el('span', 'glass');
  span.innerHTML = `<svg viewBox="0 0 44 58" aria-hidden="true"><clipPath id="${c}"><path d="M5 5h34l-4 45a4 4 0 0 1-4 3.500H13A4 4 0 0 1 9 50z"/></clipPath><g clip-path="url(#${c})"><rect width="44" height="58" fill="#fff" opacity=".6"/><g class="fill">${layers.join('')}</g></g><path class="rim" d="M4 4h36l-4.200 46.300A5 5 0 0 1 30.800 55H13.200a5 5 0 0 1-5-4.700z"/></svg>`;
  return span;
}

export async function api(path = '', options = {}) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 10000);
  let res, data;
  try {
    res = await fetch(`/api/orders${path}`, { ...options, signal: stop.signal });
    data = await res.json().catch(() => ({}));
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw Object.assign(new Error(data.error || 'Try again'), { status: res.status });
  return data;
}

// Polls one request at a time, and only while the page is visible unless told otherwise.
export function poll(fn, ms, always) {
  let busy = false, again = false;
  const run = async () => {
    if (busy) { again = true; return; }
    busy = true;
    try {
      await fn();
      document.body.classList.remove('offline');
    } catch {
      document.body.classList.add('offline');
    }
    busy = false;
    if (again) { again = false; run(); }
  };
  const tick = () => { if (always || !document.hidden) run(); };
  setInterval(tick, ms);
  document.addEventListener('visibilitychange', tick);
  run();
  return run;
}
