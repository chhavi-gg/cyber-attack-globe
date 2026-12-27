// Countries: their borders, which one is under the pointer, and how a chosen one is drawn.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { toPoint, inside, edges, spreadInside } from './geo.js';

const HIGH = 1.0012; // just above the ground

function segments(rings, seen) {
  const out = [];
  for (const r of rings) {
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length, [a, b, c, d] = [r[i], r[i + 1], r[j], r[j + 1]];
      if (Math.abs(a) > 179.9 && Math.abs(c) > 179.9) continue; // the cut at the edge of the map is not a border
      if (seen) { // neighbours share a border: draw it once
        const key = a < c || (a === c && b < d) ? `${a},${b},${c},${d}` : `${c},${d},${a},${b}`;
        if (seen.has(key)) continue;
        seen.add(key);
      }
      // A long straight border would cut through the ball, so give it more points.
      const parts = Math.max(1, Math.ceil(Math.hypot(a - c, b - d) / 2));
      for (let k = 0; k < parts; k++) out.push(...toPoint(b + (d - b) * k / parts, a + (c - a) * k / parts, HIGH), ...toPoint(b + (d - b) * (k + 1) / parts, a + (c - a) * (k + 1) / parts, HIGH));
    }
  }
  return out;
}

export function createLand(countries, earth, limit) {
  const list = Object.entries(countries).map(([code, c]) => ({ code, ...c, box: edges(c.rings) }));
  const byCode = new Map(list.map((c) => [c.code, c])), group = new THREE.Group();

  const seen = new Set(), all = new THREE.BufferGeometry();
  all.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((c) => segments(c.rings, seen)), 3));
  group.add(new THREE.LineSegments(all, new THREE.LineBasicMaterial({ color: '#a9cdf5', transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false })));

  const outline = (width, opacity) => {
    const line = new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({ color: '#dbe9ff', linewidth: width, transparent: true, opacity, depthWrite: false, toneMapped: false }));
    line.visible = false;
    line.frustumCulled = false;
    line.renderOrder = 3;
    group.add(line);
    return (country) => {
      line.visible = Boolean(country);
      if (!country) return;
      line.geometry.dispose();
      line.geometry = new LineSegmentsGeometry().setPositions(segments(country.rings));
    };
  };
  const drawChosen = outline(2.2, 1), drawPointed = outline(1.7, 0.85);
  let chosen = null, pointed = null;

  // Paint one country white on black. The Earth uses it to know where to put the highlight.
  function paint({ rings, box: [x0, y0, x1, y1] }) {
    const wide = Math.max(x1 - x0, y1 - y0), scale = Math.min(limit, Math.max(512, wide * 45)) / wide, canvas = document.createElement('canvas');
    canvas.width = Math.ceil((x1 - x0) * scale); canvas.height = Math.ceil((y1 - y0) * scale);
    const g = canvas.getContext('2d');
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.beginPath();
    for (const r of rings) { for (let i = 0; i < r.length; i += 2) g[i ? 'lineTo' : 'moveTo']((r[i] - x0) * scale, (y1 - r[i + 1]) * scale); g.closePath(); }
    g.fillStyle = '#fff';
    g.fill('evenodd');
    earth.paint(new THREE.CanvasTexture(canvas), x0, y0, x1, y1);
  }
  const spreads = new Map();
  return {
    group,
    get: (code) => byCode.get(code),
    at(lat, lon) { return list.find((c) => lon >= c.box[0] && lon <= c.box[2] && lat >= c.box[1] && lat <= c.box[3] && inside(c.rings, lon, lat))?.code ?? null; },
    choose(code) {
      if (code === chosen) return;
      chosen = code;
      const c = byCode.get(code);
      drawChosen(c);
      if (c) { paint(c); earth.filled.value = 0; }
    },
    point(code) { if (code === chosen) code = null; if (code !== pointed) drawPointed(byCode.get(pointed = code)); },
    // Fade the highlight in and out.
    update(seconds) { earth.filled.value = THREE.MathUtils.clamp(earth.filled.value + (byCode.has(chosen) ? 3 : -4) * seconds, 0, 1); },
    // The same country and number always give the same places, so a dot doesn't jump when you change the month.
    spread(code, count) {
      const key = `${code}${count}`, c = byCode.get(code);
      if (!spreads.has(key)) spreads.set(key, c ? spreadInside(c.rings.slice(0, c.main), count) : []);
      return spreads.get(key);
    },
    // How wide the main part of a country is, as an angle from its middle, and where that middle is.
    fit(code) {
      const c = byCode.get(code), [x0, y0, x1, y1] = edges(c.rings.slice(0, c.main));
      const middle = new THREE.Vector3(...toPoint((y0 + y1) / 2, (x0 + x1) / 2)), p = new THREE.Vector3();
      let far = 0;
      for (const r of c.rings.slice(0, c.main)) for (let i = 0; i < r.length; i += 2) far = Math.max(far, p.set(...toPoint(r[i + 1], r[i])).angleTo(middle));
      return { middle, far };
    }
  };
}
