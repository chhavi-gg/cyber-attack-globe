// One glowing light for each attack, all drawn together in a single object.
import * as THREE from 'three';
import { toPoint, spread } from './geo.js';
import { KINDS } from './kinds.js';

const HEIGHT = 1.012;

export function createLights(attacks) {
  const places = spread(attacks.map((a) => toPoint(a.lat, a.lon))).map((p) => new THREE.Vector3(...p));
  const color = new THREE.Color(), tint = [], phase = [];
  attacks.forEach((a, i) => { color.set(KINDS[a.kind].color); tint.push(color.r, color.g, color.b); phase.push((i * 0.37) % 1); });
  const geometry = new THREE.BufferGeometry().setFromPoints(places.map((p) => p.clone().multiplyScalar(HEIGHT)));
  geometry.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3));
  geometry.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 1));
  const state = new THREE.Float32BufferAttribute(new Float32Array(attacks.length), 1);
  geometry.setAttribute('state', state); // 0 hidden, 1 shown, 2 chosen or pointed at
  const uniforms = { time: { value: 0 }, size: { value: 40 } };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `
      attribute vec3 tint; attribute float phase, state; uniform float size;
      varying vec3 vTint; varying float vPhase, vShow, vChosen;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec3 centre = modelMatrix[3].xyz;
        float scale = length(modelMatrix[0].xyz);
        vec3 out_ = normalize(world.xyz - centre);
        float d = length(cameraPosition - centre);
        // Hide lights that are round the far side of the Earth.
        float facing = dot(out_, (cameraPosition - centre) / d) - scale / d;
        vShow = smoothstep(0.0, 0.07, facing) * min(state, 1.0);
        vChosen = max(0.0, state - 1.0);
        vTint = tint; vPhase = phase;
        gl_Position = projectionMatrix * viewMatrix * world;
        gl_PointSize = vShow < 0.01 ? 0.0 : size * scale * (1.0 + vChosen * 0.7) * projectionMatrix[1][1] / gl_Position.w;
      }`,
    fragmentShader: `
      uniform float time; varying vec3 vTint; varying float vPhase, vShow, vChosen;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float core = 1.0 - smoothstep(0.15, 0.21, d);
        float rim = smoothstep(0.17, 0.22, d) - smoothstep(0.27, 0.33, d);
        float glow = pow(1.0 - d, 2.2) * 0.75;
        float beat = fract(time * 0.45 + vPhase);
        float wave = (1.0 - smoothstep(0.0, 0.1, abs(d - 0.25 - beat * 0.7))) * (1.0 - beat) * (0.55 + vChosen * 0.45);
        vec3 c = mix(vTint, vec3(1.0), core * 0.8);
        float alpha = max(max(core, rim), max(glow, wave)) * vShow;
        gl_FragColor = vec4(c, alpha);
        #include <colorspace_fragment>
      }`
  }));
  points.renderOrder = 5;
  points.frustumCulled = false;

  const at = new THREE.Vector3(), centre = new THREE.Vector3(), toEye = new THREE.Vector3(), closest = new THREE.Vector3();
  const position = (i, target) => target.copy(places[i]).multiplyScalar(HEIGHT).applyMatrix4(points.matrixWorld);
  function faces(i, eye) {
    points.getWorldPosition(centre);
    toEye.copy(eye).sub(centre);
    const d = toEye.length(), scale = points.getWorldScale(closest).x;
    return position(i, at).sub(centre).normalize().dot(toEye.divideScalar(d)) > scale / d + 0.02;
  }
  return {
    points, places, position, faces,
    setStates(list) { list.forEach((v, i) => state.setX(i, v)); state.needsUpdate = true; },
    isShown: (i) => state.getX(i) > 0,
    // Which shown light is nearest to the ray, measured as an angle? Easier than hitting a tiny dot.
    pick(ray, reach) {
      let best = -1, least = reach;
      for (let i = 0; i < attacks.length; i++) {
        if (!state.getX(i) || !faces(i, ray.origin)) continue;
        position(i, at);
        const angle = toEye.copy(at).sub(ray.origin).angleTo(ray.direction);
        if (angle < least) { least = angle; best = i; }
      }
      return best;
    },
    update(t, pixels) { uniforms.time.value = t; uniforms.size.value = 0.105 * pixels / 2; }
  };
}
