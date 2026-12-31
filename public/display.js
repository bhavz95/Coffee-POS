import { $, api, chips, drinkName, el, glass, keepFresh, poll, who } from './shared.js';
import { announce, isOn, toggle } from './sound.js';

const seen = new Set();
let called = null; // ready orders already called out
let last = '', first = true;

function draw(list, orders, key) {
  while (list.firstChild) list.removeChild(list.firstChild);
  orders.forEach((o) => {
    const li = el('li', 'ticket');
    const tag = key + o.uid;
    li.id = tag;
    if (!first && !seen.has(tag)) li.classList.add('new');
    seen.add(tag);
    const text = el('div');
    text.append(who(o), el('span', 'what', drinkName(o.drink)), chips(o));
    li.append(glass(o.drink), text);
    list.append(li);
  });
}

// On a TV nobody can scroll, so shrink the tickets until they all fit.
function fit() {
  const tv = matchMedia('(min-width: 900px)').matches;
  document.querySelectorAll('.col').forEach((col) => {
    for (const s of tv ? [1, 0.88, 0.76, 0.66, 0.56, 0.48] : [1]) {
      col.style.setProperty('--s', s);
      if (col.scrollHeight <= col.clientHeight + 1) break;
    }
  });
}

function callOut({ making, ready }) {
  const quiet = called === null; // orders ready before the page opened stay quiet
  if (quiet) called = new Set();
  making.forEach((o) => called.delete(o.uid));
  ready.slice().reverse().forEach((o) => {
    if (called.has(o.uid)) return;
    called.add(o.uid);
    if (quiet) return;
    announce(`Order for ${o.name} ready`, (on) => {
      const li = document.getElementById(`r${o.uid}`);
      if (li) li.classList.toggle('calling', on);
    });
  });
}

poll(async () => {
  const data = await api();
  if (!isOn()) keepFresh(data.v); // a reload would switch the sound off
  const now = JSON.stringify([data.making, data.ready]);
  if (now === last) return;
  last = now;
  draw($('#making'), data.making, 'm');
  draw($('#ready'), data.ready, 'r');
  $('#nMaking').textContent = data.making.length || '';
  $('#nReady').textContent = data.ready.length || '';
  fit();
  callOut(data);
  first = false;
}, 3000, true);
addEventListener('resize', fit);
if (document.fonts) document.fonts.ready.then(fit);

// Browsers stay silent until someone presses something, so the sound needs one press.
$('#sound').onclick = () => {
  const on = toggle();
  document.body.classList.toggle('loud', on);
  $('#sound').setAttribute('aria-pressed', String(on));
};

if (matchMedia('(min-width: 900px)').matches) $('#sound').focus();
import('./qrcode.js').then(({ default: qrcode }) => {
  const qr = qrcode(0, 'M');
  qr.addData(`${location.origin}/order`);
  qr.make();
  $('#qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
});

// Keep the screen from sleeping.
const stayAwake = () => {
  if (navigator.wakeLock && !document.hidden) navigator.wakeLock.request('screen').catch(() => {});
};
document.addEventListener('visibilitychange', stayAwake);
stayAwake();
