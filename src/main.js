import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createEarth } from './earth.js';
import { createSky, createMoon, createSatellites } from './space.js';
import { createLights } from './lights.js';
import { createLabel } from './label.js';
import { KINDS } from './kinds.js';
import { isShown, countByMonth, monthName, longDate } from './geo.js';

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
Object.assign(orbit, { enableDamping: true, dampingFactor: 0.06, enablePan: false, minDistance: 1.45, maxDistance: 7, autoRotate: !calm, autoRotateSpeed: 0.35, rotateSpeed: 0.55 });

const attacks = await (await fetch('data/attacks.json')).json();
const waiting = new THREE.LoadingManager(() => document.body.classList.add('ready'));
const loader = new THREE.TextureLoader(waiting);
const large = innerWidth * devicePixelRatio > 1100 && renderer.capabilities.maxTextureSize >= 8192;

// The world group is what you hold in AR and VR. The sky stays far away.
const world = new THREE.Group();
const earth = createEarth(loader, large), sky = createSky(loader), moon = createMoon(loader);
const satellites = createSatellites(), lights = createLights(attacks), label = createLabel();
const sun = new THREE.DirectionalLight('#fff4e2', 3.2);
world.add(earth.group, satellites.group, moon.mesh, lights.points);
scene.add(world, sky, sun, sun.target, new THREE.AmbientLight('#8fa9d8', 0.35), label.mesh);

// ---------- what is shown ----------
let month = null, selected = -1, hovered = -1, playing = false;
const kinds = new Set(Object.keys(KINDS));
const shown = () => attacks.map((a, i) => i).filter((i) => isShown(attacks[i], month, kinds));

function refresh() {
  const list = shown();
  if (selected >= 0 && !list.includes(selected)) select(-1);
  paintLights();
  $('count').textContent = list.length;
  $('when').textContent = month === null ? 'in 2026' : `in ${monthName(month)}`;
  for (const b of $('months').children) b.setAttribute('aria-pressed', month === Number(b.dataset.month));
  $('all').setAttribute('aria-pressed', month === null);
  for (const b of $('kinds').children) b.setAttribute('aria-pressed', kinds.has(b.dataset.kind));
  fillList(list);
}
function paintLights() {
  lights.setStates(attacks.map((a, i) => (isShown(a, month, kinds) ? (i === selected || i === hovered ? 2 : 1) : 0)));
}

function select(index, fly = true) {
  selected = index;
  paintLights();
  const a = attacks[index];
  $('card').hidden = !a;
  $('line').style.display = 'none';
  label.mesh.visible = Boolean(a) && renderer.xr.isPresenting;
  if (!a) return;
  $('card').style.setProperty('--kind', KINDS[a.kind].color);
  $('kind').textContent = KINDS[a.kind].name;
  $('date').textContent = longDate(a.date);
  $('who').textContent = a.who;
  $('place').textContent = a.place;
  $('what').textContent = a.what;
  $('blamed').textContent = a.blamed || 'No one has been named in the source.';
  $('source').href = a.url;
  $('source').textContent = `Read the source: ${a.source}`;
  label.write(a.who, `${a.place}, ${longDate(a.date)}`, a.what);
  orbit.autoRotate = false;
  if (fly) flyTo(index);
}

