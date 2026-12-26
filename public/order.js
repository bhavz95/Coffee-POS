import { MENU } from './menu.js';
import { $, api, drinks, el, glass, poll } from './shared.js';

const seen = new Set();
let last = '', first = true;

function draw(list, orders, key) {
  list.replaceChildren(...orders.map((o) => {
    const li = el('li', 'ticket');
    const tag = key + o.id;
    if (!first && !seen.has(tag)) li.classList.add('new');
    seen.add(tag);
    const text = el('div');
    text.append(el('span', 'who', o.name), el('span', 'what', drinks[o.drink]?.name ?? o.drink));
    li.append(glass(o.drink), text);
    return li;
  }));
}

let fresh = false;
const refresh = poll(async () => {
  const data = await api(fresh ? `?t=${Date.now()}` : '');
  fresh = false;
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

const sheet = $('#sheet');
$('#open').onclick = () => {
  $('#form').reset();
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
    await api('', { method: 'POST', body: JSON.stringify({ name, drink }) });
    sheet.close();
    fresh = true;
    refresh();
  } catch (err) {
    $('#err').textContent = err.status ? err.message : 'No connection';
  }
  $('#send').disabled = false;
};
