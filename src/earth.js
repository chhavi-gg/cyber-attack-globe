// The Earth at night: natural land colours, city lights, country borders, and daylight along one edge.
import * as THREE from 'three';

const vertex = `
  varying vec2 vUv; varying vec3 vN; varying vec3 vP;
  void main() {
    vUv = uv;
    vN = normalize(mat3(modelMatrix) * normal);
    vec4 p = modelMatrix * vec4(position, 1.0);
    vP = p.xyz;
    gl_Position = projectionMatrix * viewMatrix * p;
  }`;

export function createEarth(loader, large) {
  const group = new THREE.Group();
  const picture = (name) => {
    const t = loader.load(`img/${name}.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const sun = { value: new THREE.Vector3(1, 0, 0) }, drift = { value: 0 }, cities = { value: 1 };
  // The chosen country is painted from its own small picture. "box" says which part of the world the picture covers.
  const mask = { value: null }, box = { value: new THREE.Vector4(0, 0, 1, 1) }, filled = { value: 0 };
  const cloudMap = picture('clouds');
  cloudMap.wrapS = THREE.RepeatWrapping;

  const surface = new THREE.Mesh(new THREE.SphereGeometry(1, 256, 160), new THREE.ShaderMaterial({
    uniforms: { day: { value: picture(large ? 'earth-day-large' : 'earth-day') }, night: { value: picture('earth-night') }, clouds: { value: cloudMap }, sun, drift, cities, mask, box, filled },
    vertexShader: vertex,
    fragmentShader: `
      uniform sampler2D day, night, clouds, mask; uniform vec3 sun; uniform vec4 box; uniform float drift, filled, cities;
      varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main() {
        vec3 n = normalize(vN), eye = normalize(cameraPosition - vP);
        float light = dot(n, sun), lit = smoothstep(-0.12, 0.45, light);
        vec3 land = texture2D(day, vUv).rgb;
        land = mix(vec3(dot(land, vec3(0.3, 0.6, 0.1))), land, 1.45);
        float sea = smoothstep(0.0, 0.12, land.b - land.r);
        vec3 color = land * 1.25 * (0.15 + max(light, 0.0) * 1.05) * lit;
        color += vec3(1.0, 0.82, 0.6) * pow(max(dot(reflect(-sun, n), eye), 0.0), 38.0) * sea * 0.8 * lit;
        // The dark side keeps a little of its own colour, so the land is still easy to recognise.
        color += pow(texture2D(night, vUv).rgb, vec3(1.25)) * vec3(1.2, 0.85, 0.5) * 6.5 * cities * (1.0 - lit) + land * 0.27 * (1.0 - lit);
        color = mix(color, vec3(0.06 + max(light, 0.0) * 1.05) * lit, texture2D(clouds, vUv + vec2(drift, 0.0)).r * 0.21);
        vec2 at = (vUv - box.xy) / (box.zw - box.xy);
        if (filled > 0.0 && at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0) color = mix(color, vec3(0.008, 0.03, 0.107), texture2D(mask, at).r * 0.72 * filled);
        color += vec3(0.105, 0.392, 1.0) * pow(1.0 - max(dot(n, eye), 0.0), 2.6) * (0.12 + lit) * 1.1;
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  // The pictures start at longitude 180, so turn them to match toPoint in geo.js.
  surface.rotation.y = -Math.PI / 2;

  const air = new THREE.Mesh(new THREE.SphereGeometry(1.045, 128, 96), new THREE.ShaderMaterial({
    uniforms: { sun }, vertexShader: vertex, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    fragmentShader: `
      uniform vec3 sun; varying vec3 vN; varying vec3 vP;
      void main() {
        vec3 n = normalize(vN), eye = normalize(cameraPosition - vP);
        float rim = pow(clamp(-dot(n, eye) * 3.4, 0.0, 1.0), 2.2);
        gl_FragColor = vec4(vec3(0.105, 0.392, 1.0) * rim * (0.1 + smoothstep(-0.35, 0.5, dot(n, sun)) * 1.5), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  group.add(surface, air);
  return {
    group, filled, cities,
    setSun: (direction) => sun.value.copy(direction).normalize(),
    paint(picture, west, south, east, north) {
      mask.value?.dispose();
      mask.value = picture;
      box.value.set(west / 360 + 0.5, south / 180 + 0.5, east / 360 + 0.5, north / 180 + 0.5);
    },
    update: (seconds) => { drift.value = (drift.value + seconds * 0.0004) % 1; }
  };
}
