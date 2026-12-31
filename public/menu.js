// Gets the menu, and keeps a copy on this device in case the site ever loses it.
async function call(path, options) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 10000);
  try {
    const res = await fetch(`/api/menu${path}`, { ...options, signal: stop.signal });
    if (!res.ok) throw new Error(`Menu ${res.status}`);
    return keep(await res.json());
  } finally {
    clearTimeout(timer);
  }
}

function saved() {
  try { return JSON.parse(localStorage.getItem('menu')); } catch { return null; }
}

function keep(menu) {
  try {
    const old = saved();
    if (menu.rev && !(old && old.rev > menu.rev)) localStorage.setItem('menu', JSON.stringify(menu));
  } catch {}
  return menu;
}

export async function loadMenu(fresh) {
  const menu = await call(fresh ? `?t=${Date.now()}` : '');
  const copy = saved();
  return copy && copy.rev > menu.rev ? call('?restore=1', { method: 'PUT', body: JSON.stringify(copy) }) : menu;
}

export const saveMenu = (menu) => call('', { method: 'PUT', body: JSON.stringify(menu) });
