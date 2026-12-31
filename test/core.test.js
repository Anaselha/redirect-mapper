const test = require('node:test');
const assert = require('node:assert/strict');
const { parseList, matchUrls, toHtaccess, toNginx, toCsv } = require('../core.js');

const map = (a, b, o) => matchUrls(parseList(a).urls, parseList(b).urls, o);

test('drops duplicates that differ only by a trailing slash and reports bad lines', () => {
  const { urls, rejected } = parseList('/a\n/a/\nnot a url\n\nhttps://x.com/b');
  assert.deepEqual(urls.map((u) => u.key), ['/a', '/b']);
  assert.deepEqual(rejected, ['not a url']);
});

test('matches a renamed slug to the closest new page', () => {
  const [row] = map('/services/roof-repair.html', '/contact\n/roofing/roof-repair\n/roofing/roof-cleaning');
  assert.equal(row.to.key, '/roofing/roof-repair');
  assert.equal(row.status, 'match');
});

test('ignores accents when comparing slugs', () => {
  const [row] = map('/r%C3%A9novation-cuisine', '/renovation-cuisine\n/blog');
  assert.equal(row.to.key, '/renovation-cuisine');
  assert.equal(row.status, 'match');
});

test('leaves unrelated pages unmatched', () => {
  assert.equal(map('/privacy-policy', '/shoes/red-sneakers')[0].status, 'none');
});

test('an unchanged URL gets no rule', () => {
  const rows = map('/about/', '/about');
  assert.equal(rows[0].status, 'same');
  assert.equal(toHtaccess(rows), '');
});

test('the same path on a new domain is redirected', () => {
  const rows = map('https://old.com/about', 'https://new.com/about');
  assert.equal(toHtaccess(rows), 'RedirectMatch 301 "^/about/?$" "https://new.com/about"');
});

test('htaccess rules are anchored and regex characters escaped', () => {
  assert.equal(toHtaccess(map('/red-shoes.html', '/red-shoes')), 'RedirectMatch 301 "^/red-shoes\\.html/?$" "/red-shoes"');
});

test('nginx covers both slash variants with exact locations', () => {
  assert.equal(toNginx(map('/red-shoes.html', '/red-shoes')),
    'location = "/red-shoes.html" { return 301 "/red-shoes"; }\nlocation = "/red-shoes.html/" { return 301 "/red-shoes"; }');
});

test('nginx never emits the same location twice', () => {
  const out = toNginx(map('/red-shoes.html?a=1\n/red-shoes.html?a=2', '/red-shoes'));
  assert.equal(out.split('\n').length, 2);
});

test('csv keeps query strings', () => {
  assert.match(toCsv(map('/red-shoes.php?id=4', '/red-shoes')), /\n\/red-shoes\.php\?id=4,\/red-shoes,301,/);
});
