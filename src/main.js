import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createEarth } from './earth.js';
import { createSky, createMoon, createSatellites } from './space.js';
import { createLand } from './land.js';
import { createDots } from './dots.js';
import { createLabel } from './label.js';
import { KINDS } from './kinds.js';
import { toPoint, toPlace, honeycomb, dotsFor, share, matches, inScope, plain, countByMonth, monthName, showDate, shortDate } from './geo.js';
import { createPanel } from './panel.js';
import { fillCard, createDeck, countryName, campaignName, safe } from './card.js';

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.xr.enabled = true;
$('view').append(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, 0.02, 250);
const orbit = new OrbitControls(camera, renderer.domElement);
Object.assign(orbit, { enableDamping: true, dampingFactor: 0.06, enablePan: false, minDistance: 1.14, maxDistance: 7, autoRotate: !calm, autoRotateSpeed: 0.35, rotateSpeed: 0.55 });

const load = async (path) => { const r = await fetch(path); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.json(); };
const ready = (list) => list.map((r) => Object.assign(r, { text: plain(`${r.who} ${r.place} ${countryName(r.country)} ${r.sector ?? ''} ${r.group ? campaignName(r.group) : ''}`) }));
const [first, borders] = await Promise.all([load('data/reports.json'), load('data/borders.json')]);
let reports = ready(first), reviewLoaded = false;
const waiting = new THREE.LoadingManager(() => document.body.classList.add('ready'));
const loader = new THREE.TextureLoader(waiting);
const large = innerWidth * devicePixelRatio > 1100 && renderer.capabilities.maxTextureSize >= 8192;

// The world group is what you hold in AR and VR. The sky stays far away.
const world = new THREE.Group();
const earth = createEarth(loader, large), sky = createSky(loader), moon = createMoon(loader);
const satellites = createSatellites(), label = createLabel();
const land = createLand(borders, earth, large ? 8192 : 4096), clusters = createDots(), inner = createDots();
const sun = new THREE.DirectionalLight('#fff4e2', 3.2);
world.add(earth.group, satellites.group, moon.mesh, land.group, clusters.points, inner.points);
scene.add(world, sky, sun, sun.target, new THREE.AmbientLight('#8fa9d8', 0.35), label.mesh);

