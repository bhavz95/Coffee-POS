import { loadMenu, saveMenu } from './menu.js';
import { $, dot, el, glass } from './shared.js';

const POURS = [['Espresso', '#3b1d12'], ['Coffee', '#4d281a'], ['Milk', '#dfc3a0'], ['Foam', '#fffaf0'], ['Chocolate', '#6b3423'], ['Caramel', '#b9793f'], ['Tea', '#c4884a'], ['Matcha', '#8fae5a'], ['Berry', '#c9566b'], ['Pumpkin', '#d9822b']];
const COLORS = ['#ffffff', '#f0c95a', '#d9962f', '#8a4b26', '#3b1d12', '#c9566b', '#f2a7b8', '#a48bd6', '#5b8fd1', '#8fae5a'];
const UNITS = ['tsp', 'pump', 'shot', 'splash'];

let menu = { drinks: [], extras: [] };
let pending = 0, line = Promise.resolve();

// Shows a change right away, then applies it to the site's latest menu, one change at a time.
function change(edit) {
  edit(menu);
  draw();
  pending++;
  line = line.then(async () => {
    try {
      const latest = await loadMenu(true);
      edit(latest);
      const now = await saveMenu(latest);
      if (pending === 1) menu = now;
      document.body.classList.remove('offline');
    } catch {
      document.body.classList.add('offline');
      if (pending === 1) menu = await loadMenu(true).catch(() => menu);
    }
    pending--;
    if (!pending) draw();
  });
}

async function refresh() {
  if (pending || document.hidden || $('#editor').open) return;
  const now = await loadMenu(true).catch(() => null);
  if (now && !pending && now.rev !== menu.rev) { menu = now; draw(); }
}

function draw() {
  for (const kind of ['drinks', 'extras']) {
    $(`#${kind}`).replaceChildren(...menu[kind].map((x) => {
      const li = el('li', x.off ? 'row out' : 'row');
      const open = el('button', 'open');
      open.append(kind === 'drinks' ? glass(x.layers) : dot(x), el('span', 'who', x.name));
      open.onclick = () => edit(kind, x);
      const stock = el('button', 'switch');
      stock.setAttribute('role', 'switch');
      stock.setAttribute('aria-checked', String(!x.off));
      stock.setAttribute('aria-label', `${x.name} in stock`);
      stock.onclick = () => {
        const off = !x.off;
        change((m) => { const o = m[kind].find((y) => y.id === x.id); if (o) o.off = off; });
      };
      li.append(open, el('span', 'tag', 'Out'), stock);
      return li;
    }));
  }
}

// ---- editor
let kind, draft, isNew;

function edit(k, x) {
  kind = k;
  isNew = !x;
  draft = x ? structuredClone(x) : { id: `${k[0]}-${Date.now().toString(36)}`, name: '', ...(k === 'drinks' ? { layers: [] } : { unit: 'pump', color: COLORS[1] }) };
  const drink = kind === 'drinks';
  $('#name').value = draft.name;
  $('#pour').hidden = !drink;
  $('#units').hidden = drink;
  $('#remove').classList.remove('sure');
  for (const id of ['#remove', '#up', '#down']) $(id).hidden = isNew;
  $('#swatches').classList.toggle('named', drink);
  $('#swatches').replaceChildren(...(drink ? POURS : COLORS.map((c) => ['', c])).map(([name, color]) => {
    const b = el('button', 'swatch');
    b.type = 'button';
    b.append(dot({ color }));
    if (name) b.append(el('span', '', name));
    else b.setAttribute('aria-label', `Color ${color}`);
    b.dataset.color = color;
    b.onclick = () => { if (drink) pour(color); else draft.color = color; show(); };
    return b;
  }));
  $('#units').replaceChildren(...UNITS.map((u) => {
    const b = el('button', 'unit', u);
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.onclick = () => { draft.unit = u; show(); };
    return b;
  }));
  show();
  $('#editor').showModal();
  if (isNew) $('#name').focus();
  else $('#close').focus();
}

const total = () => draft.layers.reduce((n, l) => n + l[1], 0);

function pour(color) {
  const n = Math.min(0.1, 0.92 - total());
  if (n < 0.01) return;
  const top = draft.layers[draft.layers.length - 1];
  if (top && top[0] === color) top[1] += n;
  else draft.layers.push([color, n]);
}

$('#unpour').onclick = () => {
  const top = draft.layers[draft.layers.length - 1];
  if (!top) return;
  top[1] -= 0.1;
  if (top[1] < 0.02) draft.layers.pop();
  show();
};

function show() {
  const drink = kind === 'drinks';
  if (drink) {
    $('#preview').replaceChildren(glass(draft.layers));
    $('#unpour').disabled = !draft.layers.length;
  } else {
    [...$('#units').children].forEach((b) => b.setAttribute('aria-checked', String(b.textContent === draft.unit)));
  }
  const full = drink && total() > 0.91;
  [...$('#swatches').children].forEach((b) => {
    b.disabled = full;
    b.classList.toggle('on', !drink && b.dataset.color === draft.color);
  });
  const at = menu[kind].findIndex((y) => y.id === draft.id);
  $('#up').disabled = at <= 0;
  $('#down').disabled = at === menu[kind].length - 1;
}

const close = () => $('#editor').close();
$('#close').onclick = close;
$('#addDrink').onclick = () => edit('drinks');
$('#addExtra').onclick = () => edit('extras');
$('#name').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } };

$('#form').onsubmit = (e) => {
  e.preventDefault();
  draft.name = $('#name').value.trim();
  if (!draft.name) return $('#name').focus();
  const k = kind, saved = structuredClone(draft);
  change((m) => {
    const at = m[k].findIndex((y) => y.id === saved.id);
    if (at < 0) m[k].push(structuredClone(saved));
    else m[k][at] = { ...structuredClone(saved), off: m[k][at].off };
  });
  close();
};

const move = (step) => () => {
  const k = kind, { id } = draft;
  change((m) => {
    const at = m[k].findIndex((y) => y.id === id), to = at + step;
    if (at >= 0 && to >= 0 && to < m[k].length) m[k].splice(to, 0, ...m[k].splice(at, 1));
  });
  show();
};
$('#up').onclick = move(-1);
$('#down').onclick = move(1);

$('#remove').onclick = () => {
  if (!$('#remove').classList.contains('sure')) return $('#remove').classList.add('sure');
  const k = kind, { id } = draft;
  change((m) => { m[k] = m[k].filter((y) => y.id !== id); });
  close();
};

refresh();
setInterval(refresh, 5000);
document.addEventListener('visibilitychange', refresh);
