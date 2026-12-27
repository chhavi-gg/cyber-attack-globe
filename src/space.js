// Everything around the Earth: the Milky Way, stars, far galaxies, the Moon and satellites.
import * as THREE from 'three';

// A small repeatable random number maker, so the sky is the same on every visit.
function random(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

function dots(positions, colors, sizes) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('tint', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1));
  return new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { ratio: { value: Math.min(devicePixelRatio, 2) } },
    vertexShader: `
      attribute vec3 tint; attribute float size; uniform float ratio; varying vec3 vTint;
      void main() { vTint = tint; gl_PointSize = size * ratio; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 vTint;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vTint * pow(max(0.0, 1.0 - d), 1.6), 1.0); }`
  }));
}

function stars() {
  const r = random(7), p = [], c = [], s = [];
  const tints = [[1, 1, 1], [0.72, 0.83, 1], [1, 0.88, 0.7], [1, 0.74, 0.6]];
  for (let i = 0; i < 5200; i++) {
    const z = r() * 2 - 1, a = r() * Math.PI * 2, k = Math.sqrt(1 - z * z) * 90;
    const bright = Math.pow(r(), 9), t = tints[Math.floor(r() * r() * 4)];
    p.push(k * Math.cos(a), z * 90, k * Math.sin(a));
    c.push(...t.map((v) => v * (0.55 + bright)));
    s.push(1.7 + bright * 6);
  }
  return dots(p, c, s);
}

// The Milky Way: thousands of faint stars close to one plane, with a dark lane through the middle.
function band() {
  const r = random(31), p = [], c = [], s = [], bell = () => (r() + r() + r() + r() - 2) / 2;
  const tints = [[0.8, 0.87, 1], [1, 0.93, 0.82], [0.9, 0.82, 1]];
  for (let i = 0; i < 26000; i++) {
    const a = r() * Math.PI * 2, middle = 0.5 + 0.5 * Math.cos(a - 1.6), high = bell() * (0.17 + 0.16 * middle) + 0.03 * Math.sin(a * 3), lane = Math.abs(high - 0.03 * Math.sin(a * 5 + 1));
    if (lane < 0.022 * (0.5 + middle) && r() < 0.75) continue;
    const k = Math.cos(high) * 95, t = tints[Math.floor(r() * 3)], glow = (0.2 + 0.5 * Math.pow(r(), 3)) * (0.6 + 0.7 * middle);
    p.push(k * Math.cos(a), Math.sin(high) * 95, k * Math.sin(a));
    c.push(...t.map((v) => v * glow));
    s.push(1.8 + r() * 1.8 + (r() < 0.04 ? 3 : 0));
  }
  return dots(p, c, s);
}

function galaxy(seed, position, size, tilt, inner, outer) {
  const r = random(seed), p = [], c = [], s = [];
  const a = new THREE.Color(inner), b = new THREE.Color(outer), mix = new THREE.Color();
  for (let i = 0; i < 5000; i++) {
    const far = Math.pow(r(), 1.7), arm = Math.floor(r() * 2) * Math.PI;
    const loose = (r() + r() - 1) * (0.28 + far * 0.35);
    const angle = arm + far * 7.5 + loose * 1.6;
    p.push(Math.cos(angle) * far * size, (r() + r() - 1) * size * 0.06 * (1.3 - far), Math.sin(angle) * far * size);
    mix.copy(a).lerp(b, Math.min(1, far * 1.3));
    const glow = 0.2 + 0.55 * Math.pow(1 - far, 2);
    c.push(mix.r * glow, mix.g * glow, mix.b * glow);
    s.push(1.5 + r() * 2 + (1 - far) * 2);
  }
  const g = dots(p, c, s);
  g.position.set(...position);
  g.rotation.set(...tilt);
  return g;
}

function cloudOfGas(color, position, size, strength) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d'), fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, `${color}ff`);
  fade.addColorStop(0.4, `${color}55`);
  fade.addColorStop(1, `${color}00`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), blending: THREE.AdditiveBlending, depthWrite: false, opacity: strength }));
  sprite.position.set(...position);
  sprite.scale.set(size * 1.7, size, 1);
  return sprite;
}

