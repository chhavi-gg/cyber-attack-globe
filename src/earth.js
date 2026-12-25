// The Earth: day side, city lights on the night side, moving clouds and a thin layer of air.
import * as THREE from 'three';

export function createEarth(loader, large) {
  const group = new THREE.Group();
  const picture = (name) => {
    const t = loader.load(`img/${name}.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const sun = { value: new THREE.Vector3(1, 0, 0) };
  const ball = new THREE.SphereGeometry(1, 128, 96);
  const vertex = `
    varying vec2 vUv; varying vec3 vN; varying vec3 vP;
    void main() {
      vUv = uv;
      vN = normalize(mat3(modelMatrix) * normal);
      vec4 p = modelMatrix * vec4(position, 1.0);
      vP = p.xyz;
      gl_Position = projectionMatrix * viewMatrix * p;
    }`;

  const surface = new THREE.Mesh(ball, new THREE.ShaderMaterial({
    uniforms: { day: { value: picture(large ? 'earth-day-large' : 'earth-day') }, night: { value: picture('earth-night') }, sun },
    vertexShader: vertex,
    fragmentShader: `
      uniform sampler2D day, night; uniform vec3 sun;
      varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main() {
        vec3 n = normalize(vN), eye = normalize(cameraPosition - vP);
        float light = dot(n, sun);
        float lit = smoothstep(-0.12, 0.3, light);
        vec3 land = texture2D(day, vUv).rgb;
        float sea = smoothstep(0.02, 0.16, land.b - land.r);
        vec3 color = land * (0.25 + 1.45 * max(light, 0.0)) * lit + land * 0.035;
        color = mix(color, color * vec3(0.92, 1.03, 1.12), 0.5);
        float glint = pow(max(dot(reflect(-sun, n), eye), 0.0), 70.0) * sea;
        color += vec3(1.0, 0.93, 0.8) * glint * 0.1 * lit;
        vec3 cities = texture2D(night, vUv).rgb;
        color += pow(cities, vec3(1.25)) * vec3(1.0, 0.82, 0.55) * 2.0 * (1.0 - smoothstep(-0.2, 0.12, light));
        float edge = pow(1.0 - max(dot(n, eye), 0.0), 3.2);
        color += vec3(0.25, 0.55, 1.0) * edge * smoothstep(-0.35, 0.5, light) * 0.85;
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));

  const clouds = new THREE.Mesh(ball, new THREE.ShaderMaterial({
    uniforms: { map: { value: picture('clouds') }, sun },
    vertexShader: vertex, transparent: true, depthWrite: false,
    fragmentShader: `
      uniform sampler2D map; uniform vec3 sun;
      varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main() {
        float light = dot(normalize(vN), sun);
        float cover = texture2D(map, vUv).r;
        vec3 color = vec3(1.0) * (0.03 + 1.15 * smoothstep(-0.15, 0.7, light));
        gl_FragColor = vec4(color, cover * 0.72);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  clouds.scale.setScalar(1.006);

  const air = new THREE.Mesh(ball, new THREE.ShaderMaterial({
    uniforms: { sun }, vertexShader: vertex, transparent: true, depthWrite: false,
    side: THREE.BackSide, blending: THREE.AdditiveBlending,
    fragmentShader: `
      uniform vec3 sun; varying vec3 vN; varying vec3 vP;
      void main() {
        vec3 n = normalize(vN), eye = normalize(cameraPosition - vP);
        float rim = pow(clamp(dot(n, -eye) * 2.3, 0.0, 1.0), 2.4);
        float light = smoothstep(-0.55, 0.6, dot(n, sun));
        gl_FragColor = vec4(vec3(0.24, 0.55, 1.0) * rim * (0.12 + light) * 0.95, 1.0);
        #include <colorspace_fragment>
      }`
  }));
  air.scale.setScalar(1.085);

  // The pictures start at longitude 180, so turn them to match toPoint in geo.js.
  for (const part of [surface, clouds]) part.rotation.y = -Math.PI / 2;
  group.add(surface, clouds, air);
  return {
    group,
    setSun: (direction) => sun.value.copy(direction).normalize(),
    update: (seconds) => { clouds.rotation.y += seconds * 0.004; }
  };
}
