// Plain maths with no three.js, so it can be tested in Node.
const RAD = Math.PI / 180;

// Latitude and longitude to a point on a ball. +Y is north, longitude 0 faces +Z.
export function toPoint(lat, lon, radius = 1) {
  const c = Math.cos(lat * RAD) * radius;
  return [c * Math.sin(lon * RAD), Math.sin(lat * RAD) * radius, c * Math.cos(lon * RAD)];
}

// Is a point inside a country? Each ring is a flat list: longitude, latitude, longitude, latitude.
// A ring inside a ring is a hole, so crossing an even number of edges means outside.
export function inside(rings, lon, lat) {
  let odd = false;
  for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    if (r[i + 1] > lat !== r[j + 1] > lat && lon < ((r[j] - r[i]) * (lat - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) odd = !odd;
  }
  return odd;
}
export const edges = (rings) => { const b = [180, 90, -180, -90]; for (const r of rings) for (let i = 0; i < r.length; i += 2) { b[0] = Math.min(b[0], r[i]); b[1] = Math.min(b[1], r[i + 1]); b[2] = Math.max(b[2], r[i]); b[3] = Math.max(b[3], r[i + 1]); } return b; };

// The dots of a country in the world view: a tidy honeycomb, filled from the middle. Steps are 1 apart.
export function honeycomb(count) {
  const size = Math.ceil(Math.sqrt(count)) + 1, cells = [];
  for (let q = -size; q <= size; q++) for (let r = -size; r <= size; r++) cells.push([q + r / 2, r * Math.sqrt(3) / 2]);
  return cells.sort((a, b) => Math.round((Math.hypot(...a) - Math.hypot(...b)) * 1e6) || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0])).slice(0, count);
}
// How many dots stand for a number of reports. It grows slowly, so 800 reports don't hide a continent.
export const dotsFor = (reports) => Math.min(19, reports, Math.round(Math.sqrt(reports) * 1.6));
// Share the dots between kinds in proportion to their reports. counts: [[kind, reports], ...]
export function share(counts, dots) {
  const total = counts.reduce((n, c) => n + c[1], 0), out = [];
  for (let i = 0; i < dots; i++) { let t = ((i + 0.5) / dots) * total; out.push(counts.find((c) => (t -= c[1]) <= 0)[0]); }
  return out;
}

// Spread points evenly inside a country. They start far apart, then each moves to the middle of the land nearest to it.
// This shows how many reports there are. It says nothing about where in the country they happened.
export function spreadInside(rings, count) {
  const [x0, y0, x1, y1] = edges(rings), land = [], shrink = Math.max(0.15, Math.cos(((y0 + y1) / 2) * RAD));
  const goal = Math.min(6000, Math.max(1500, count * 5));
  let step = Math.sqrt(((x1 - x0) * shrink * (y1 - y0)) / goal);
  for (let tries = 0; tries < 6; tries++, step *= 0.8) {
    land.length = 0;
    for (let lat = y0 + step / 2; lat < y1; lat += step) for (let lon = x0 + step / 2; lon < x1; lon += step / Math.max(0.1, Math.cos(lat * RAD))) if (inside(rings, lon, lat)) land.push(toPoint(lat, lon));
    if (land.length >= Math.max(300, count * 3)) break;
  }
  if (!land.length) return [];
  const gap = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const far = land.map(() => Infinity), points = [];
  let next = 0;
  while (points.length < count) {
    const p = land[next];
    points.push([...p]);
    let most = -1;
    for (let i = 0; i < land.length; i++) { far[i] = Math.min(far[i], gap(land[i], p)); if (far[i] > most) { most = far[i]; next = i; } }
  }
  for (let round = 0; round < 5; round++) {
    const sum = points.map(() => [0, 0, 0, 0]);
    for (const l of land) {
      let best = 0, least = Infinity;
      for (let k = 0; k < points.length; k++) { const g = gap(l, points[k]); if (g < least) { least = g; best = k; } }
      const s = sum[best]; s[0] += l[0]; s[1] += l[1]; s[2] += l[2]; s[3]++;
    }
    sum.forEach((s, k) => { if (s[3]) { const long = Math.hypot(s[0], s[1], s[2]); points[k] = [s[0] / long, s[1] / long, s[2] / long]; } });
  }
  // On a curved coast the middle can fall in the sea. Move those points back to the nearest land.
  return points.map((p) => { const [lat, lon] = toPlace(p); return inside(rings, lon, lat) ? p : [...land.reduce((a, l) => (gap(l, p) < gap(a, p) ? l : a))]; });
}
export const toPlace = ([x, y, z]) => [Math.asin(y / Math.hypot(x, y, z)) / RAD, Math.atan2(x, z) / RAD]; // latitude, longitude

// Every filter in one place. A value of null means "any".
export function matches(r, f) {
  return f.kinds.has(r.kind) && (f.month === null || Number(r.date.slice(5, 7)) - 1 === f.month) && inScope(r, f)
    && (!f.country || r.country === f.country) && (!f.sector || (r.sector ?? 'Not given') === f.sector)
    && (!f.group || r.group === f.group) && (!f.address || r.address === true) && (!f.words || f.words.every((w) => r.text.includes(w)));
}
export const inScope = (r, f) => (r.review ? f.review : !f.strong || r.strong === true);
// For search: small letters, no accents.
export const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function countByMonth(attacks) {
  const counts = Array(12).fill(0);
  for (const a of attacks) counts[Number(a.date.slice(5, 7)) - 1]++;
  return counts;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (i) => MONTHS[i];
export function longDate(date) {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}
// A day is shown only when the source gives one.
export const showDate = (r) => (r.monthOnly ? `${MONTHS[Number(r.date.slice(5, 7)) - 1]} 2026 (day unknown)` : longDate(r.date));
export const shortDate = (r) => (r.monthOnly ? MONTHS[Number(r.date.slice(5, 7)) - 1] : longDate(r.date).replace(' 2026', ''));
