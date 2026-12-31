(function (root) {
  'use strict';

  const NOISE = new Set(['html', 'htm', 'php', 'asp', 'aspx', 'index', 'www', 'the', 'a', 'and', 'of', 'to', 'for', 'in',
    'de', 'la', 'le', 'les', 'du', 'des', 'et', 'en', 'un', 'une', 'pour']);

  const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function decode(s) {
    try { return decodeURIComponent(s); } catch { return s; }
  }

  // Accepts full URLs or bare paths. Returns null for a line that is neither.
  function parseUrl(line) {
    const raw = line.trim();
    if (!raw) return null;
    const absolute = /^https?:\/\//i.test(raw);
    if (!absolute && !raw.startsWith('/')) return null;
    let u;
    try { u = new URL(raw, 'http://relative.invalid'); } catch { return null; }
    const path = decode(u.pathname);
    const key = path.length > 1 ? path.replace(/\/+$/, '') || '/' : path;
    const segments = key.split('/').filter(Boolean);
    const tokens = (s) => fold(s).split(/[^\p{L}\p{N}]+/u).filter((t) => t && !NOISE.has(t));
    return {
      raw, path, key, host: absolute ? u.host : '', origin: absolute ? u.origin : '',
      query: u.search, encodedPath: u.pathname,
      tokens: new Set(tokens(segments.join(' '))),
      last: new Set(tokens(segments[segments.length - 1] || '')),
      grams: trigrams(tokens(segments[segments.length - 1] || '').join('-')),
    };
  }

  function parseList(text) {
    const seen = new Set();
    const urls = [];
    const rejected = [];
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const u = parseUrl(line);
      if (!u) { rejected.push(line.trim()); continue; }
      const id = u.key + u.query;
      if (!seen.has(id)) { seen.add(id); urls.push(u); }
    }
    return { urls, rejected };
  }

  function trigrams(s) {
    const out = new Set();
    const padded = `  ${s} `;
    if (s) for (let i = 0; i < padded.length - 2; i++) out.add(padded.slice(i, i + 3));
    return out;
  }

  function dice(a, b) {
    if (!a.size || !b.size) return 0;
    let shared = 0;
    for (const x of a) if (b.has(x)) shared++;
    return (2 * shared) / (a.size + b.size);
  }

  // The last segment carries most of the meaning of a URL, so it weighs more than its folders.
  const similarity = (a, b) => 0.45 * dice(a.last, b.last) + 0.35 * dice(a.grams, b.grams) + 0.2 * dice(a.tokens, b.tokens);

  // status: same (URL survives), match, review (weak match), none
  function matchUrls(oldUrls, newUrls, { threshold = 0.6, floor = 0.3 } = {}) {
    const byKey = new Map(newUrls.map((u) => [u.key, u]));
    return oldUrls.map((from) => {
      const same = byKey.get(from.key);
      if (same) {
        const moved = from.host && same.host && from.host !== same.host;
        return { from, to: same, score: 1, status: moved ? 'match' : 'same' };
      }
      let best = null;
      let score = 0;
      for (const to of newUrls) {
        const s = similarity(from, to);
        if (s > score) { score = s; best = to; }
      }
      if (score < floor) return { from, to: null, score, status: 'none' };
      return { from, to: best, score, status: score >= threshold ? 'match' : 'review' };
    });
  }

  const redirects = (rows) => rows.filter((r) => r.to && r.status !== 'same');
  const crossDomain = (r) => r.from.host && r.to.host && r.from.host !== r.to.host;

  const regexEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // Apache matches the decoded path and re-encodes the target, so both sides stay decoded.
  // RedirectMatch is anchored because plain "Redirect" also catches every child path.
  function toHtaccess(rows) {
    return dedupeByPath(redirects(rows)).map((r) => {
      const from = r.from.key === '/' ? '^/$' : `^${regexEscape(r.from.key)}/?$`;
      const to = (crossDomain(r) ? r.to.origin : '') + r.to.path.replace(/\$/g, '\\$') + r.to.query;
      return `RedirectMatch 301 "${from.replace(/"/g, '\\"')}" "${to.replace(/"/g, '%22')}"`;
    }).join('\n');
  }

  function toNginx(rows) {
    const quote = (s) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    return dedupeByPath(redirects(rows)).flatMap((r) => {
      const to = ((crossDomain(r) ? r.to.origin : '') + r.to.encodedPath + r.to.query).replace(/\$/g, '%24');
      const paths = r.from.key === '/' ? ['/'] : [r.from.key, r.from.key + '/'];
      return paths.map((p) => `location = ${quote(p)} { return 301 ${quote(to)}; }`);
    }).join('\n');
  }

  function toCsv(rows) {
    const cell = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const lines = redirects(rows).map((r) => [
      r.from.encodedPath + r.from.query,
      (crossDomain(r) ? r.to.origin : '') + r.to.encodedPath + r.to.query,
      '301', Math.round(r.score * 100), r.status,
    ].map(String).map(cell).join(','));
    return ['source,target,code,confidence,status', ...lines].join('\n');
  }

  // Server rules match on the path only, so two old URLs that differ by query string would clash.
  function dedupeByPath(rows) {
    const seen = new Set();
    return rows.filter((r) => !seen.has(r.from.key) && seen.add(r.from.key));
  }

  const api = { fold, parseUrl, parseList, similarity, matchUrls, toHtaccess, toNginx, toCsv };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(typeof self !== 'undefined' ? self : this);
