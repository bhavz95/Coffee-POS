import { $, api, drinks, el, glass, poll } from './shared.js';

const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.500l5.500 5.500L20 7"/></svg>';
const UNDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3"/></svg>';
let pin = localStorage.getItem('pin') || '';
let top = null; // highest order number heard so far
let refresh, audio;

function chime() {
  try {
    audio ??= new AudioContext();
    audio.resume();
    [659, 880].forEach((f, i) => {
      const t = audio.currentTime + i * 0.16;
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + 0.65);
    });
  } catch {}
  navigator.vibrate?.(200);
}

function button(cls, label, html, id, status) {
  const b = el('button', cls);
  b.innerHTML = html;
  b.setAttribute('aria-label', label);
  b.onclick = async () => {
    b.disabled = true;
    try {
      await api('', { method: 'PATCH', headers: { 'x-pin': pin }, body: JSON.stringify({ id, status }) });
    } catch {
      b.disabled = false;
    }
    refresh();
  };
  return b;
}

function row(o, wait) {
  const li = el('li', 'row');
  const text = el('div');
  const drink = drinks[o.drink]?.name ?? o.drink;
  text.append(el('span', 'who', o.name), el('span', 'what', wait ? `${drink}, ${wait} min` : drink));
  li.append(glass(o.drink), text);
  return li;
}

let last = '';
async function load() {
  let data;
  try {
    data = await api('?all=1', { headers: { 'x-pin': pin } });
  } catch (e) {
    if (e.status !== 401) throw e;
    localStorage.removeItem('pin');
    location.reload();
    return;
  }
  const { making, ready, now } = data;
  const max = Math.max(0, ...making.map((o) => o.id));
  if (top !== null && max > top) chime();
  top = Math.max(top ?? 0, max);

  const waits = making.map((o) => Math.floor((now - o.at) / 60000));
  const key = JSON.stringify([making, ready, waits]);
  if (key === last) return;
  last = key;

  $('#making').replaceChildren(...making.map((o, i) => {
    const li = row(o, waits[i]);
    li.append(button('done', `${o.name} done`, TICK, o.id, 'ready'));
    return li;
  }));
  if (!making.length) {
    const li = el('li', 'idle');
    li.append(glass('none'), el('span', '', 'All caught up'));
    $('#making').append(li);
  }
  $('#ready').replaceChildren(...ready.map((o) => {
    const li = row(o);
    li.append(
      button('icon', `Undo ${o.name}`, UNDO, o.id, 'making'),
      button('clear', `${o.name} picked up`, 'Picked up', o.id, 'picked')
    );
    return li;
  }));
  $('#nMaking').textContent = making.length || '';
  $('#nReady').textContent = ready.length || '';
  $('#readyBox').hidden = !ready.length;
}

function start() {
  $('#login').hidden = true;
  $('#bar').hidden = false;
  refresh = poll(load, 3000);
}

if (pin) start();
else {
  $('#logo').append(glass('latte'));
  $('#login').hidden = false;
  $('#login').onsubmit = async (e) => {
    e.preventDefault();
    const tryPin = $('#pin').value.trim();
    if (!tryPin) return;
    try { audio ??= new AudioContext(); } catch {}
    try {
      await api('?all=1', { headers: { 'x-pin': tryPin } });
      pin = tryPin;
      localStorage.setItem('pin', pin);
      start();
    } catch (err) {
      $('#err').textContent = err.status ? err.message : 'No connection';
    }
  };
}
