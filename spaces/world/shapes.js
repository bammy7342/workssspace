// 가운데에 놓이는 물체. 모두 3D지만 셰이더로 수채화처럼 칠함 (빛은 늘 왼쪽 위, 연필 테두리)
// 새 모양을 추가할 때: SHAPES에 함수 하나 (반지름 1 정도의 Group을 돌려줌) + config.shapes에 한 줄
import * as THREE from './lib/three.module.min.js';
import { earthMap } from './earth.js';

const NOISE = /* glsl */`
  float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
`;
const VERT = /* glsl */`
  attribute float fold;
  varying vec3 vP, vN, vV; varying float vF;
  void main() {
    vP = position; vF = fold; vN = normalize(normalMatrix * normal);
    vec4 m = modelViewMatrix * vec4(position, 1.); vV = -m.xyz;
    gl_Position = projectionMatrix * m;
  }`;
// color() 부분만 모양마다 다름. 물감 얼룩, 그늘, 가장자리, 종이 결은 같이 씀
const FRAG = body => /* glsl */`
  precision highp float;
  varying vec3 vP, vN, vV; varying float vF;
  uniform float fade; uniform vec3 paper; uniform float px;
  ${NOISE}
  const vec3 INK = vec3(.29, .26, .35);
  ${body.includes('SHADE') ? '' : 'const vec3 SHADE = vec3(.70, .68, .88);'}      // 그늘 색. 모양에서 따로 정할 수 있음
  ${body}
  void main() {
    vec3 n = normalize(vN), v = normalize(vV);
    vec3 c = color(vP);
    float bloom = fbm(vP * 3.1 + 4.);
    c *= .9 + bloom * .24;                                             // 번진 얼룩
    float light = dot(n, normalize(vec3(-.45, .62, .66))) + (fbm(vP * 5.) - .48) * .5;
    float shade = smoothstep(-.12, .3, light);
    c *= mix(SHADE, vec3(1.), shade);                                   // 그늘
    c *= 1. - .14 * (1. - smoothstep(0., .05, abs(light - .1)));       // 물감이 마른 자국
    float edge = 1. - max(dot(n, v), 0.);
    c = mix(c, c * vec3(.74, .70, .86), smoothstep(.62, 1., edge));
    c = mix(c, vec3(1.), smoothstep(.62, 1., light) * .34);            // 종이가 비치는 밝은 곳
    c += (hash(vec3(floor(gl_FragCoord.xy / px), 3.)) - .5) * .045 + (noise(vec3(gl_FragCoord.xy / px * .22, 1.)) - .5) * .05;
    gl_FragColor = vec4(mix(paper, c, fade), 1.);
  }`;
// 연필 테두리: 살짝 부풀린 뒷면
const LINE_VERT = /* glsl */`
  uniform float w; varying vec3 vP; ${NOISE}
  void main() {
    vP = position; vec4 m = modelViewMatrix * vec4(position, 1.);
    m.xyz += normalize(normalMatrix * normal) * w * (.45 + noise(position * 6.) * 1.1) * -m.z * .2;
    gl_Position = projectionMatrix * m;
  }`;
const LINE_FRAG = /* glsl */`
  precision highp float; uniform float fade; uniform vec3 paper; varying vec3 vP; ${NOISE}
  void main() { gl_FragColor = vec4(mix(paper, vec3(.29, .26, .35), fade * (.62 + noise(vP * 14.) * .4)), 1.); }`;

function painted(geo, body, shared, width = .0095) {
  if (!geo.attributes.fold) geo.setAttribute('fold', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(1), 1));
  const g = new THREE.Group();
  const skin = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG(body), uniforms: shared }));
  const line = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, side: THREE.BackSide, uniforms: { ...shared, w: { value: width } } }));
  skin.name = 'skin';      // 누르는 것은 이것만
  g.add(skin, line);
  return g;
}

