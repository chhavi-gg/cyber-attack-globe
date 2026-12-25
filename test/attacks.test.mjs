import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toPoint, spread, isShown, countByMonth, longDate } from '../src/geo.js';
import { KINDS } from '../src/kinds.js';

const attacks = JSON.parse(readFileSync(new URL('../data/attacks.json', import.meta.url)));
const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} is not ${b}`));

test('known places land where they should', () => {
  near(toPoint(0, 0), [0, 0, 1]);
  near(toPoint(90, 0), [0, 1, 0]);
  near(toPoint(0, 90), [1, 0, 0]);
  near(toPoint(0, -90, 2), [-2, 0, 0]);
});
test('every attack happened in 2026 and is complete', () => {
  for (const a of attacks) {
    assert.match(a.date, /^2026-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, a.who);
    assert.ok(KINDS[a.kind], `${a.who}: ${a.kind}`);
    assert.ok(Math.abs(a.lat) <= 90 && Math.abs(a.lon) <= 180, a.who);
    assert.ok(a.who && a.place && a.what && a.source, a.who);
    assert.equal(new URL(a.url).protocol, 'https:', a.who);
  }
});
test('no attack is listed twice', () => assert.equal(new Set(attacks.map((a) => a.who + a.date)).size, attacks.length));
test('attacks are in date order', () => assert.ok(attacks.every((a, i) => !i || a.date >= attacks[i - 1].date)));
test('lights in one city are pushed apart but stay near it', () => {
  const start = attacks.map((a) => toPoint(a.lat, a.lon)), end = spread(start);
  const far = (a, b) => Math.hypot(...a.map((v, k) => v - b[k]));
  for (let i = 0; i < end.length; i++) {
    assert.ok(far(start[i], end[i]) < 0.12, `${attacks[i].who} moved ${far(start[i], end[i])}`);
    for (let j = 0; j < i; j++) assert.ok(far(end[i], end[j]) > 0.022, `${attacks[i].who} and ${attacks[j].who}`);
  }
});
test('month and kind filters', () => {
  const all = new Set(Object.keys(KINDS)), counts = countByMonth(attacks);
  assert.equal(counts.reduce((a, b) => a + b), attacks.length);
  assert.equal(attacks.filter((a) => isShown(a, 11, all)).length, counts[11]);
  assert.equal(attacks.filter((a) => isShown(a, null, new Set())).length, 0);
  assert.equal(longDate('2026-03-01'), '1 March 2026');
});
