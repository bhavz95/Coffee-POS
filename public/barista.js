import { EXTRAS } from './menu.js';
import { $, api, dot, drinks, el, glass, poll, who } from './shared.js';

const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.500l5.500 5.500L20 7"/></svg>';
const UNDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3"/></svg>';
let heard = null; // orders already chimed for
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

function button(cls, label, html, uid, status) {
  const b = el('button', cls);
  b.innerHTML = html;
  b.setAttribute('aria-label', label);
  b.onclick = async () => {
    b.disabled = true;
    try {
      await api('', { method: 'PATCH', body: JSON.stringify({ uid, status }) });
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
  text.append(who(o), el('span', 'what', wait ? `${drink}, ${wait} min` : drink));
  const chips = EXTRAS.filter((x) => o.extras?.[x.id]).map((x) => {
    const n = o.extras[x.id];
    const chip = el('span', 'chip');
    chip.append(dot(x), `${n} ${n > 1 ? x.units : x.unit} ${x.name.toLowerCase()}`);
    return chip;
  });
  if (chips.length && wait !== undefined) { // only needed while making
    const box = el('span', 'chips');
    box.append(...chips);
    text.append(box);
  }
  li.append(glass(o.drink), text);
  return li;
}

let last = '';
async function load() {
  const { making, ready, now } = await api('?all=1');
  if (heard && making.some((o) => !heard.has(o.uid))) chime();
  heard = new Set([...making, ...ready].map((o) => o.uid));

  const waits = making.map((o) => Math.floor((now - o.at) / 60000));
  const key = JSON.stringify([making, ready, waits]);
  if (key === last) return;
  last = key;

  $('#making').replaceChildren(...making.map((o, i) => {
    const li = row(o, waits[i]);
    li.append(button('done', `${o.name} done`, TICK, o.uid, 'ready'));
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
      button('icon', `Undo ${o.name}`, UNDO, o.uid, 'making'),
      button('clear', `${o.name} picked up`, 'Picked up', o.uid, 'picked')
    );
    return li;
  }));
  $('#nMaking').textContent = making.length || '';
  $('#nReady').textContent = ready.length || '';
  $('#readyBox').hidden = !ready.length;
}

// Browsers allow sound only after a tap.
addEventListener('pointerdown', () => {
  try { (audio ??= new AudioContext()).resume(); } catch {}
}, { once: true });

refresh = poll(load, 3000);