// ---------- what is shown ----------
const filter = { month: null, until: null, kinds: new Set(Object.keys(KINDS)), strong: false, review: false, country: null, sector: null, group: null, address: false, words: null };
let list = [], selected = -1, telling = -1, pointed = null, area = null;
const WAITING = '#9aa6bd'; // reports that need review are grey, whatever their kind
const colorOf = (r) => (r.review ? WAITING : KINDS[r.kind].color);
const all = (f) => reports.map((r, i) => i).filter((i) => matches(reports[i], f));
const ofCountry = (code) => list.filter((i) => reports[i].country === code);
// Dots are a little larger on a large screen.
const sized = () => THREE.MathUtils.clamp(innerHeight / 800, 1, 1.3);
const unit = () => (renderer.xr.isPresenting ? 0.0022 : (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / innerHeight);

// ---------- the world view: one honeycomb for each country ----------
let hives = [], hiveSize = 0;
const anchors = new Map(); // some small places have no outline, so use the middle of their reports
function anchor(code) {
  if (!anchors.has(code)) {
    const c = land.get(code), own = reports.filter((r) => r.country === code), mean = (k) => own.reduce((n, r) => n + r[k], 0) / own.length;
    anchors.set(code, c ? toPoint(c.at[1], c.at[0]) : toPoint(mean('lat'), mean('lon')));
  }
  return anchors.get(code);
}
function buildHives() {
  const tally = new Map();
  for (const i of list) { const r = reports[i]; if (!r.country) continue; if (!tally.has(r.country)) tally.set(r.country, new Map()); const t = tally.get(r.country), c = r.review ? WAITING : KINDS[r.kind].color; t.set(c, (t.get(c) ?? 0) + 1); }
  const before = new Map(hives.map((h) => [h.code, h])), k = hiveSize = sized(), dots = [];
  hives = [...tally].map(([code, t]) => ({ code, n: [...t.values()].reduce((a, b) => a + b), t })).sort((a, b) => b.n - a.n).map(({ code, n, t }) => {
    const count = dotsFor(n), colors = share([...t].sort((a, b) => b[1] - a[1]), count), at = anchor(code), start = dots.length, shape = honeycomb(count), old = before.get(code);
    shape.forEach(([x, y], i) => dots.push({ at, aside: [x * 7.9 * k, y * 7.9 * k], color: colors[i], size: 3.1 * k, fade: old?.fade ?? 0 }));
    return { code, n, start, end: dots.length, radius: (Math.hypot(...shape.at(-1)) * 7.9 + 4) * k, fade: old?.fade ?? 0, shown: old?.shown ?? false };
  });
  clusters.set(dots, true);
}
// Where two honeycombs would overlap, only the larger one is drawn. Go closer and the other one appears.
const spots = [], eyeAt = new THREE.Vector3();
let tick = 0;
function thinHives(seconds, cam) {
  if (tick++ % 4 === 0) {
    const kept = [], u = unit();
    eyeAt.setFromMatrixPosition(cam.matrixWorld);
    hives.forEach((h, i) => {
      h.shown = false;
      if (area || !clusters.faces(h.start, cam)) return;
      const way = (spots[i] ??= new THREE.Vector3());
      clusters.position(h.start, cam, way).sub(eyeAt).normalize();
      if (kept.some((o) => way.angleTo(spots[o]) < (hives[o].radius + h.radius + (h.fade > 0.5 ? 0 : 3)) * u)) return;
      h.shown = true;
      kept.push(i);
    });
  }
  for (const h of hives) {
    const to = h.shown ? 1 : 0;
    if (h.fade === to) continue;
    h.fade = to ? Math.min(1, h.fade + seconds * 4) : Math.max(0, h.fade - seconds * 5);
    for (let i = h.start; i < h.end; i++) clusters.fadeTo(i, h.fade);
  }
}

// ---------- inside a country: one dot for each report ----------
let dotOf = new Map();
function buildInner(still) {
  dotOf = new Map();
  if (!area) return inner.set([], true);
  // A report keeps its place when you change the month, so work with every report of the country.
  const own = reports.map((r, i) => i).filter((i) => reports[i].country === area.code && inScope(reports[i], filter)), middle = anchor(area.code), k = sized();
  let places = land.spread(area.code, own.length), aside = null, gap = 0;
  if (places.length) { // how far apart will the dots be on the screen?
    let near = 0;
    const some = places.slice(0, 60);
    for (const p of some) near += Math.sqrt(Math.min(...places.map((q) => (q === p ? 9 : (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2))));
    gap = places.length > 1 ? near / some.length / (unit() * (area.radius - 1)) : 99;
  }
  if (!places.length || (gap < 9 && own.length < 80)) { aside = honeycomb(own.length); places = own.map(() => middle); gap = 11 * k; } // a very small country
  const size = THREE.MathUtils.clamp(gap * 0.3, 1.9, 4.4 * k), order = places.map((_, i) => i).sort((a, b) => ((a * 0.618034) % 1) - ((b * 0.618034) % 1));
  area.gap = gap;
  const member = new Set(area.members), dots = [];
  own.forEach((i, n) => {
    if (!member.has(i)) return;
    dotOf.set(i, dots.length);
    dots.push({ report: i, at: places[order[n]], root: middle, aside: aside && aside[order[n]].map((v) => v * 11 * k), color: colorOf(reports[i]), size });
  });
  inner.set(dots, still || calm);
  mark();
}
const mark = () => inner.pick(dotOf.get(telling >= 0 ? telling : selected) ?? -1, pointed?.dot ?? -1);

function refresh() {
  list = all(filter);
  if (selected >= 0 && !list.includes(selected)) select(-1);
  hover(null);
  buildHives();
  if (area) { area.members = ofCountry(area.code); buildInner(true); }
  const waiting = list.filter((i) => reports[i].review).length, backed = list.length - waiting;
  $('count').textContent = backed.toLocaleString('en');
  $('when').textContent = `${filter.strong ? 'reports with stronger evidence' : 'source-backed reports'} ${filter.month === null ? 'in 2026' : `in ${monthName(filter.month)}`}`;
  $('waiting').hidden = !filter.review;
  $('waiting').textContent = `+ ${waiting.toLocaleString('en')} that need review`;
  drawMonths();
  for (const b of $('kinds').children) b.setAttribute('aria-pressed', filter.kinds.has(b.dataset.kind));
  panel.show();
}

const details = new Map();
function detailsOf(r) {
  const month = r.date.slice(5, 7);
  if (!details.has(month)) details.set(month, load(`data/details/${month}.json`).catch((e) => { details.delete(month); throw e; }));
  return details.get(month).then((d) => d[r.id]);
}
async function select(index, page = 0) {
  selected = index;
  const r = reports[index];
  if (r?.country && area?.code !== r.country) enterArea(r.country);
  mark();
  $('card').hidden = !r;
  $('line').style.display = 'none';
  label.mesh.visible = Boolean(r) && renderer.xr.isPresenting;
  if (!r) return;
  document.body.classList.add('used');
  spinning = false;
  deck.show(page, false);
  panel.current();
  fillCard(r, null, tools);
  label.write(r.who, `${r.place}, ${showDate(r)}`, 'Loading');
  try {
    const d = await detailsOf(r);
    if (reports[selected] !== r) return;
    fillCard(r, d, tools);
    label.write(r.who, `${r.place}, ${showDate(r)}`, `${r.review ? 'NEEDS REVIEW. ' : ''}${d.what}`);
  } catch {
    if (reports[selected] === r) $('what').textContent = 'The details did not load. Check your connection, then open this report again.';
  }
}
// What the card can do besides showing one report.
const tools = {
  sameName: (r) => reports.filter((x) => x.who === r.who && inScope(x, filter)).length,
  sameGroup: (r) => reports.filter((x) => x.group === r.group && inScope(x, filter)).length,
  showName(r) { stop(); select(-1); leaveArea(); clear(); panel.search(r.who); panel.open(); },
  showGroup(r) { stop(); select(-1); leaveArea(); clear(); filter.group = r.group; refresh(); panel.open(); }
};
const deck = createDeck({ calm, after: () => { stop(); step(1); }, before: () => { stop(); step(-1); }, turned: () => stop() });
function clear() { Object.assign(filter, { month: null, until: null, country: null, sector: null, group: null, address: false, words: null }); filter.kinds = new Set(Object.keys(KINDS)); }

// What are you pointing at? Inside a country it can be one report. Everywhere else it is a whole country,
// so you can click anywhere on its land, not only on the dots.
const flat = new THREE.Matrix4(), local = new THREE.Ray(), hit = new THREE.Vector3(), BALL = new THREE.Sphere(new THREE.Vector3(), 1);
function aim(ray, reach) {
  const cam = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera, u = unit();
  if (area) { const dot = inner.near(ray, Math.min(reach, Math.max(6, area.gap * 0.75)) * u, cam); if (dot >= 0) return { dot, key: `r${inner.dots[dot].report}` }; }
  const hive = (extra) => { let best = null, least = Infinity; if (!area) for (const h of hives) { if (!h.shown) continue; const a = clusters.position(h.start, cam, hit).sub(ray.origin).angleTo(ray.direction); if (a < (h.radius + extra) * u && a < least) { least = a; best = h.code; } } return best; };
  let code = hive(2);
  if (!code) {
    local.copy(ray).applyMatrix4(flat.copy(world.matrixWorld).invert());
    const ground = local.intersectSphere(BALL, hit);
    if (ground) code = land.at(...toPlace(ground.toArray()));
    code ??= hive(14); // small islands
  }
  return code ? { code, n: hives.find((h) => h.code === code)?.n ?? 0, key: code } : null;
}
function open(target) {
  if (target?.dot >= 0) return select(inner.dots[target.dot].report);
  if (target?.n && target.code !== area?.code) {
    if (renderer.xr.isPresenting) { enterArea(target.code); return select(area.members[0]); }
    return openCountry(target.code);
  }
  if (selected >= 0) return select(-1);
  if (target && target.code === area?.code) return panel.open();
  if (!target && area) goHome();
}
// Show one country: highlight it, open its dots and fly there.
function enterArea(code) {
  const members = ofCountry(code), shape = land.get(code);
  hover(null);
  document.body.classList.add('used');
  spinning = false;
  let middle = new THREE.Vector3(...anchor(code)), far = 0.02;
  if (shape) ({ middle, far } = land.fit(code));
  // How far away must the camera be for the whole country to fit in the free part of the screen?
  const phone = innerWidth < 760, wide = innerWidth - (phone ? 40 : 470), tall = phone ? (telling >= 0 ? innerHeight - strip - $('story').offsetHeight - 40 : innerHeight * 0.38) : innerHeight - strip - 90, room = Math.min(wide, tall) / 2;
  const angle = Math.min(far, 1.15), radius = THREE.MathUtils.clamp(Math.cos(angle) + Math.sin(angle) / (room * unit()), 1.17, 3.4);
  area = { code, name: countryName(code), members, radius: renderer.xr.isPresenting ? eye.distanceTo(world.position) / world.scale.x : radius, spread: Boolean(shape) };
  land.choose(code);
  buildInner();
  drawMonths();
  panel.show();
  if (renderer.xr.isPresenting) turnTo = Math.atan2(eye.x - world.position.x, eye.z - world.position.z) - Math.atan2(middle.x, middle.z);
  flyTo(middle, radius);
}
function openCountry(code) { stop(); select(-1); enterArea(code); panel.open(); }
function leaveArea() { if (!area) return; area = null; land.choose(null); buildInner(); drawMonths(); panel.show(); }
function goHome() { stop(); select(-1); leaveArea(); if (!(filter.words || filter.sector || filter.group || filter.address)) panel.close(); flyTo(camera.position, home()); }

const panel = createPanel({
  filter, refresh, select, stop, clear,
  get reports() { return reports; }, get list() { return area ? area.members : list; }, get area() { return area; }, get selected() { return selected; },
  leaveArea, goHome, openCountry,
  counting: (key) => all({ ...filter, [key]: null }),
  async review(on) {
    if (on && !reviewLoaded) {
      const more = ready(await load('data/review.json')), open = reports[selected];
      reports = [...reports, ...more].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
      selected = open ? reports.indexOf(open) : -1;
      reviewLoaded = true;
    }
    filter.review = on;
    refresh();
  }
});

// ---------- moving the camera ----------
let flight = null, spinning = !calm, over = false; // the Earth waits while the pointer is on it
const polar = new THREE.Spherical();
function flyTo(place, radius) {
  if (renderer.xr.isPresenting) return;
  const from = new THREE.Spherical().setFromVector3(camera.position), to = new THREE.Spherical().setFromVector3(place);
  to.phi = THREE.MathUtils.clamp(to.phi, 0.12, Math.PI - 0.12);
  let turn = to.theta - from.theta;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  flight = { from, turn, phi: to.phi, radius, t: calm ? 1 : 0 };
}
function moveCamera(seconds) {
  if (!flight) return;
  flight.t = Math.min(1, flight.t + seconds / 1.3);
  const k = flight.t * flight.t * (3 - 2 * flight.t), { from } = flight;
  polar.set(THREE.MathUtils.lerp(from.radius, flight.radius, k), THREE.MathUtils.lerp(from.phi, flight.phi, k), from.theta + flight.turn * k);
  camera.position.setFromSpherical(polar);
  if (flight.t >= 1) flight = null;
}

// ---------- buttons ----------
for (const [id, kind] of Object.entries(KINDS)) {
  const b = document.createElement('button');
  b.dataset.kind = id;
  b.title = `${kind.means}. Click to hide or show.`;
  b.style.setProperty('--kind', kind.color);
  b.append(document.createElement('i'), kind.name);
  b.onclick = () => { stop(); filter.kinds.has(id) ? filter.kinds.delete(id) : filter.kinds.add(id); refresh(); };
  $('kinds').append(b);
}
for (let i = 0; i < 12; i++) {
  const b = document.createElement('button'), bar = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), name = document.createElement('span');
  b.dataset.month = i;
  bar.setAttribute('preserveAspectRatio', 'xMidYMax meet');
  name.append(monthName(i)[0], Object.assign(document.createElement('span'), { textContent: monthName(i).slice(1, 3) }));
  b.append(bar, name);
  b.onclick = () => { stop(); filter.month = filter.month === i ? null : i; refresh(); };
  $('months').append(b);
}
// The month chart is made of dots. One dot is five reports, or one report when there are few.
let across = 0;
const perRow = () => (innerWidth < 760 ? 5 : innerWidth < 1100 ? 7 : 9), touring = () => tour === 'playing' || tour === 'paused';
function drawMonths() {
  const counts = countByMonth(all({ ...filter, month: null, until: null }).filter((i) => !area || touring() || reports[i].country === area.code).map((i) => reports[i]));
  const each = Math.max(...counts) > 80 ? 5 : 1, gap = 9;
  across = perRow();
  [...$('months').children].forEach((b, i) => {
    const text = `${monthName(i)}: ${counts[i].toLocaleString('en')} ${counts[i] === 1 ? 'report' : 'reports'}`;
    b.title = `${text}. One dot is ${each === 5 ? 'five reports' : 'one report'}.`;
    b.setAttribute('aria-label', text);
    b.setAttribute('aria-pressed', filter.month === i);
    let dots = '';
    const n = counts[i] && Math.max(1, Math.round(counts[i] / each)), rows = Math.ceil(80 / across), tall = rows * gap * 0.87 + 2;
    for (let k = 0; k < n; k++) { const row = Math.floor(k / across); dots += `<circle cx="${(4.5 + (k % across) * gap + (row % 2) * gap / 2).toFixed(1)}" cy="${(tall - 4.5 - row * gap * 0.87).toFixed(1)}" r="3.8"/>`; }
    b.firstChild.setAttribute('viewBox', `0 0 ${across * gap + 4.5} ${tall.toFixed(1)}`);
    b.firstChild.innerHTML = dots;
  });
  drawPlayer();
}
function drawPlayer() {
  const live = touring(), month = live ? steps[at].month : filter.month, on = month !== null;
  const shown = (area && !live ? area.members : list).filter((i) => !reports[i].review).length, n = `${shown.toLocaleString('en')} ${shown === 1 ? 'report' : 'reports'}`;
  $('play').dataset.icon = tour === 'playing' ? 'pause' : tour === 'done' ? 'again' : 'play';
  $('play').setAttribute('aria-label', { idle: 'Play 2026', playing: 'Pause', paused: 'Continue', done: 'Play 2026 again' }[tour]);
  $('now').textContent = on ? monthName(month) : tour === 'done' ? n : 'Play 2026';
  $('sofar').textContent = live && month > 0 ? `${n} so far` : on ? n : tour === 'done' ? 'Now pick a month or a country' : 'One minute, month by month';
  $('all').hidden = live || filter.month === null;
  [...$('months').children].forEach((b, i) => { b.className = i === month ? 'now' : tour === 'done' || (live && i < month) ? 'past' : ''; });
}
$('close').onclick = () => { stop(); select(-1); };
function step(by, page = 0) {
  const from = area ? area.members : list;
  if (!from.length) return;
  const here = from.indexOf(selected);
  select(from[here < 0 ? (by > 0 ? 0 : from.length - 1) : (here + by + from.length) % from.length], page);
}

// ---------- play the year ----------
// One minute from January to December. New dots land with each month, and it stops twice at a true story.
const STORIES = [
  { month: 5, who: 'Civil defence alerts', title: 'False emergency alerts reached phones at night', text: 'An intruder sent them out in several states. The system was taken offline.' },
  { month: 9, who: 'University of New Mexico hospital', title: 'Ambulances were sent elsewhere for two hours', text: 'The University of New Mexico hospital cancelled operations, appointments and classes.' }
];
let tour = 'idle', steps = [], at = 0, timer = 0, due = 0, left = 0; // idle, playing, paused or done
function plan() {
  const told = STORIES.map((s) => ({ ...s, index: list.find((i) => reports[i].who === s.who && Number(reports[i].date.slice(5, 7)) - 1 === s.month) })).filter((s) => s.index !== undefined);
  const short = (60000 - told.length * 10000) / 12;
  return Array.from({ length: 12 }, (_, month) => [{ month, time: short }, ...told.filter((s) => s.month === month).map((story) => ({ month, story, time: 10000 }))]).flat();
}
function show() {
  const s = steps[at];
  if (s.story) tell(s.story);
  else {
    if (telling >= 0) { hush(); leaveArea(); flyTo(place.setFromSphericalCoords(1, 1.12, polar.setFromVector3(camera.position).theta), home()); }
    spinning = !calm;
    filter.until = s.month;
    refresh();
  }
  drawPlayer();
  due = performance.now() + s.time;
  timer = setTimeout(next, s.time);
}
const place = new THREE.Vector3();
function next() {
  if (++at < steps.length) return show();
  tour = 'done';
  filter.until = null;
  document.body.classList.remove('playing');
  refresh();
}
async function tell(s) {
  const r = reports[s.index];
  telling = s.index;
  $('story-when').textContent = `${shortDate(r)}, ${countryName(r.country)}`;
  $('story-title').textContent = s.title;
  $('story-text').textContent = s.text;
  $('story-source').removeAttribute('href');
  $('story').hidden = false;
  enterArea(r.country);
  const d = await detailsOf(r).catch(() => null);
  if (d && telling === s.index && safe(d.url)) $('story-source').href = d.url;
}
function hush() { telling = -1; $('story').hidden = true; $('line').style.display = 'none'; mark(); }
// Anything you do yourself ends the tour and brings the whole year back.
function stop() {
  if (tour === 'idle') return;
  clearTimeout(timer);
  tour = 'idle';
  document.body.classList.remove('playing');
  hush();
  if (filter.until !== null) { filter.until = null; refresh(); } else drawPlayer();
}
$('play').onclick = () => {
  if (tour === 'playing') { tour = 'paused'; clearTimeout(timer); left = due - performance.now(); return drawPlayer(); }
  if (tour === 'paused') { tour = 'playing'; due = performance.now() + left; timer = setTimeout(next, left); return drawPlayer(); }
  goHome();
  panel.close();
  $('help').hidden = true;
  filter.month = null;
  refresh();
  if (!list.length) { clear(); refresh(); }
  steps = plan();
  at = 0;
  tour = 'playing';
  document.body.classList.add('playing', 'used');
  flyTo(place.setFromSphericalCoords(1, 1.12, 0.2), home());
  show();
};
$('all').onclick = () => { stop(); filter.month = null; refresh(); };

// ---------- the list ----------
$('open-list').onclick = () => { stop(); panel.toggle(); };
$('close-list').onclick = () => panel.close();
$('open-help').onclick = () => { $('help').hidden = false; };
$('start').onclick = () => { $('help').hidden = true; };
addEventListener('keydown', (e) => {
  if (/INPUT|SELECT/.test(e.target.tagName) && e.key !== 'Escape') return;
  if (e.key === 'Escape') { if (!$('help').hidden) $('help').hidden = true; else if (!area && !$('list').hidden) panel.close(); else if (selected >= 0) $('close').click(); else if (area) goHome(); }
  if (selected >= 0 && e.key === 'ArrowRight') $('next').click();
  if (selected >= 0 && e.key === 'ArrowLeft') $('previous').click();
});

// ---------- pointing with a mouse or finger ----------
const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
const canvas = renderer.domElement;
function under(e, pixels) {
  pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  ray.setFromCamera(pointer, camera);
  return aim(ray.ray, pixels);
}
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; spinning = false; flight = null; hover(null); });
canvas.addEventListener('pointerup', (e) => {
  if (!down) return;
  const dragged = Math.hypot(e.clientX - down[0], e.clientY - down[1]) > (e.pointerType === 'touch' ? 14 : 7);
  down = null;
  if (dragged) return;
  stop();
  open(under(e, e.pointerType === 'touch' ? 26 : 16));
});
canvas.addEventListener('wheel', () => { flight = null; }, { passive: true });
canvas.addEventListener('pointermove', (e) => {
  if (down || e.pointerType === 'touch') return;
  hover(under(e, 16));
  over = ray.ray.distanceToPoint(world.position) < 1.12;
  $('tip').style.transform = `translate(${Math.min(e.clientX + 16, innerWidth - 250)}px, ${e.clientY + 16}px)`;
});
canvas.addEventListener('pointerleave', () => { over = false; hover(null); });
function hover(target) {
  if (target?.key === pointed?.key) return;
  pointed = target;
  canvas.style.cursor = target && (target.dot >= 0 || target.n) ? 'pointer' : '';
  $('tip').hidden = !target || (target.code && target.code === area?.code);
  land.point(target?.n ? target.code : null);
  if (target) {
    const r = target.dot >= 0 ? reports[inner.dots[target.dot].report] : null;
    $('tip').replaceChildren(r ? r.who : countryName(target.code), Object.assign(document.createElement('span'), { textContent: r ? `${KINDS[r.kind].name}, ${shortDate(r)}` : target.n ? `${target.n.toLocaleString('en')} ${target.n === 1 ? 'report' : 'reports'}. Click to open` : 'No reports here' }));
  }
  mark();
}