// ── 자바스크립트 쪽 잡음 (뇌 주름 모양 만들기) ──
const fr = x => x - Math.floor(x);
const hash = (x, y, z) => { x = fr(x * .1031); y = fr(y * .103); z = fr(z * .0973); const d = x * (y + 33.33) + y * (x + 33.33) + z * (z + 33.33); return fr((x + y + 2 * d) * (z + d)); };
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = t => t * t * (3 - 2 * t), l = (a, b, t) => a + (b - a) * t;
  const u = s(x - i), v = s(y - j), w = s(z - k);
  return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w);
}
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 공 모양의 점마다 fn(방향) → { r: [x, y, z], fold }
function mould(geo, fn) {
  const p = geo.attributes.position, fold = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, y, z);
    const o = fn(x / l, y / l, z / l);
    p.setXYZ(i, ...o.r); fold[i] = o.fold;
  }
  geo.setAttribute('fold', new THREE.BufferAttribute(fold, 1));
  geo.computeVertexNormals();
  // 공의 이음매(첫 줄과 마지막 줄)는 법선을 같게 해서 금이 안 보이게
  const n = geo.attributes.normal, w = geo.parameters.widthSegments + 1, rows = geo.parameters.heightSegments + 1;
  for (let j = 0; j < rows; j++) {
    const a = j * w, b = a + w - 1, v = [0, 1, 2].map(k => n.array[a * 3 + k] + n.array[b * 3 + k]), l = Math.hypot(...v) || 1;
    for (const q of [a, b]) n.setXYZ(q, v[0] / l, v[1] / l, v[2] / l);
  }
  return geo;
}

// 고른 양(0~3)을 셰이더가 쓰는 기준값으로. 숫자가 작을수록 넓게 나옴, 9 = 없음
const AMOUNT = { sea: [.535, .485, .435], wood: [9, .54, .475, .40], peak: [9, .80, .70, .58], sand: [9, .575, .515, .45], ice: [9, .93, .84, .70] };
export const landValues = land => ({ seed: { value: new THREE.Vector3(...land.seed) }, ...Object.fromEntries(Object.entries(AMOUNT).map(([k, v]) => [k, { value: v[land[k]] ?? v[1] }])) });
const LAND = /* glsl */`
  uniform vec3 seed; uniform float sea, wood, peak, sand, ice;
  const vec3 SHADE = vec3(.72, .75, .82);
  vec3 color(vec3 q) {
    vec3 p = normalize(q), s = p + seed;
    float lat = abs(p.y);
    vec3 w = p * 1.5 + seed + (vec3(fbm(s * 2.2), fbm(s * 2.2 + 5.), fbm(s * 2.2 + 11.)) - .48) * 1.3;
    float h = (fbm(w) - sea) * 1.25 + (noise(s * 9.) - .5) * .035;
    float land = smoothstep(-.004, .006, h), inland = smoothstep(.012, .05, h);
    vec3 c = mix(vec3(.56, .74, .88), vec3(.80, .90, .95), fbm(s * 2.6 + 9.));
    c = mix(c, vec3(.50, .66, .84), exp(-max(-h, 0.) * 26.) * .55);                        // 바닷가는 진하게
    vec3 ground = mix(vec3(.64, .79, .66), vec3(.79, .88, .78), fbm(s * 4. + 3.));          // 평야
    // 숲: 진한 풀색에 나무 얼룩
    float trees = smoothstep(wood, wood + .05, fbm(s * 2.9 + 23.));
    ground = mix(ground, vec3(.47, .66, .53) * (.88 + smoothstep(.35, .7, noise(s * 34.)) * .22), trees);
    // 사막: 살구빛에 모래 물결. 적도에서 조금 떨어진 곳에 잘 생김
    float dry = smoothstep(sand, sand + .03, fbm(s * 2.1 + 41.) + .07 * (1. - smoothstep(.0, .3, abs(lat - .33))) - smoothstep(.55, .8, lat) * .2);
    float wave = smoothstep(.75, 1., sin((p.y + fbm(s * 3.) * .5) * 95.));
    ground = mix(ground, vec3(.94, .84, .76) * (1. - wave * .07), dry);
    // 산지: 줄기처럼 이어진 잿빛, 가운데는 눈
    float line = 1. - abs(noise(s * 2.7 + (fbm(s * 4.) - .5) * 1.2 + 61.) - .5) * 3.2 + (fbm(s * 7.) - .48) * .5;
    float high = smoothstep(peak, peak + .07, line) * inland, snow = smoothstep(peak + .30, peak + .37, line) * inland;
    ground = mix(ground, vec3(.69, .68, .63), high * .9);
    ground = mix(ground, vec3(.96, .97, .98), snow * .85);
    c = mix(c, ground, land);
    c = mix(c, INK, high * (1. - smoothstep(.0, .045, abs(noise(s * 21.) - .5))) * .5);
    float cold = smoothstep(ice, ice + .05, lat + (fbm(s * 5.) - .5) * .22);
    c = mix(c, vec3(.97, .97, 1.), cold);
    c = mix(c, INK, (1. - smoothstep(.002, .011, abs(h))) * (.35 + noise(s * 22.) * .5));   // 해안선
    return mix(c, vec3(1.), smoothstep(.57, .70, fbm(p * vec3(1.7, 3.4, 1.7) + seed + 31.)) * .55);      // 구름
  }`;