// ---------- moving the camera ----------
let flight = null;
const polar = new THREE.Spherical();
function flyTo(index) {
  if (renderer.xr.isPresenting) return;
  const from = new THREE.Spherical().setFromVector3(camera.position);
  const to = new THREE.Spherical().setFromVector3(lights.places[index]);
  to.phi = THREE.MathUtils.clamp(to.phi, 0.35, Math.PI - 0.35);
  let turn = to.theta - from.theta;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  flight = { from, turn, phi: to.phi, radius: Math.min(from.radius, home() * 0.8), t: calm ? 1 : 0 };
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
  b.onclick = () => { stop(); kinds.has(id) ? kinds.delete(id) : kinds.add(id); refresh(); };
  $('kinds').append(b);
}
const counts = countByMonth(attacks), most = Math.max(...counts);
counts.forEach((n, i) => {
  const b = document.createElement('button');
  b.dataset.month = i;
  b.setAttribute('aria-label', `${monthName(i)}, ${n} attacks`);
  b.title = `${monthName(i)}: ${n} attacks`;
  const bar = document.createElement('i'), name = document.createElement('span');
  bar.style.height = `${6 + (n / most) * 30}px`;
  name.textContent = monthName(i).slice(0, 3);
  b.append(bar, name);
  b.onclick = () => { stop(); month = month === i ? null : i; refresh(); };
  $('months').append(b);
});
$('all').onclick = () => { stop(); month = null; refresh(); };
$('close').onclick = () => { stop(); select(-1); };
function step(by) {
  const list = shown();
  if (!list.length) return;
  const here = list.indexOf(selected);
  select(list[here < 0 ? (by > 0 ? 0 : list.length - 1) : (here + by + list.length) % list.length]);
}
$('next').onclick = () => { stop(); step(1); };
$('previous').onclick = () => { stop(); step(-1); };

// ---------- the year as a story ----------
let timer = 0;
function stop() { playing = false; clearInterval(timer); $('play').textContent = 'Play the year'; }
$('play').onclick = () => {
  if (playing) return stop();
  playing = true;
  $('play').textContent = 'Pause';
  if (!shown().length) { month = null; Object.keys(KINDS).forEach((k) => kinds.add(k)); refresh(); }
  if (shown().at(-1) === selected) selected = -1;
  step(1);
  timer = setInterval(() => (shown().at(-1) === selected ? stop() : step(1)), 5200);
};

// ---------- the list ----------
function fillList(list) {
  const words = $('search').value.trim().toLowerCase();
  $('items').replaceChildren(...list.filter((i) => `${attacks[i].who} ${attacks[i].place} ${attacks[i].what}`.toLowerCase().includes(words)).map((i) => {
    const li = document.createElement('li'), b = document.createElement('button'), name = document.createElement('b'), rest = document.createElement('span');
    b.style.setProperty('--kind', KINDS[attacks[i].kind].color);
    name.textContent = attacks[i].who;
    rest.textContent = `${attacks[i].place}, ${longDate(attacks[i].date).replace(' 2026', '')}`;
    b.append(document.createElement('i'), name, rest);
    b.onclick = () => { stop(); if (innerWidth < 760) $('list').hidden = true; select(i); };
    li.append(b);
    return li;
  }));
  if (!$('items').children.length) $('items').textContent = 'Nothing matches. Try a country or a company name.';
}
$('search').oninput = () => fillList(shown());
$('open-list').onclick = () => { $('list').hidden = !$('list').hidden; if (!$('list').hidden) $('search').focus(); };
$('close-list').onclick = () => { $('list').hidden = true; };
$('open-help').onclick = () => { $('help').hidden = false; };
$('start').onclick = () => { $('help').hidden = true; };
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' && e.key !== 'Escape') return;
  if (e.key === 'Escape') { if (!$('help').hidden) $('help').hidden = true; else if (!$('list').hidden) $('list').hidden = true; else $('close').click(); }
  if (e.key === 'ArrowRight') $('next').click();
  if (e.key === 'ArrowLeft') $('previous').click();
});

// ---------- pointing with a mouse or finger ----------
const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
const canvas = renderer.domElement;
function under(e, pixels) {
  pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  ray.setFromCamera(pointer, camera);
  return lights.pick(ray.ray, pixels * THREE.MathUtils.degToRad(camera.fov) / innerHeight);
}
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; orbit.autoRotate = false; flight = null; hover(-1); });
canvas.addEventListener('pointerup', (e) => {
  if (!down) return;
  const dragged = Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6;
  down = null;
  if (dragged) return;
  stop();
  select(under(e, e.pointerType === 'touch' ? 32 : 22));
});
canvas.addEventListener('wheel', () => { flight = null; }, { passive: true });
canvas.addEventListener('pointermove', (e) => {
  if (down || e.pointerType === 'touch') return;
  hover(under(e, 20));
  $('tip').style.transform = `translate(${Math.min(e.clientX + 16, innerWidth - 250)}px, ${e.clientY + 16}px)`;
});
canvas.addEventListener('pointerleave', () => hover(-1));
function hover(i) {
  if (i === hovered) return;
  hovered = i;
  canvas.style.cursor = i >= 0 ? 'pointer' : '';
  $('tip').hidden = i < 0 || i === selected;
  if (i >= 0) $('tip').textContent = `${attacks[i].who}, ${attacks[i].place}`;
  paintLights();
}