// ---------- the card follows its light ----------
const spot = new THREE.Vector3();
function placeCard() {
  const told = telling >= 0, index = told ? telling : selected;
  if (index < 0) return;
  const dot = dotOf.get(index), card = $(told ? 'story' : 'card'), line = $('line');
  if (innerWidth < 760) { card.style.transform = ''; line.style.display = 'none'; return; }
  const visible = dot !== undefined && inner.faces(dot, camera), edge = $('list').hidden ? 20 : $('list').offsetWidth + 20;
  let x = innerWidth / 2, y = innerHeight / 2;
  if (visible) { inner.position(dot, camera, spot).project(camera); x = (spot.x + 1) / 2 * innerWidth; y = (1 - spot.y) / 2 * innerHeight; }
  const w = card.offsetWidth, h = card.offsetHeight, right = told || x + 84 + w < innerWidth - 34 || x - 84 - w < edge, far = told ? innerWidth * 0.65 : 0;
  const left = right ? Math.min(Math.max(x + 84, far), innerWidth - 34 - w) : x - 84 - w, top = THREE.MathUtils.clamp(y - h * (told ? 0.8 : 0.5), 62, Math.max(62, innerHeight - h - strip - 22));
  card.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  line.style.display = visible ? 'block' : 'none';
  if (visible) line.firstElementChild.setAttribute('d', `M${x + (right ? 8 : -8)} ${y} L${right ? left : left + w} ${THREE.MathUtils.clamp(y, top + 24, top + h - 24)}`);
}