export function createSky(loader) {
  const sky = new THREE.Group();
  const map = loader.load('img/milky-way.webp');
  map.colorSpace = THREE.SRGBColorSpace;
  const milkyWay = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, depthWrite: false, toneMapped: false }));
  milkyWay.material.color.setScalar(1.95);
  milkyWay.renderOrder = -2;
  milkyWay.add(band());
  sky.add(
    milkyWay, stars(),
    galaxy(11, [-28, -20, -80], 13, [1.0, 0.2, 0.5], '#ffe2b8', '#7fa8ff'),
    galaxy(23, [58, -20, 34], 7, [0.7, 0.9, -0.5], '#ffd9c2', '#d08cff'),
    galaxy(41, [12, 38, 62], 6, [1.3, 0.1, 0.2], '#fff0d6', '#79d5ff'),
    cloudOfGas('#5a49d8', [-22, -28, -80], 60, 0.16), cloudOfGas('#b0447e', [-78, -12, -30], 60, 0.14),
    cloudOfGas('#2f7bb8', [62, 22, -40], 60, 0.16), cloudOfGas('#7a4bc2', [30, -12, 70], 60, 0.16)
  );
  return sky;
}

export function createMoon(loader) {
  const map = loader.load('img/moon.webp');
  map.colorSpace = THREE.SRGBColorSpace;
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.27, 40, 28), new THREE.MeshStandardMaterial({ map, roughness: 1 }));
  return { mesh: moon, update(t) { const a = 3.1 + t * 0.012; moon.position.set(Math.cos(a) * 3.6, 0.25, Math.sin(a) * 3.6); moon.rotation.y = -a; } };
}

function satellite() {
  const body = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: '#e2b04a', metalness: 0.75, roughness: 0.35, emissive: '#3a2708' });
  const white = new THREE.MeshStandardMaterial({ color: '#f2f4f7', metalness: 0.3, roughness: 0.5, emissive: '#30343a' });
  const blue = new THREE.MeshStandardMaterial({ color: '#2c55b8', metalness: 0.5, roughness: 0.3, emissive: '#101f4d' });
  const add = (shape, material, x, y = 0, z = 0) => { const m = new THREE.Mesh(shape, material); m.position.set(x, y, z); body.add(m); return m; };
  add(new THREE.BoxGeometry(0.02, 0.022, 0.028), gold, 0);
  add(new THREE.BoxGeometry(0.13, 0.0022, 0.0022), white, 0);
  for (const side of [-1, 1]) for (const n of [0, 1]) add(new THREE.BoxGeometry(0.024, 0.0012, 0.03), blue, side * (0.03 + n * 0.0265));
  const dish = add(new THREE.SphereGeometry(0.011, 16, 8, 0, Math.PI * 2, 0, 1.1), white, 0, -0.014);
  dish.rotation.x = Math.PI;
  white.side = THREE.DoubleSide;
  return body;
}

export function createSatellites() {
  const group = new THREE.Group();
  const paths = [[1.3, 0.9, 0.3, 0.16], [1.42, -0.5, 1.4, 0.13], [1.36, 1.45, 2.3, 0.15], [1.52, 0.2, 0.8, 0.1], [1.47, -1.1, 2.9, 0.12]].map(([radius, tilt, turn, speed], i) => {
    const plane = new THREE.Group(), craft = satellite();
    plane.rotation.set(tilt, turn, 0);
    const ring = Array.from({ length: 161 }, (_, k) => new THREE.Vector3(Math.cos(k / 80 * Math.PI) * radius, 0, Math.sin(k / 80 * Math.PI) * radius));
    plane.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ring), new THREE.LineBasicMaterial({ color: '#cfe0ff', transparent: true, opacity: 0.2 })), craft);
    group.add(plane);
    return { craft, radius, speed, start: i * 1.7 };
  });
  return {
    group,
    update(t) {
      for (const { craft, radius, speed, start } of paths) {
        const a = start + t * speed;
        craft.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
        craft.rotation.set(0, -a, Math.PI / 2);
      }
    }
  };
}
