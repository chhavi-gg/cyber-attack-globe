import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toPoint, toPlace, inside, honeycomb, dotsFor, share, spreadInside, matches, plain, countByMonth, longDate, showDate } from '../src/geo.js';
import { KINDS } from '../src/kinds.js';
import { DATES, SPOTS, TIERS, CHECKS, countryName, impactText, safe } from '../src/card.js';
import { sectorGroup, countryCode } from '../tools/clean.mjs';

const text = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), read = (path) => JSON.parse(text(path));
const archive = read('data/attacks.json'), backed = read('data/reports.json'), review = read('data/review.json'), borders = read('data/borders.json'), original = read('test/original-78.json');
const reports = [...backed, ...review], byId = new Map(archive.map((a) => [a.id, a]));
const details = Object.assign({}, ...Array.from({ length: 12 }, (_, i) => read(`data/details/${String(i + 1).padStart(2, '0')}.json`)));
const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} is not ${b}`));
const all = { kinds: new Set(Object.keys(KINDS)), month: null, review: true };
const count = (f) => reports.filter((r) => matches({ ...r, text: plain(`${r.who} ${r.place}`) }, { ...all, ...f })).length;

test('known places land where they should', () => {
  near(toPoint(0, 0), [0, 0, 1]);
  near(toPoint(90, 0), [0, 1, 0]);
  near(toPoint(0, 90), [1, 0, 0]);
  near(toPoint(0, -90, 2), [-2, 0, 0]);
});
test('the full file is complete and valid', () => {
  assert.equal(byId.size, archive.length, 'an id is used twice');
  for (const a of archive) {
    assert.match(a.date, /^2026-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, a.id);
    assert.ok(a.date <= '2026-12-27', a.id);
    assert.ok(KINDS[a.kind], a.id);
    assert.ok(Number.isFinite(a.lat) && Number.isFinite(a.lon) && Math.abs(a.lat) <= 90 && Math.abs(a.lon) <= 180, a.id);
    assert.ok(a.who && a.place && a.what && a.source && safe(a.url), a.id);
  }
});
test('nothing was lost or changed on the way to the page', () => {
  assert.equal(reports.length, archive.length);
  for (const r of reports) {
    const a = byId.get(r.id), d = details[r.id];
    assert.deepEqual([r.who, r.date, r.kind, r.lat, r.lon], [a.who, a.date, a.kind, a.lat, a.lon]);
    assert.deepEqual([d.what, d.source, d.url, d.blamed ?? ''], [a.what, a.source, a.url, a.blamed ?? '']);
    assert.equal(r.review === true, !a.source_checked_publication_layer, r.id);
    assert.equal(r.strong === true, !a.publication_review_required, r.id);
  }
});
test('the first 78 stories are all still here', () => {
  const now = new Map(archive.filter((a) => a.dataset === 'existing').map((a) => [a.who + a.date, a]));
  assert.equal(now.size, 78);
  for (const o of original) {
    const a = now.get(o.who + o.date);
    assert.ok(a, o.who);
    assert.deepEqual([a.what, a.place, a.lat, a.lon, a.kind, a.blamed], [o.what, o.place, o.lat, o.lon, o.kind, o.blamed], o.who);
    assert.ok(a.url === o.url || details[a.id].links.some((l) => l.url === o.url), `${o.who} lost its first source`);
  }
});
test('reports that need review stay out until asked for', () => {
  assert.equal(count({ review: false }), backed.length);
  assert.equal(count({ review: false, strong: true }), archive.filter((a) => !a.publication_review_required).length);
  assert.equal(count({}), archive.length);
  assert.ok(backed.every((r) => !r.review) && review.every((r) => r.review));
});
test('every date, place, evidence and link check has plain words', () => {
  for (const r of reports) {
    const d = details[r.id];
    assert.ok(DATES[d.basis], `date: ${d.basis}`);
    assert.ok(SPOTS[r.spot], `place: ${r.spot}`);
    assert.ok(TIERS[d.tier], `evidence: ${d.tier}`);
    assert.ok(CHECKS[d.check], `link: ${d.check}`);
    assert.ok(r.country && countryName(r.country) !== r.country, `${r.who}: ${r.country}`);
    if (d.impact) assert.doesNotMatch(impactText(d.impact), /undefined|NaN|_/, r.who);
    if (d.address) assert.ok(d.address.type && safe(d.address.url), r.who);
  }
});
test('a day is never made up', () => {
  for (const r of reports) assert.equal(showDate(r).includes('day unknown'), byId.get(r.id).date_precision === 'month', r.id);
  assert.equal(longDate('2026-03-01'), '1 March 2026');
});
test('a point on land finds its country', () => {
  const at = (lat, lon) => Object.keys(borders).find((c) => inside(borders[c].rings, lon, lat));
  for (const [lat, lon, code] of [[28.61, 77.21, 'IN'], [34.08, 74.8, 'IN'], [48.86, 2.35, 'FR'], [52.52, 13.4, 'DE'], [35.68, 139.69, 'JP'], [-29.6, 28.2, 'LS'], [61.2, -149.9, 'US']]) assert.equal(at(lat, lon), code);
  assert.equal(at(0, -30), undefined, 'the sea');
  for (const c in borders) near(toPlace(toPoint(borders[c].at[1], borders[c].at[0])), [borders[c].at[1], borders[c].at[0]]);
});
test('inside a country every report gets its own dot, on land', () => {
  const tally = new Map();
  for (const r of reports) tally.set(r.country, (tally.get(r.country) ?? 0) + 1);
  const bare = [...tally.keys()].filter((c) => !borders[c]);
  assert.ok(bare.length <= 2, `no outline: ${bare}`);
  for (const [code, n] of tally) {
    if (!borders[code]) continue;
    const dots = spreadInside(borders[code].rings.slice(0, borders[code].main), n);
    assert.equal(new Set(dots.map((p) => p.map((v) => v.toFixed(6)).join())).size, n, code);
    for (const p of dots) { const [lat, lon] = toPlace(p); assert.ok(inside(borders[code].rings, lon, lat), `${code} ${lat} ${lon}`); }
  }
});
test('honeycombs show more dots for more reports and keep the mix of kinds', () => {
  assert.equal(dotsFor(1), 1);
  assert.ok(dotsFor(832) === 19 && dotsFor(37) > dotsFor(10));
  for (const n of [1, 2, 7, 19]) assert.equal(new Set(honeycomb(n).map((c) => c.map((v) => v.toFixed(4)).join())).size, n);
  assert.deepEqual(share([['a', 30], ['b', 10]], 4), ['a', 'a', 'a', 'b']);
});
test('filters', () => {
  const months = countByMonth(reports);
  assert.equal(months.reduce((a, b) => a + b), reports.length);
  months.forEach((n, i) => assert.equal(count({ month: i }), n));
  assert.equal(count({ kinds: new Set() }), 0);
  assert.equal(count({ country: 'JP' }), reports.filter((r) => r.country === 'JP').length);
  assert.equal(count({ address: true }), archive.filter((a) => a.organization_location).length);
  assert.ok(count({ words: ['odido'] }) >= 1);
  assert.equal(count({ words: ['zzzz'] }), 0);
});
test('sectors and countries come from the source, not from a guess', () => {
  assert.equal(sectorGroup(''), undefined);
  assert.equal(sectorGroup('UNKNOWN'), undefined);
  assert.equal(sectorGroup('Q - Human health and social work activities'), 'Healthcare');
  assert.equal(sectorGroup('C - Manufacturing\nP - Education'), 'Several sectors');
  assert.equal(countryCode({ place: 'across France' }), 'FR');
});
test('the numbers on the data page are right', () => {
  const page = text('about.html'), says = (id) => Number(page.match(new RegExp(`data-n="${id}">([\\d,]+)`))[1].replace(',', ''));
  assert.deepEqual([says('all'), says('backed'), says('strong'), says('review')], [archive.length, backed.length, backed.filter((r) => r.strong).length, review.length]);
  assert.equal(archive.filter((a) => a.related_campaign === 'yotpo').length, 61);
  assert.equal(archive.filter((a) => a.organization_location).length, 68);
  assert.ok(page.includes('Data from Comparitech Ransomware Intelligence Platform'));
});
