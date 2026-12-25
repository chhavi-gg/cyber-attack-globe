// Plain maths with no three.js, so it can be tested in Node.
const RAD = Math.PI / 180;

// Latitude and longitude to a point on a ball. +Y is north, longitude 0 faces +Z.
export function toPoint(lat, lon, radius = 1) {
  const c = Math.cos(lat * RAD) * radius;
  return [c * Math.sin(lon * RAD), Math.sin(lat * RAD) * radius, c * Math.cos(lon * RAD)];
}

// Several attacks can share a city. Push their lights apart until each can be clicked.
export function spread(points, gap = 0.032, rounds = 60) {
  const out = points.map(([x, y, z], i) => unit([x + 1e-4 * Math.sin(i * 7), y + 1e-4 * Math.cos(i * 5), z + 1e-4 * Math.sin(i * 3)]));
  for (let r = 0; r < rounds; r++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const d = out[i].map((v, k) => out[j][k] - v), length = Math.hypot(...d);
      if (length >= gap) continue;
      const push = (gap - length) / 2 / length;
      out[i] = unit(out[i].map((v, k) => v - d[k] * push));
      out[j] = unit(out[j].map((v, k) => v + d[k] * push));
      moved = true;
    }
    if (!moved) break;
  }
  return out;
}
const unit = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };

// month is 0 to 11, or null for the whole year. kinds is a Set of the kinds to show.
export function isShown(attack, month, kinds) {
  return kinds.has(attack.kind) && (month === null || Number(attack.date.slice(5, 7)) - 1 === month);
}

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
