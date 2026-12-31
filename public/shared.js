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

// The glass shows what is really in the drink. Plain shapes only: TV browsers smear clipped or animated ones.
export function glass(id) {
  const side = (y) => 5 + ((y - 5) * 4) / 45; // the walls lean in
  const from = (y, fill, more = '') => {
    const x = side(y).toFixed(2), w = (44 - side(y)).toFixed(2);
    return `<path d="M${x} ${y.toFixed(2)}H${w}L35 50a4 4 0 0 1-4 3.500H13A4 4 0 0 1 9 50z" fill="${fill}"${more}/>`;
  };
  // Each layer reaches the bottom, and the ones below are painted over it.
  let y = 53;
  const layers = (drinks[id] ? drinks[id].layers : []).map(([fill, share]) => from(Math.min(49.9, (y -= share * 46)), fill));
  const span = el('span', 'glass');
  span.innerHTML = `<svg viewBox="0 0 44 58" aria-hidden="true">${from(5, '#fff', ' opacity=".6"')}${layers.reverse().join('')}<path class="rim" d="M4 4h36l-4.200 46.300A5 5 0 0 1 30.800 55H13.200a5 5 0 0 1-5-4.700z"/></svg>`;
  return span;
}

// Keeps the screen from sleeping.
export function stayAwake() {
  const ask = () => {
    if (navigator.wakeLock && !document.hidden) navigator.wakeLock.request('screen').catch(() => {});
  };
  document.addEventListener('visibilitychange', ask);
  ask();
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
