import { EXTRAS, MENU } from './menu.js';
import { $, api, chips, dot, drinkName, el, glass, keepFresh, stayAwake, who } from './shared.js';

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

let back;
function start() {
  clearTimeout(back);
  $('#form').reset();
  extras = {};
  steppers.forEach((show) => show());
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
    const o = { ...(await api('', { method: 'POST', body: JSON.stringify({ name, drink, extras }) })), extras };
    $('#ticket').replaceChildren(glass(o.drink), who(o), el('span', 'what', drinkName(o.drink)), chips(o, true));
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
  }
  $('#send').disabled = false;
};