// ---------- the card follows its light ----------
const spot = new THREE.Vector3();
function placeCard() {
  if (selected < 0) return;
  const card = $('card'), line = $('line');
  if (innerWidth < 760) { card.style.transform = ''; line.style.display = 'none'; return; }
  const visible = lights.faces(selected, camera.position);
  lights.position(selected, spot).project(camera);
  const x = (spot.x + 1) / 2 * innerWidth, y = (1 - spot.y) / 2 * innerHeight;
  const w = card.offsetWidth, h = card.offsetHeight, room = $('list').hidden ? 0 : $('list').offsetWidth + 20;
  const right = x + 90 + w < innerWidth - 20 - room;
  const left = right ? x + 90 : Math.max(20, x - 90 - w);
  const top = THREE.MathUtils.clamp(y - h / 2, 96, Math.max(96, innerHeight - h - 130));
  card.style.transform = `translate(${left}px, ${top}px)`;
  line.style.display = visible ? 'block' : 'none';
  if (visible) {
    const end = right ? left : left + w, level = THREE.MathUtils.clamp(y, top + 24, top + h - 24);
    line.firstElementChild.setAttribute('d', `M${x + (right ? 20 : -20)} ${y} L${end} ${level}`);
  }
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
    select(lights.pick(new THREE.Ray(from, forward), 0.06));
  });
  return pad;
});
let span = 0;
function handleGrips() {
  const held = pads.filter((p) => p.userData.grip);
  if (held.length === 2) {
    const d = held[0].position.distanceTo(held[1].position);
    if (span) world.scale.setScalar(THREE.MathUtils.clamp(world.scale.x * (d / span), 0.12, 1.6));
    span = d;
    return;
  }
  span = 0;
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
const home = () => (innerWidth / innerHeight < 0.8 ? 6.2 : 4.1);
function resize() {
  if (renderer.xr.isPresenting) return;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
resize();
camera.position.setFromSpherical(polar.set(home(), 1.12, 0.75));
orbit.update();
refresh();

const clock = new THREE.Clock(), eye = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), light = new THREE.Vector3();
let time = 0;
const pointer2 = new THREE.Vector2();
renderer.setAnimationLoop(() => {
  const seconds = Math.min(clock.getDelta(), 0.1), xr = renderer.xr.isPresenting;
  if (!calm) time += seconds;
  if (xr) { handleGrips(); renderer.xr.getCamera().getWorldPosition(eye); } else { moveCamera(seconds); orbit.update(); eye.copy(camera.position); }
  // Keep the sun behind your left shoulder, so you always see a bright Earth with night at one edge.
  light.copy(eye).sub(world.position).normalize();
  side.crossVectors(up, light).normalize();
  light.addScaledVector(side, -0.85).addScaledVector(up, 0.45).normalize();
  earth.setSun(light);
  sun.position.copy(world.position).addScaledVector(light, 5);
  sun.target.position.copy(world.position);
  earth.update(seconds);
  satellites.update(time);
  moon.update(time);
  lights.update(time, renderer.getDrawingBufferSize(pointer2).y);
  if (label.mesh.visible) { label.mesh.position.copy(world.position).add(up.clone().multiplyScalar(world.scale.x + 0.24)); label.mesh.lookAt(eye); }
  if (!xr) placeCard();
  renderer.render(scene, camera);
});

// Handy in the browser console, and used to test the project.
window.app = { attacks, camera, renderer, orbit, lights, world, pads, select, get selected() { return selected; } };