export const SHAPES = {
  // land = 고른 지형 { seed: [x, y, z], sea, wood, peak, sand, ice }. 없으면 지형을 고르기 전의 처음 모양
  planet(shared, land) {
    if (land) return painted(new THREE.SphereGeometry(1, 96, 64), LAND, { ...shared, ...landValues(land) });
    return painted(new THREE.SphereGeometry(1, 96, 64), /* glsl */`
      vec3 color(vec3 q) {
        vec3 p = normalize(q);
        vec3 w = p * 1.5 + (vec3(fbm(p * 2.2), fbm(p * 2.2 + 5.), fbm(p * 2.2 + 11.)) - .48) * 1.3 + vec3(3.1, 1.7, 8.2);
        float h = (fbm(w) - .475) * 1.25 + (noise(p * 9.) - .5) * .035;
        float land = smoothstep(-.004, .006, h);
        vec3 sea = mix(vec3(.56, .74, .88), vec3(.80, .90, .95), fbm(p * 2.6 + 9.));
        sea = mix(sea, vec3(.50, .66, .84), exp(-max(-h, 0.) * 26.) * .55);          // 바닷가는 진하게
        vec3 ground = mix(vec3(.62, .77, .65), vec3(.78, .87, .78), fbm(p * 4. + 3.));
        ground = mix(ground, vec3(.55, .71, .58), smoothstep(.07, .17, h));          // 높은 곳은 진한 풀색
        ground = mix(ground, vec3(.80, .89, .81), smoothstep(.50, .62, fbm(p * 2.1 + 20.)) * .7);          // 군데군데 옅은 풀밭
        vec3 c = mix(sea, ground, land);
        c = mix(c, vec3(.97, .97, 1.), smoothstep(.80, .86, abs(p.y) + (fbm(p * 5.) - .5) * .22));   // 얼음
        float shore = 1. - smoothstep(.002, .011, abs(h));
        c = mix(c, INK, shore * (.35 + noise(p * 22.) * .5));
        float ridge = smoothstep(.07, .10, h) * (1. - smoothstep(.0, .035, abs(noise(p * 16.) - .5)));
        c = mix(c, INK, ridge * .35);
        float cloud = smoothstep(.54, .68, fbm(p * vec3(1.7, 3.4, 1.7) + 31.));
        return mix(c, vec3(1.), cloud * .8);
      }`, shared);
  },

  // 진짜 지구. 대륙은 earth.js의 간단한 지도, 칠하는 법은 행성과 같은 느낌
  earth(shared) {
    const map = new THREE.CanvasTexture(earthMap());
    map.wrapS = THREE.RepeatWrapping; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
    return painted(new THREE.SphereGeometry(1, 96, 64), /* glsl */`
      uniform sampler2D map;
      const vec3 SHADE = vec3(.72, .75, .82);
      vec3 color(vec3 q) {
        vec3 p = normalize(q);
        vec3 w = normalize(p + (vec3(noise(p * 26.), noise(p * 26. + 5.), noise(p * 26. + 11.)) - .5) * .022);      // 손으로 그린 듯 살짝 떨리는 해안선
        vec3 m = texture2D(map, vec2(atan(w.x, w.z) / 6.28318 + .5 + .19, asin(clamp(w.y, -1., 1.)) / 3.14159 + .5)).rgb;      // .19 = 처음에 아시아가 앞에 오게
        float h = m.r - .5, land = smoothstep(-.06, .06, h), lat = abs(p.y);
        vec3 sea = mix(vec3(.56, .74, .88), vec3(.80, .90, .95), fbm(p * 2.6 + 9.));
        sea = mix(sea, vec3(.50, .66, .84), smoothstep(.0, .45, m.r) * .55);
        vec3 ground = mix(vec3(.62, .77, .65), vec3(.78, .87, .78), fbm(p * 4. + 3.));
        float wood = (1. - smoothstep(.10, .26, lat)) + smoothstep(.70, .80, lat) * (1. - smoothstep(.88, .94, lat));      // 열대와 북쪽 숲
        ground = mix(ground, vec3(.50, .68, .54), wood * smoothstep(.34, .55, fbm(p * 6. + 2.)) * .85);
        float rough = (fbm(p * 5.) - .5) * .7;
        ground = mix(ground, vec3(.94, .85, .77), smoothstep(.30, .62, m.g + rough));                  // 사막은 살구빛
        float high = smoothstep(.30, .62, m.b + rough * .6);
        ground = mix(ground, vec3(.72, .74, .72), high * .85);                                          // 산은 회색빛
        vec3 c = mix(sea, ground, land);
        c = mix(c, INK, high * land * (1. - smoothstep(.0, .05, abs(noise(p * 24.) - .5))) * .45);
        c = mix(c, vec3(.97, .97, 1.), smoothstep(.90, .95, lat + (fbm(p * 5.) - .5) * .12));          // 얼음
        return mix(c, INK, (1. - smoothstep(.10, .30, abs(h))) * (.35 + noise(p * 22.) * .5));
      }`, { ...shared, map: { value: map } });
  },

  brain(shared) {
    const body = /* glsl */`
      vec3 color(vec3 p) {
        vec3 pink = vec3(.93, .72, .77), lilac = vec3(.80, .72, .91), blue = vec3(.68, .78, .92), mint = vec3(.70, .84, .84);
        float k = (fbm(p * 2.4) - .5) * .8;
        vec3 c = mix(pink, lilac, smoothstep(-.35, .35, -p.z + k * .6));
        c = mix(c, blue, smoothstep(.25, .75, -p.z + k));
        c = mix(c, mint, smoothstep(.05, .45, -p.y + k * .6) * smoothstep(-.5, .3, p.z) * .75);
        c = mix(c * vec3(.80, .74, .88), c, smoothstep(.1, .8, vF));
        return mix(c, INK, (1. - smoothstep(.02, .17, vF)) * (.5 + noise(p * 20.) * .35));
      }`;
    // 큰 뇌: 앞(+z)이 좁고 뒤가 넓은 달걀꼴 + 가운데 골 + 주름
    const big = mould(new THREE.SphereGeometry(1, 260, 190), (x, y, z) => {
      const wx = noise(x * 3 + 5, y * 3, z * 3) - .5, wy = noise(x * 3, y * 3 + 9, z * 3) - .5, wz = noise(x * 3, y * 3, z * 3 + 13) - .5;
      const side = x < 0 ? 40 : 0;      // 양쪽 주름이 똑같지 않게
      const n = noise(x * 7.6 + wx * 4.6 + side, y * 7.6 + wy * 4.6, z * 7.6 + wz * 4.6) - .5;
      let fold = step(0, .17, Math.abs(n));
      const mid = Math.exp(-((x / .055) ** 2)) * step(-.35, .15, y);
      const groove = Math.exp(-(((y + .16 + z * .32) / .05) ** 2)) * step(.35, .6, Math.abs(x)) * step(-.45, .1, z);      // 옆의 깊은 골
      fold = Math.min(fold, 1 - mid, 1 - groove * .95);
      const r = 1 - .075 * (1 - fold) - .13 * mid - .04 * groove;
      const low = y < -.25 ? .78 + .22 * step(-1, -.25, y) : 1;      // 아래는 납작하게
      const lobe = .08 * Math.exp(-(((y + .42) / .25) ** 2) - (((z - .2) / .45) ** 2)) * step(.3, .7, Math.abs(x));
      return { r: [x * (r + lobe) * (.83 - .09 * z), y * r * .8 * low, z * r * 1.04], fold };
    });
    // 작은 뇌: 뒤쪽 아래, 가로줄
    const little = mould(new THREE.SphereGeometry(1, 120, 110), (x, y, z) => {
      const l = Math.abs(Math.sin((y + x * x * .28) * 15 + noise(x * 4, y * 4, z * 4) * 1.6)), fold = step(0, .5, l);
      const r = 1 - .05 * (1 - fold) - .1 * Math.exp(-((x / .1) ** 2));
      return { r: [x * r * .5, y * r * .27 - .56, z * r * .34 - .62], fold };
    });
    const stem = mould(new THREE.SphereGeometry(1, 40, 40), (x, y, z) => ({ r: [x * (.15 - y * -.03), y * .42 - .78, z * .16 - .2 - y * .1], fold: 1 }));
    const g = new THREE.Group();
    g.add(painted(big, body, shared), painted(little, body, shared, .009), painted(stem, body, shared, .009));
    g.rotation.y = .0;
    return g;
  },
};
