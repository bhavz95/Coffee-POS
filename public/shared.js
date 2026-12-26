import { MENU } from './menu.js';

export const drinks = Object.fromEntries(MENU.map((d) => [d.id, d]));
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
  const layers = (drinks[id]?.layers || []).map(([fill, share]) => {
    const h = share * 46;
    y -= h;
    return `<rect x="0" y="${y.toFixed(2)}" width="44" height="${(h + 0.4).toFixed(2)}" fill="${fill}"/>`;
  });
  const span = el('span', 'glass');
  span.innerHTML = `<svg viewBox="0 0 44 58" aria-hidden="true"><clipPath id="${c}"><path d="M5 5h34l-4 45a4 4 0 0 1-4 3.500H13A4 4 0 0 1 9 50z"/></clipPath><g clip-path="url(#${c})"><rect width="44" height="58" fill="#fff" opacity=".6"/><g class="fill">${layers.join('')}</g></g><path class="rim" d="M4 4h36l-4.200 46.300A5 5 0 0 1 30.800 55H13.200a5 5 0 0 1-5-4.700z"/></svg>`;
  return span;
}

export async function api(path = '', options = {}) {
  const res = await fetch(`/api/orders${path}`, { ...options, signal: AbortSignal.timeout(10000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Try again'), { status: res.status });
  return data;
}

// Polls while the page is visible, one request at a time.
export function poll(fn, ms) {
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
  const tick = () => { if (!document.hidden) run(); };
  setInterval(tick, ms);
  document.addEventListener('visibilitychange', tick);
  run();
  return run;
}
