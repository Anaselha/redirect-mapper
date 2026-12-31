const EXAMPLE = {
  old: '/services/roof-repair.html\n/services/gutter-cleaning.html\n/about-us.php\n/blog/2021/how-to-spot-a-leak\n/blog/2022/choosing-roof-tiles\n/contact\n/team/history\n/promo-black-friday',
  new: '/roofing/roof-repair\n/roofing/gutter-cleaning\n/about\n/guides/spot-a-roof-leak\n/guides/choosing-roof-tiles\n/contact\n/quote',
  strict: 0.6, choices: {},
};
const BLANK = { old: '', new: '', strict: 0.6, choices: {} };

let state = storage.load() || structuredClone(EXAMPLE);
let rows = [];
let targets = [];
const idOf = (row) => row.from.key + row.from.query;

function compute() {
  const oldList = Core.parseList(state.old);
  const newList = Core.parseList(state.new);
  targets = newList.urls;
  // A choice made by hand always beats the automatic match.
  rows = Core.matchUrls(oldList.urls, targets, { threshold: state.strict }).map((row) => {
    const choice = state.choices[idOf(row)];
    if (choice === undefined) return row;
    if (choice === '') return { ...row, to: null, status: 'none' };
    const wanted = Core.parseUrl(choice);
    const to = targets.find((t) => t.key === wanted?.key) || wanted;
    return to ? { ...row, to, status: to.key === row.from.key && !to.host ? 'same' : 'match', manual: true } : row;
  });
  return [oldList, newList];
}

function render() {
  const [oldList, newList] = compute();
  for (const [el, list] of [[$('oldCount'), oldList], [$('newCount'), newList]]) {
    el.textContent = list.rejected.length ? `${list.urls.length} read, ${list.rejected.length} not a URL` : list.urls.length || '';
    el.classList.toggle('bad', list.rejected.length > 0);
  }
  const strict = segmented([[0.45, 'Loose'], [0.6, 'Normal'], [0.75, 'Strict']], state.strict, (v) => { state.strict = v; render(); }, 'Matching');
  $('targets').replaceChildren(...targets.map((t) => h('option', { value: t.host ? t.raw : t.path })));
  storage.save(state);
  if (!oldList.urls.length || !targets.length) {
    $('result').replaceChildren(h('div', { class: 'empty' }, h('h2', {}, 'Paste both lists to see the pairs'),
      h('p', {}, 'Export the URLs from your crawler, your sitemap or Search Console. One per line, in any order.')));
    return;
  }
  const of = (status) => rows.filter((r) => r.status === status);
  const toCheck = of('review').length;
  const lost = of('none').length;
  $('result').replaceChildren(
    h('div', { class: 'head' }, h('div', {}, h('h2', {}, `${of('match').length} of ${rows.length - of('same').length} redirects ready`), h('p', { class: 'note' }, [toCheck && `${toCheck} to check`, lost && `${lost} without a new page`].filter(Boolean).join(', ') || 'Every page that moved has a destination.')),
      h('div', {}, h('span', { class: 'label' }, 'Matching'), strict)),
    h('div', { class: 'meter', 'aria-hidden': 'true' }, [['match', 'accent'], ['review', 'field-line'], ['none', 'line']].map(([s, c]) => of(s).length > 0 && h('i', { style: `--n:${of(s).length};--c:var(--${c})` }))),
    group('Check these', 'The names are close, but not close enough to be sure.', of('review')),
    group('No new page found', 'Choose a destination, or leave it empty and the old URL will return a 404.', of('none')),
    group('Ready', '', of('match')),
    group('Unchanged', 'Same address on both sites, so no redirect.', of('same')));
}

function group(title, note, list) {
  if (!list.length) return '';
  return h('section', { class: 'pairs' }, h('h3', {}, title, h('span', { class: 'num' }, list.length)), note && h('p', { class: 'note' }, note),
    h('ul', {}, list.map(renderRow)));
}

// Words found on both sides are highlighted: they are the reason for the match.
function highlight(from, to) {
  return from.path.split(/([^\p{L}\p{N}]+)/u).map((part) => (to && part && to.tokens.has(Core.fold(part)) ? h('mark', {}, part) : part));
}

function renderRow(row) {
  const { from, to, status } = row;
  const url = h('span', { class: 'url' }, highlight(from, to), from.query);
  if (status === 'same') return h('li', { class: 'pair same' }, url);
  const input = h('input', { list: 'targets', value: to ? (to.host ? to.raw : to.path + to.query) : '', placeholder: 'Choose a new page', 'aria-label': 'New page for ' + from.path, spellcheck: 'false',
    onchange: (e) => {
      const v = e.target.value.trim();
      if (v && !Core.parseUrl(v)) { toast('Start the address with / or https://'); e.target.setAttribute('aria-invalid', 'true'); return; }
      choose(row, v);
    } });
  return h('li', { class: 'pair ' + status }, url, icon('arrow'), input,
    status === 'review' ? h('button', { class: 'btn main accept', onclick: () => choose(row, input.value, true) }, icon('check'), 'Confirm')
      : h('span', { class: 'state note num' }, status === 'none' ? '404' : row.manual ? 'Set by you' : Math.round(row.score * 100) + '% alike'));
}

function choose(row, value, next) {
  state.choices[idOf(row)] = value;
  render();
  if (next) document.querySelector('.accept')?.focus();
}

function set(next) {
  state = next;
  $('old').value = state.old;
  $('new').value = state.new;
  render();
}

for (const key of ['old', 'new']) $(key).addEventListener('input', () => { state[key] = $(key).value; render(); });
setupReset({ get: () => state, set, example: EXAMPLE, blank: BLANK });
setupExport(() => {
  const open = rows.filter((r) => r.status === 'review').length;
  return {
    formats: [
      { label: 'Apache', file: 'redirects.htaccess.txt', text: Core.toHtaccess(rows) },
      { label: 'nginx', file: 'redirects.conf', text: Core.toNginx(rows) },
      { label: 'CSV', file: 'redirects.csv', type: 'text/csv', text: rows.some((r) => r.to && r.status !== 'same') ? Core.toCsv(rows) : '' },
    ],
    note: open ? `Includes ${open} you have not confirmed.` : '',
  };
});
set(state);
