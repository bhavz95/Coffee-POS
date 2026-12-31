import { loadMenu } from './menu.js';
import { $, api, chips, dot, el, glass, keepFresh, poll, stayAwake, who } from './shared.js';

const MAX = 6;
const PLURAL = { tsp: 'tsp', pump: 'pumps', shot: 'shots', splash: 'splashes' };
let extras = {}, rev = null;

// Draws the menu, keeping what the guest has already picked if it is still there.
function draw(menu) {
  const picked = new FormData($('#form')).get('drink');
  $('#menu').replaceChildren($('#menu legend'), ...menu.drinks.map((d) => {
    const label = el('label', d.off ? 'out' : '');
    const input = el('input');
    Object.assign(input, { type: 'radio', name: 'drink', value: d.id, disabled: !!d.off, checked: !d.off && d.id === picked });
    label.append(input, glass(d.layers), el('span', '', d.name));
    if (d.off) label.append(el('span', 'tag', 'Out'));
    return label;
  }));
  const kept = {};
  for (const x of menu.extras) if (extras[x.id] && !x.off) kept[x.id] = extras[x.id];
  extras = kept;
  $('#extras').replaceChildren(...menu.extras.map(stepper));
}

function stepper(x) {
  const row = el('div', x.off ? 'extra out' : 'extra');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', x.name);
  row.append(dot(x), el('span', 'label', x.name));
  if (x.off) {
    row.append(el('span', 'tag', 'Out'));
    return row;
  }
  const less = el('button', 'step', '\u2212'), more = el('button', 'step', '+'), out = el('output', 'amount');
  less.type = more.type = 'button';
  less.setAttribute('aria-label', `Less ${x.name}`);
  more.setAttribute('aria-label', `More ${x.name}`);
  const show = () => {
    const n = extras[x.id] || 0;
    out.replaceChildren(el('b', '', n), ` ${n > 1 || !n ? PLURAL[x.unit] : x.unit}`);
    less.disabled = !n;
    more.disabled = n >= MAX;
    row.classList.toggle('on', n > 0);
  };
  const add = (d) => () => { extras[x.id] = (extras[x.id] || 0) + d; show(); };
  less.onclick = add(-0.5);
  more.onclick = add(0.5);
  row.append(less, out, more);
  show();
  return row;
}

let menu;
const refresh = poll(async () => {
  const now = await loadMenu();
  if (now.rev === rev) return;
  rev = now.rev;
  menu = now;
  draw(menu);
}, 4000);

let back;
function start() {
  clearTimeout(back);
  $('#form').reset();
  extras = {};
  if (menu) draw(menu);
  $('#err').textContent = '';
  $('#done').hidden = true;
  $('#form').hidden = false;
  scrollTo(0, 0);
}
$('#again').onclick = start;
start();
stayAwake();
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
    const o = await api('', { method: 'POST', body: JSON.stringify({ name, drink, extras }) });
    $('#ticket').replaceChildren(glass(o.layers), who(o), el('span', 'what', o.label), chips(o, true));
    $('#form').hidden = true;
    $('#done').hidden = false;
    scrollTo(0, 0);
    // On a shared tablet, clear the screen for the next guest.
    back = setTimeout(() => {
      start();
      api().then((d) => keepFresh(d.v)).catch(() => {});
    }, 8000);
  } catch (err) {
    $('#err').textContent = err.status ? err.message : 'No connection';
    refresh(); // it may have just run out
  }
  $('#send').disabled = false;
};
