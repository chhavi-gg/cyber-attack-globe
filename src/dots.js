// Small flat dots. In the world view each country has a honeycomb. Inside a country there is one dot for each report.
import * as THREE from 'three';

const ROOM = 3200;

export function createDots() {
  const geometry = new THREE.BufferGeometry(), color = new THREE.Color();
  const column = (name, width) => { const a = new THREE.BufferAttribute(new Float32Array(ROOM * width), width); a.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(name, a); return a; };
  const spot = column('position', 3), root = column('root', 3), tint = column('tint', 3), aside = column('aside', 2);
  const size = column('size', 1), fade = column('fade', 1), order = column('order', 1), picked = column('picked', 1);
  geometry.setDrawRange(0, 0);
  const uniforms = { unit: { value: 0.001 }, pixels: { value: 800 }, open: { value: 1 } };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `
      attribute vec3 root, tint; attribute vec2 aside; attribute float size, fade, order, picked;
      uniform float unit, pixels, open; varying vec3 vTint; varying float vFade, vSize, vPicked;
      void main() {
        float k = clamp(open * 1.5 - order * 0.5, 0.0, 1.0); k = 1.0 - pow(1.0 - k, 3.0);
        vec4 world = modelMatrix * vec4(normalize(mix(root, position, k)) * 1.002, 1.0);
        vec3 centre = modelMatrix[3].xyz;
        float ball = length(modelMatrix[0].xyz), d = length(cameraPosition - centre);
        // Hide dots that are round the far side of the Earth.
        float facing = dot(normalize(world.xyz - centre), (cameraPosition - centre) / d) - ball / d;
        vFade = fade * smoothstep(0.0, 0.04, facing);
        vTint = tint; vSize = size; vPicked = picked;
        vec4 view = viewMatrix * world;
        view.xy += aside * unit * -view.z; // steps on the screen, so a honeycomb stays tidy from every side
        gl_Position = projectionMatrix * view;
        gl_PointSize = vFade < 0.01 ? 0.0 : (size + 1.0) * unit * projectionMatrix[1][1] * pixels;
      }`,
    fragmentShader: `
      varying vec3 vTint; varying float vFade, vSize, vPicked;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0 * (vSize + 1.0), soft = fwidth(d);
        vec3 c = mix(vTint, vec3(1.0), vPicked * smoothstep(vSize - 2.2 - soft, vSize - 2.2, d));
        gl_FragColor = vec4(c, vFade * (1.0 - smoothstep(vSize - soft * 0.5, vSize + soft * 0.5, d)));
        #include <colorspace_fragment>
      }`
  }));
  points.renderOrder = 5;
  points.frustumCulled = false;

  let dots = [], places = [], began = -9;
  const now = () => performance.now() / 1000;
  const v = new THREE.Vector3(), centre = new THREE.Vector3(), toEye = new THREE.Vector3(), scale = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), eye = new THREE.Vector3(), ahead = new THREE.Vector3();
  const self = {
    points,
    get dots() { return dots; },
    // dots: [{ at, root, aside, color, size, fade }]
    set(list, still) {
      dots = list.slice(0, ROOM);
      places = dots.map((d) => new THREE.Vector3(...d.at));
      dots.forEach((d, i) => {
        color.set(d.color);
        spot.setXYZ(i, ...d.at); root.setXYZ(i, ...(d.root ?? d.at)); tint.setXYZ(i, color.r, color.g, color.b); aside.setXY(i, ...(d.aside ?? [0, 0]));
        size.setX(i, d.size); fade.setX(i, d.fade ?? 1); order.setX(i, (i * 0.618) % 1); picked.setX(i, 0);
      });
      for (const a of [spot, root, tint, aside, size, fade, order, picked]) a.needsUpdate = true;
      geometry.setDrawRange(0, dots.length);
      began = still ? -9 : now();
    },
    fadeTo(i, value) { if (fade.getX(i) !== value) { fade.setX(i, value); fade.needsUpdate = true; } },
    pick(chosen, pointed) {
      dots.forEach((d, i) => { const on = i === chosen || i === pointed; picked.setX(i, i === chosen ? 1 : 0); size.setX(i, d.size * (i === chosen ? 1.35 : 1) + (i === chosen ? 3 : on ? 2 : 0)); });
      picked.needsUpdate = size.needsUpdate = true;
    },
    // Where a dot is in the 3D scene, for one camera.
    position(i, camera, target) {
      target.copy(places[i]).multiplyScalar(1.002).applyMatrix4(points.matrixWorld);
      const [x, y] = dots[i].aside ?? [0, 0];
      if (!x && !y) return target;
      camera.matrixWorld.extractBasis(right, up, ahead);
      const depth = -v.copy(target).applyMatrix4(camera.matrixWorldInverse).z * uniforms.unit.value;
      return target.addScaledVector(right, x * depth).addScaledVector(up, y * depth);
    },
    faces(i, camera) {
      points.getWorldPosition(centre);
      toEye.setFromMatrixPosition(camera.matrixWorld).sub(centre);
      const d = toEye.length();
      return v.copy(places[i]).applyMatrix4(points.matrixWorld).sub(centre).normalize().dot(toEye.divideScalar(d)) > points.getWorldScale(scale).x / d + 0.01;
    },
    // The nearest dot to a ray. The reach is an angle, so nobody has to hit a tiny dot exactly.
    near(ray, reach, camera) {
      let best = -1, least = reach;
      for (let i = 0; i < dots.length; i++) {
        if (fade.getX(i) < 0.5 || !self.faces(i, camera)) continue;
        const angle = self.position(i, camera, eye).sub(ray.origin).angleTo(ray.direction);
        if (angle < least) { least = angle; best = i; }
      }
      return best;
    },
    update(unit, pixels) { uniforms.unit.value = unit; uniforms.pixels.value = pixels; uniforms.open.value = Math.min(1, (now() - began) / 1.1); }
  };
  return self;
}
