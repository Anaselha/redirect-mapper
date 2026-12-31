// Shared interface helpers. User text always goes through textContent, never innerHTML.
const $ = (id) => document.getElementById(id);

const ICONS = {
  x: '<path d="M5 5l10 10M15 5L5 15"/>',
  plus: '<path d="M10 4v12M4 10h12"/>',
  check: '<path d="M4 10.5l4 4 8-9"/>',
  alert: '<path d="M10 3L2.5 16.5h15zM10 8.5v3.5M10 14.4v.1"/>',
  arrow: '<path d="M3 10h13M11.5 5.5L16 10l-4.5 4.5"/>',
  copy: '<rect x="7" y="7" width="9.5" height="9.5" rx="2"/><path d="M13 7V5.5a2 2 0 0 0-2-2H5.5a2 2 0 0 0-2 2V11a2 2 0 0 0 2 2H7"/>',
  download: '<path d="M10 3v10M5.5 9l4.5 4.5L14.5 9M4 17h12"/>',
  file: '<path d="M11.5 2.5H6a1.5 1.5 0 0 0-1.5 1.5v12A1.5 1.5 0 0 0 6 17.5h8a1.5 1.5 0 0 0 1.5-1.5V6.5zM11.5 2.5v4h4"/>',
  shuffle: '<path d="M3 6h3c4 0 4 8 8 8h3M3 14h3c1.5 0 2.4-1 3.2-2.3M11 8.2C11.8 7 12.6 6 14 6h3M15 3.8L17.2 6 15 8.2M15 11.8l2.2 2.2-2.2 2.2"/>',
  sun: '<circle cx="10" cy="10" r="3.3"/><path d="M10 2.5v1.6M10 15.9v1.6M2.5 10h1.6M15.9 10h1.6M4.7 4.7l1.1 1.1M14.2 14.2l1.1 1.1M15.3 4.7l-1.1 1.1M5.8 14.2l-1.1 1.1"/>',
  moon: '<path d="M16.5 12.3A7 7 0 0 1 7.7 3.5a7 7 0 1 0 8.8 8.8z"/>',
  down: '<path d="M4.5 7.5L10 13l5.5-5.5"/>',
};

function icon(name) {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="icon" viewBox="0 0 20 20" aria-hidden="true">${ICONS[name]}</svg>`;
  return t.content.firstChild;
}

function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' && tag !== 'option') continue;
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(3).filter((c) => c != null && c !== false).map((c) => (c instanceof Node ? c : String(c))));
  if (attrs && 'value' in attrs && tag !== 'option') el.value = attrs.value;
  return el;
}

const message = (level, text) => h('p', { class: 'msg ' + level }, icon(level === 'good' ? 'check' : 'alert'), h('span', {}, text));

let toastTimer;
function toast(text, action) {
  $('toast')?.remove();
  document.body.append(h('div', { id: 'toast', role: 'status' }, text,
    action && h('button', { onclick: () => { $('toast').remove(); action.run(); } }, action.label)));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast')?.remove(), action ? 8000 : 2200);
}

async function copyText(text, what = 'Copied') {
  try { await navigator.clipboard.writeText(text); toast(what); }
  catch { toast('The browser blocked copying. Select the text and copy it yourself.'); }
}

function download(name, text, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Work is kept in this browser only, so a reload does not lose it.
const storage = {
  key: 'work:' + document.title,
  load() { try { return JSON.parse(localStorage.getItem(this.key)); } catch { return null; } },
  save(value) { try { localStorage.setItem(this.key, JSON.stringify(value)); } catch { /* private mode */ } },
};

// "Example" and "Clear" both replace the work, so both can be undone.
function setupReset({ get, set, example, blank }) {
  const replace = (next, text) => () => {
    const before = structuredClone(get());
    set(structuredClone(next));
    toast(text, { label: 'Undo', run: () => set(before) });
  };
  $('example').addEventListener('click', replace(example, 'Example loaded'));
  $('clear').addEventListener('click', replace(blank, 'Cleared'));
}

// The Export button opens a sheet: pick a format, see the result, copy or download it.
function setupExport(getExport) {
  let current = 0;
  const sheet = h('div', { id: 'sheet', popover: 'auto', 'aria-label': 'Export' });
  document.body.append(sheet);
  const draw = () => {
    const { formats, note } = getExport();
    const f = formats[current] || formats[0];
    sheet.replaceChildren(...[
      formats.length > 1 && segmented(formats.map((x, i) => [i, x.label]), current, (i) => { current = i; draw(); }, 'Format'),
      h('pre', { class: 'code', tabindex: 0 }, f.text || 'Nothing to export yet.'),
      h('div', { class: 'foot' }, h('p', { class: 'note' }, note || ''),
        h('button', { class: 'btn', disabled: !f.text, onclick: () => copyText(f.text) }, icon('copy'), 'Copy'),
        h('button', { class: 'btn main', disabled: !f.text, onclick: () => download(f.file, f.text, f.type) }, icon('download'), 'Download')),
    ].filter(Boolean));
  };
  sheet.addEventListener('beforetoggle', (e) => { if (e.newState === 'open') draw(); });
  $('export').setAttribute('popovertarget', 'sheet');
}

function segmented(options, value, onpick, label, look = 'seg') {
  return h('div', { class: look, role: 'group', 'aria-label': label }, options.map(([v, text]) =>
    h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: () => {
      // Picking redraws the group, so the focus goes back to the chosen button.
      onpick(v);
      document.querySelector(`[aria-label="${label}"] [aria-pressed=true]`)?.focus();
    } }, text)));
}

// Opens a text file through a button, or by dropping it on the field.
function setupFile(button, field, onload) {
  const read = async (file) => { if (file) { field.value = await file.text(); onload(); } };
  const input = h('input', { type: 'file', accept: '.csv,.tsv,.txt,.xml', hidden: true, onchange: (e) => { read(e.target.files[0]); e.target.value = ''; } });
  button.after(input);
  button.addEventListener('click', () => input.click());
  field.addEventListener('dragover', (e) => e.preventDefault());
  field.addEventListener('drop', (e) => { if (e.dataTransfer.files[0]) { e.preventDefault(); read(e.dataTransfer.files[0]); } });
}

for (const el of document.querySelectorAll('[data-icon]')) el.prepend(icon(el.dataset.icon));

// Follows the system until the visitor picks light or dark.
function renderMode() {
  const root = document.documentElement;
  const now = root.dataset.mode || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  $('mode').replaceChildren(...[['light', 'sun', 'Light'], ['dark', 'moon', 'Dark']].map(([value, picture, text]) =>
    h('button', { type: 'button', 'aria-pressed': String(value === now), onclick: () => {
      root.dataset.mode = value;
      try { localStorage.setItem('mode', value); } catch { /* storage is blocked */ }
      renderMode();
      $('mode').querySelector('[aria-pressed=true]').focus();
    } }, icon(picture), h('span', {}, text))));
}
renderMode();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', renderMode);