// ---------- AR and VR ----------
const pads = [0, 1].map((i) => {
  const pad = renderer.xr.getController(i);
  const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -2)]), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6 }));
  pad.addEventListener('connected', (e) => { beam.visible = e.data.targetRayMode === 'tracked-pointer'; });
  pad.add(beam);
  scene.add(pad);
  const from = new THREE.Vector3(), forward = new THREE.Vector3();
  // Hold the grip to turn the Earth, or pull with both grips to resize it.
  pad.addEventListener('squeezestart', () => { pad.userData.last = null; pad.userData.grip = true; });
  pad.addEventListener('squeezeend', () => { pad.userData.grip = false; });
  pad.addEventListener('select', () => {
    pad.updateWorldMatrix(true, false);
    from.setFromMatrixPosition(pad.matrixWorld);
    forward.set(0, 0, -1).transformDirection(pad.matrixWorld);
    const at = aim(new THREE.Ray(from, forward), 16);
    // Pointing again at the open country steps through its reports.
    if (at?.code && at.code === area?.code) return step(1);
    open(at);
  });
  return pad;
});
let span = 0, turnTo = null; // in a headset the Earth turns to show you the country, because you can't fly there
function handleGrips() {
  const held = pads.filter((p) => p.userData.grip);
  if (held.length === 2) {
    const d = held[0].position.distanceTo(held[1].position);
    if (span) world.scale.setScalar(THREE.MathUtils.clamp(world.scale.x * (d / span), 0.12, 1.6));
    span = d;
    return;
  }
  span = 0;
  if (held.length) turnTo = null;
  for (const pad of held) {
    const angle = Math.atan2(pad.position.x - world.position.x, pad.position.z - world.position.z);
    if (pad.userData.last != null) { const turn = angle - pad.userData.last; world.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)); }
    pad.userData.last = angle;
  }
}
async function enter(mode) {
  const session = await navigator.xr.requestSession(mode, { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking'] });
  renderer.xr.setReferenceSpaceType('local-floor');
  await renderer.xr.setSession(session);
  stop();
  sky.visible = mode === 'immersive-vr';
  world.position.set(0, 1.25, -1.2);
  world.scale.setScalar(0.42);
  label.mesh.scale.setScalar(0.62);
  label.mesh.visible = selected >= 0;
  panel.close();
  session.addEventListener('end', () => {
    sky.visible = true;
    world.position.set(0, 0, 0);
    world.rotation.set(0, 0, 0);
    world.scale.setScalar(1);
    label.mesh.visible = false;
    resize();
  });
}
for (const [mode, text] of [['immersive-ar', 'View in AR'], ['immersive-vr', 'View in VR']]) {
  navigator.xr?.isSessionSupported(mode).then((yes) => {
    if (!yes) return;
    const b = document.createElement('button');
    b.textContent = text;
    b.onclick = () => enter(mode).catch((error) => { b.textContent = `Could not start: ${error.message}`; });
    $('top').prepend(b);
  }).catch(() => {});
}

// ---------- loop ----------
let strip = 0, headed = 0; // how much of the screen the month strip and the title cover
const narrow = () => innerWidth < 760;
// How far away the camera is when you see the whole Earth. It must fit between the title and the strip.
function home() {
  const size = narrow() ? Math.min(innerWidth * 1.08, Math.max(210, innerHeight - strip - headed - 70)) : Math.min(innerHeight * 0.865, innerWidth * 0.62);
  return Math.min(6.9, Math.hypot(1, innerHeight / (size * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))));
}
function resize() {
  if (renderer.xr.isPresenting) return;
  camera.aspect = innerWidth / innerHeight;
  if (camera.view) camera.setViewOffset(innerWidth, innerHeight, shift.x, shift.y, innerWidth, innerHeight);
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  strip = $('months').parentElement.offsetHeight;
  headed = 56 + $('total').parentElement.parentElement.offsetHeight;
  if (hiveSize && hiveSize !== sized()) buildHives();
  if (across && across !== perRow()) drawMonths();
}
addEventListener('resize', resize);
resize();
camera.position.setFromSpherical(polar.set(home(), 1.1, 1.3));
orbit.update();
// Lay the Milky Way across the first view, behind the Earth.
sky.children[0].quaternion.copy(camera.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.35))).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)));
refresh();

