// Makes data/borders.json: the outline of every country, from Natural Earth 1:10m (public domain).
// Run: node tools/borders.mjs countries.json   (the Natural Earth 1:10m countries as GeoJSON, in its version for India)
import { readFileSync, writeFileSync } from 'node:fs';
import { inside } from '../src/geo.js';

const { features } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const round = (v) => Math.round(v * 100) / 100, RAD = Math.PI / 180;
const area = (ring) => { let a = 0; for (let i = 0; i < ring.length; i += 2) { const j = (i + 2) % ring.length; a += ring[i] * ring[j + 1] - ring[j] * ring[i + 1]; } return Math.abs(a / 2) * Math.cos(ring[1] * RAD); };
const middle = (ring) => { let x = 0, y = 0, t = 0; for (let i = 0; i < ring.length; i += 2) { const j = (i + 2) % ring.length, c = ring[i] * ring[j + 1] - ring[j] * ring[i + 1]; x += (ring[i] + ring[j]) * c; y += (ring[i + 1] + ring[j + 1]) * c; t += 3 * c; } return [x / t, y / t]; };
const apart = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos(((a[1] + b[1]) / 2) * RAD), a[1] - b[1]);

// Neighbours share a border, so both sides must lose the same points. Cut every ring where borders meet,
// then thin each piece in one fixed direction.
const beside = new Map(), key = (x, y) => `${x},${y}`;
function meet(r) { const n = r.length; for (let i = 0; i < n; i += 2) { const k = key(r[i], r[i + 1]); if (!beside.has(k)) beside.set(k, new Set()); beside.get(k).add(key(r[(i + 2) % n], r[(i + 3) % n])).add(key(r[(i - 2 + n) % n], r[(i - 1 + n) % n])); } }
function thin(points) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let most = 0, at = 0;
  points.forEach((p, i) => { const d = long ? Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / long : Math.hypot(p[0] - a[0], p[1] - a[1]); if (d > most) { most = d; at = i; } });
  return most < 0.02 ? [a, b] : [...thin(points.slice(0, at + 1)).slice(0, -1), ...thin(points.slice(at))];
}
function lighter(r) {
  const points = r.reduce((l, v, i) => (i % 2 ? l.at(-1).push(v) : l.push([v]), l), []), joint = (p) => beside.get(key(...p)).size > 2;
  let start = points.findIndex(joint);
  if (start < 0) start = points.reduce((b, p, i) => (p[0] < points[b][0] || (p[0] === points[b][0] && p[1] < points[b][1]) ? i : b), 0);
  const loop = [...points.slice(start), ...points.slice(0, start), points[start]], out = [];
  for (let i = 0; i < loop.length - 1;) {
    let j = i + 1;
    while (j < loop.length - 1 && !joint(loop[j])) j++;
    const piece = loop.slice(i, j + 1), turn = piece[0][0] - piece.at(-1)[0] || piece[0][1] - piece.at(-1)[1] || piece[1][0] - piece.at(-2)[0] || piece[1][1] - piece.at(-2)[1];
    out.push(...(turn > 0 ? thin(piece.reverse()).reverse() : thin(piece)).slice(0, -1));
    i = j;
  }
  return out.flat();
}

const out = {};
// Some far islands are separate entries with the code of their country, so put them together first.
const whole = new Map();
for (const f of features) {
  const id = f.properties.ISO_A2_EH;
  if (!/^[A-Z]{2}$/.test(id) || id === 'AQ') continue;
  whole.set(id, [...(whole.get(id) ?? []), ...(f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)]);
}
for (const [id, polygons] of whole) {
  const flat = (ring) => { const r = []; for (const [x, y] of ring) { const a = round(x), b = round(y); if (r.at(-2) !== a || r.at(-1) !== b) r.push(a, b); } if (r[0] === r.at(-2) && r[1] === r.at(-1)) r.length -= 2; return r; };
  // The largest piece first. Specks smaller than a dot are left out.
  const pieces = polygons.map((p) => p.map(flat).filter((r) => r.length >= 6)).filter((p) => p.length).map((p) => ({ p, a: area(p[0]) })).sort((a, b) => b.a - a.a).filter((q, i) => i === 0 || q.a > 0.004);
  if (!pieces.length) continue;
  const first = middle(pieces[0].p[0]);
  let reach = 0;
  for (let i = 0; i < pieces[0].p[0].length; i += 2) reach = Math.max(reach, apart(first, [pieces[0].p[0][i], pieces[0].p[0][i + 1]]));
  // "main" pieces are the ones near the largest: Hokkaido belongs with Honshu, but Alaska is too far from the other states.
  const main = pieces.filter((q, i) => i === 0 || (q.a > pieces[0].a * 0.02 && apart(first, middle(q.p[0])) < reach * 1.65));
  const rest = pieces.filter((q) => !main.includes(q)), rings = [...main, ...rest].flatMap((q) => q.p);
  let at = first;
  if (!inside(pieces[0].p, ...at)) { // a bent country: take the point furthest from its edge
    let best = -1; const r = pieces[0].p[0], xs = r.filter((_, i) => i % 2 === 0), ys = r.filter((_, i) => i % 2);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (let i = 1; i < 30; i++) for (let j = 1; j < 30; j++) { const p = [x0 + (x1 - x0) * i / 30, y0 + (y1 - y0) * j / 30]; if (!inside(pieces[0].p, ...p)) continue; let near = 1e9; for (let k = 0; k < r.length; k += 2) near = Math.min(near, apart(p, [r[k], r[k + 1]])); if (near > best) { best = near; at = p; } }
  }
  out[id] = { at: at.map(round), main: main.reduce((n, q) => n + q.p.length, 0), rings };
}
for (const c of Object.values(out)) c.rings.forEach(meet);
for (const c of Object.values(out)) c.rings = c.rings.map((r) => { const l = lighter(r); return l.length >= 6 ? l : r; });
writeFileSync(new URL('../data/borders.json', import.meta.url), JSON.stringify(out));
console.log(Object.keys(out).length, 'countries');
