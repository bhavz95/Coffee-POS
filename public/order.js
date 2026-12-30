import { EXTRAS, MENU } from './menu.js';
import { $, api, chips, dot, drinks, el, glass, keepFresh, poll, who } from './shared.js';

const seen = new Set();
let last = '', first = true;

function draw(list, orders, key) {
  list.replaceChildren(...orders.map((o) => {
    const li = el('li', 'ticket');
    const tag = key + o.uid;
    if (!first && !seen.has(tag)) li.classList.add('new');
    seen.add(tag);
    const text = el('div');
    text.append(who(o), el('span', 'what', drinks[o.drink]?.name ?? o.drink), chips(o));
    li.append(glass(o.drink), text);
    return li;
  }));
}

let fresh = false;
const refresh = poll(async () => {
  const data = await api(fresh ? `?t=${Date.now()}` : '');
  fresh = false;
  keepFresh(data.v);
  const now = JSON.stringify(data);
  if (now === last) return;
  last = now;
  draw($('#making'), data.making, 'm');
  draw($('#ready'), data.ready, 'r');
  $('#nMaking').textContent = data.making.length || '';
  $('#nReady').textContent = data.ready.length || '';
  first = false;
}, 4000);

for (const d of MENU) {
  const label = el('label');
  const input = el('input');
  Object.assign(input, { type: 'radio', name: 'drink', value: d.id });
  label.append(input, glass(d.id), el('span', '', d.name));
  $('#menu').append(label);
}

let extras = {};
const steppers = EXTRAS.map((x) => {
  const row = el('div', 'extra');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', x.name);
  const less = el('button', 'step', '\u2212'), more = el('button', 'step', '+'), out = el('output', 'amount');
  less.type = more.type = 'button';
  less.setAttribute('aria-label', `Less ${x.name}`);
  more.setAttribute('aria-label', `More ${x.name}`);
  const show = () => {
    const n = extras[x.id] || 0;
    out.replaceChildren(el('b', '', n), ` ${n > 1 || !n ? x.units : x.unit}`);
    less.disabled = !n;
    more.disabled = n >= x.max;
    row.classList.toggle('on', n > 0);
  };
  const add = (d) => () => { extras[x.id] = (extras[x.id] || 0) + d; show(); };
  less.onclick = add(-0.5);
  more.onclick = add(0.5);
  row.append(dot(x), el('span', 'label', x.name), less, out, more);
  $('#extras').append(row);
  return show;
});

const sheet = $('#sheet');
$('#open').onclick = () => {
  $('#form').reset();
  extras = {};
  steppers.forEach((show) => show());
  $('#err').textContent = '';
  sheet.showModal();
  sheet.scrollTop = 0;
  $('#name').focus();
};
$('#close').onclick = () => sheet.close();
$('#form').oninput = () => { $('#err').textContent = ''; };
$('#name').onkeydown = (e) => {
  if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
};

$('#form').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('#name').value.trim();
  const drink = new FormData(e.target).get('drink');
  $('#err').textContent = !name ? 'Add your name' : !drink ? 'Pick a drink' : '';
  if (!name) return $('#name').focus();
  if (!drink) return;
  $('#send').disabled = true;
  try {
    await api('', { method: 'POST', body: JSON.stringify({ name, drink, extras }) });
    sheet.close();
    fresh = true;
    refresh();
  } catch (err) {
    $('#err').textContent = err.status ? err.message : 'No connection';
  }
  $('#send').disabled = false;
};