// While the list is open, the Earth moves into the free part of the screen.
const shift = { x: 0, y: 0 };
function makeRoom(seconds) {
  const listOpen = !$('list').hidden, phone = narrow(), under = !phone ? strip : !$('card').hidden ? $('card').offsetHeight + 16 : telling >= 0 ? strip + $('story').offsetHeight + 16 : listOpen && area ? innerHeight * 0.5 : strip;
  const x = phone ? 0 : listOpen ? -160 : telling >= 0 ? Math.max(0, 590 - innerWidth * 0.5) * 0.8 : 0, y = (under - (phone && !area ? headed + 40 : phone && telling < 0 ? 40 : 0)) / 2;
  if (Math.abs(x - shift.x) + Math.abs(y - shift.y) < 0.5) return;
  const k = calm ? 1 : 1 - Math.exp(-seconds * 6);
  shift.x += (x - shift.x) * k; shift.y += (y - shift.y) * k;
  camera.setViewOffset(innerWidth, innerHeight, shift.x, shift.y, innerWidth, innerHeight);
}

const clock = new THREE.Clock(), eye = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), light = new THREE.Vector3(), back = new THREE.Vector3(), tall = new THREE.Vector3();
let time = 0;
const pointer2 = new THREE.Vector2();
renderer.setAnimationLoop(() => {
  const seconds = Math.min(clock.getDelta(), 0.1), xr = renderer.xr.isPresenting;
  if (!calm) time += seconds;
  if (xr) { handleGrips(); if (turnTo !== null) { const d = Math.atan2(Math.sin(turnTo - world.rotation.y), Math.cos(turnTo - world.rotation.y)); world.rotation.y += d * (1 - Math.exp(-seconds * 4)); if (Math.abs(d) < 0.002) turnTo = null; } renderer.xr.getCamera().getWorldPosition(eye); } else { moveCamera(seconds); orbit.autoRotate = spinning && tour !== 'paused' && (!over || tour === 'playing'); orbit.autoRotateSpeed = tour === 'playing' ? 1.1 : 0.35; orbit.update(); makeRoom(seconds); eye.copy(camera.position); }
  // Keep the sun low behind the left edge, so you always see the Earth at night with daylight along one side.
  back.copy(eye).sub(world.position).normalize();
  side.crossVectors(up, back).normalize();
  light.copy(side).multiplyScalar(-0.9).addScaledVector(tall.crossVectors(back, side), 0.5).addScaledVector(back, -0.05).normalize();
  earth.setSun(light);
  sun.position.copy(world.position).addScaledVector(light, 5).addScaledVector(back, 3);
  sun.target.position.copy(world.position);
  earth.update(seconds);
  satellites.update(time);
  moon.update(time);
  const away = camera.position.length();
  satellites.group.visible = xr || (!area && away > 2.2); // nothing should fly in front of the country you are reading about
  if (!xr) { orbit.rotateSpeed = THREE.MathUtils.clamp((away - 1) * 0.17, 0.02, 0.55); if (area && !flight && selected < 0 && away > area.radius + 1.1) goHome(); }
  earth.cities.value = xr ? 1 : THREE.MathUtils.smoothstep(away, 1.2, 1.9); // very close, the city lights picture is too coarse to look good
  land.update(seconds);
  thinHives(seconds, xr ? renderer.xr.getCamera() : camera);
  const pixels = renderer.getDrawingBufferSize(pointer2).y, u = unit();
  clusters.update(u, pixels);
  inner.update(u, pixels);
  if (label.mesh.visible) { label.mesh.position.copy(world.position).add(up.clone().multiplyScalar(world.scale.x + 0.24)); label.mesh.lookAt(eye); }
  if (!xr) placeCard();
  renderer.render(scene, camera);
});

// Handy in the browser console, and used to test the project.
const screen = (dots, i) => { const v = dots.position(i, camera, new THREE.Vector3()).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
window.app = { camera, renderer, orbit, world, pads, land, clusters, inner, select, filter, refresh, open, openCountry, goHome, aim, panel, screen, get reports() { return reports; }, get list() { return list; }, get hives() { return hives; }, get area() { return area; }, get selected() { return selected; }, get flying() { return Boolean(flight); }, get tour() { return tour; }, get steps() { return steps; }, jump(n) { clearTimeout(timer); at = n; show(); } };
