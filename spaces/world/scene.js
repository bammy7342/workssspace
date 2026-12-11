// 3D 공간. 가운데 물체, 생각 그림, 가지, 카메라. 저장이나 화면 글씨는 모르고 map.js가 부름
import * as THREE from './lib/three.module.min.js';
import { config } from './config.js';
import { SHAPES, landValues } from './shapes.js';
import { picture } from './paint.js';
import { depthSize, depthReach, placeAll } from './place.js';

THREE.ColorManagement.enabled = false;      // 그린 색 그대로 보이게
const PAPER = new THREE.Color('#f1f0f6');
const V = a => new THREE.Vector3(...a);

export function makeRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.outputColorSpace = THREE.LinearSRGBColorSpace;
  return r;
}
export const shared = px => ({ fade: { value: 1 }, paper: { value: PAPER }, px: { value: px } });

export const scrap = o => o.traverse(x => { x.geometry?.dispose(); x.material?.uniforms?.map?.value?.dispose?.(); x.material?.dispose(); });

// 목록과 고르기 창에 쓰는 물체 그림 한 장. 같은 모양과 지형은 한 번만 그려 둠
const shots = new Map();
let booth = null;      // 사진 찍는 화면 하나를 계속 씀 (파일이 많아도 3D를 여러 번 켜지 않게)
export function portrait(shape, land) {
  const key = shape + JSON.stringify(land ?? null);
  if (shots.has(key)) return shots.get(key);
  if (!booth || booth.r.getContext().isContextLost()) {
    const canvas = document.createElement('canvas'), cam = new THREE.PerspectiveCamera(30, 1, .1, 20);
    booth = { canvas, r: makeRenderer(canvas), cam };
    booth.r.setSize(420, 420, false);
    cam.position.set(2.75, 1.5, 4.1); cam.lookAt(0, -.06, 0);
  }
  const s = new THREE.Scene(), body = SHAPES[shape](shared(1), land);
  s.add(body);
  booth.r.render(s, booth.cam);
  shots.set(key, booth.canvas.toDataURL());
  scrap(body);
  return shots.get(key);
}

// 지형 고르기 창의 돌려 보는 물체. 가만두면 천천히 돎
export function createGlobe(host, shape, land) {
  const canvas = document.createElement('canvas');
  host.append(canvas);
  const r = makeRenderer(canvas), ratio = Math.min(devicePixelRatio || 1, 2), s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 20);
  r.setPixelRatio(ratio);
  const body = SHAPES[shape](shared(ratio), land), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  s.add(body);
  let a = .55, b = .3, frame = 0, last = performance.now(), drag = null;
  const tick = time => {
    const dt = Math.min(.05, (time - last) / 1000); last = time;
    if (!drag && !still) a -= dt * .16;
    cam.position.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).multiplyScalar(4.5); cam.lookAt(0, 0, 0);
    r.render(s, cam);
    frame = requestAnimationFrame(tick);
  };
  const fit = new ResizeObserver(() => { const n = Math.max(1, Math.min(host.clientWidth, host.clientHeight)); r.setSize(n, n, false); });
  fit.observe(host);
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, a, b }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (drag) { a = drag.a - (e.clientX - drag.x) * .008; b = Math.max(-1.35, Math.min(1.35, drag.b + (e.clientY - drag.y) * .008)); } });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { drag = null; });
  frame = requestAnimationFrame(tick);
  return {
    set(land) { const v = landValues(land); body.traverse(o => { if (o.name === 'skin') for (const k in v) o.material.uniforms[k].value = v[k].value; }); },
    destroy() { cancelAnimationFrame(frame); fit.disconnect(); scrap(body); r.dispose(); r.forceContextLoss(); canvas.remove(); },
  };
}

// 가지와 이은 선. 연필로 그은 것처럼 끊기고 굵기가 다름
const lineMat = (color, dashed) => new THREE.ShaderMaterial({
  uniforms: { c: { value: new THREE.Color(color) }, paper: { value: PAPER }, fade: { value: 1 }, dash: { value: dashed ? 1 : 0 } },
  vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `precision highp float; varying vec2 u; uniform vec3 c, paper; uniform float fade, dash;
    float h(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
    void main() { if (dash > .5 && fract(u.x * 16.) > .55) discard;
      float g = h(floor(u * vec2(90., 3.))); gl_FragColor = vec4(mix(paper, c, fade * (.86 + g * .14)), 1.); }`,
});

export function createScene(host, { shape, land, onNode, onSurface, onMoved, onFrame, onHover }) {
  const repaint = () => PAPER.set(getComputedStyle(host).getPropertyValue('--wo-paper').trim() || '#f1f1f3');      // 흐려질 때 섞이는 바탕색
  repaint();
  const canvas = document.createElement('canvas');
  host.prepend(canvas);
  const renderer = makeRenderer(canvas);
  const ratio = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(ratio);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(36, 1, .02, 60);
  const paint = shared(ratio);
  const skins = [];
  let core = null;
  function setLand(land) {
    if (core) { scene.remove(core); scrap(core); }
    core = SHAPES[shape](paint, land);
    skins.length = 0;
    core.traverse(o => { if (o.name === 'skin') skins.push(o); });
    scene.add(core);
  }
  setLand(land);
  const base = config.shapes[shape].base;

  // 누를 자리 표시
  const pin = new THREE.Mesh(new THREE.RingGeometry(.045, .062, 28), new THREE.MeshBasicMaterial({ color: '#4a4358', transparent: true, opacity: .75, side: THREE.DoubleSide }));
  pin.visible = false;
  scene.add(pin);

  // ── 생각들 ──
  let nodes = new Map(), focus = 'root', near = new Set(['root']), only = null;
  const at = new Map();            // id → 공간 속 자리
  const things = new Map();        // id → { sprite, line }
  const ties = new Map();          // 따로 이은 선
  const textures = new Map();
  const texture = (mark, color, kind) => {
    const c = picture(base, mark, color, kind);
    if (!textures.has(c)) { const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.anisotropy = 4; textures.set(c, t); }
    return textures.get(c);
  };
  const tube = (a, b, r1, r2, bend) => {
    const mid = a.clone().add(b).multiplyScalar(.5).add(bend), geo = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 18, 1, 5);
    // 끝으로 갈수록 가늘게
    const p = geo.attributes.position, n = geo.attributes.normal, u = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) { const r = r1 + (r2 - r1) * u.getX(i) - 1; p.setXYZ(i, p.getX(i) + n.getX(i) * r, p.getY(i) + n.getY(i) * r, p.getZ(i) + n.getZ(i) * r); }
    return geo;
  };
  const bendOf = (a, b, k) => new THREE.Vector3().crossVectors(b.clone().sub(a), new THREE.Vector3(.3, 1, .2)).normalize().multiplyScalar(a.distanceTo(b) * k);

  function place() { at.clear(); for (const [id, v] of placeAll(nodes.values())) at.set(id, V(v.at)); }
  function drawLine(n) {
    const t = things.get(n.id), a = at.get(n.parent), b = at.get(n.id), dir = b.clone().sub(a).normalize();
    const from = n.parent === 'root' ? .6 : depthSize(n.depth - 1) * .3;
    t.line.geometry.dispose();
    const s = depthSize(n.depth);
    t.line.geometry = tube(a.clone().addScaledVector(dir, from), b.clone().addScaledVector(dir, -s * .22), s * .027, s * .012, bendOf(a, b, .07));
  }
  // 따로 이은 점선. 바깥으로 휘게, 양쪽 끝은 그림을 덮지 않게 조금 짧게
  const tieTube = (a, b, l) => {
    const way = b.clone().sub(a), len = way.length(), cut = id => Math.min(len * .3, depthSize(nodes.get(id).depth) * .42);
    way.normalize();
    const mid = a.clone().add(b).multiplyScalar(.5), out = mid.lengthSq() > .001 ? mid.clone().normalize() : new THREE.Vector3(0, 1, 0);
    return tube(a.clone().addScaledVector(way, cut(l.a)), b.clone().addScaledVector(way, -cut(l.b)), .008, .008, out.multiplyScalar(Math.max(.25, 2.6 - mid.length() * 1.1) * Math.min(1, len)));
  };

  // list = [{ id, parent, p, mark, color, depth, kind }], links = [{ id, a, b }]
  function set(list, links) {
    nodes = new Map(list.map(n => [n.id, n]));
    place();
    for (const [id, t] of things) if (!nodes.has(id)) { scene.remove(t.sprite, t.line); t.sprite.material.dispose(); t.line.geometry.dispose(); t.line.material.dispose(); things.delete(id); }
    for (const n of list) {
      if (n.id === 'root') continue;
      let t = things.get(n.id);
      if (!t) {
        t = { sprite: new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })), line: new THREE.Mesh(new THREE.BufferGeometry(), lineMat(n.color)), shown: 0, grow: 0 };
        t.sprite.userData.id = n.id;
        scene.add(t.sprite, t.line);
        things.set(n.id, t);
      }
      t.sprite.material.map = texture(n.mark, n.color, n.kind);
      t.line.material.uniforms.c.value.set(n.line);
      t.line.visible = !n.loose;
      t.sprite.position.copy(at.get(n.id));
      drawLine(n);
    }
    for (const [id, m] of ties) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); ties.delete(id); }
    for (const l of links) {
      const a = at.get(l.a), b = at.get(l.b);
      if (!a || !b) continue;
      const m = new THREE.Mesh(tieTube(a, b, l), lineMat('#6d6488', true));
      m.userData = l;
      scene.add(m); ties.set(l.id, m);
    }
    look(focus, true);
  }

  // ── 카메라. 지금 값이 목표 값으로 부드럽게 따라감 ──
  const now = { t: new THREE.Vector3(), a: .55, b: .3, d: 11 }, goal = { t: new THREE.Vector3(), a: .55, b: .3, d: 5.6 };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  // 이 생각과 이어진 것이 화면에 다 들어오는 거리
  const reachOf = id => {
    const some = only && id === 'root';
    const far = Math.max(0, ...[...nodes.values()].filter(n => some ? only.has(n.id) : n.parent === id || nodes.get(n.parent)?.parent === id).map(n => at.get(n.id).distanceTo(at.get(id)) + depthSize(n.depth) * .5));
    const d = nodes.get(id)?.depth ?? 0, least = id === 'root' ? 6.2 : Math.max(depthSize(d) * 5.2, depthReach(d) * 2.7);
    return Math.max(least, Math.min(id === 'root' ? (some ? 12 : 9.4) : least * 1.8, far * (id === 'root' ? 3.15 : 2.75)));
  };
  // 어떤 생각으로 다가가기. stay = 카메라 방향과 거리는 그대로
  function look(id, stay = false) {
    if (!nodes.has(id)) id = 'root';
    focus = id; pin.visible = false;
    near = new Set([id]);
    for (let n = nodes.get(id); n?.parent; n = nodes.get(n.parent)) near.add(n.parent);
    for (const n of nodes.values()) if (n.parent === id || nodes.get(n.parent)?.parent === id) near.add(n.id);
    for (const m of ties.values()) if (m.userData.a === id || m.userData.b === id) { near.add(m.userData.a); near.add(m.userData.b); }
    if (only && id === 'root') near = new Set(['root', ...only]);
    goal.t.copy(at.get(id) ?? new THREE.Vector3());
    if (!stay) {
      goal.d = reachOf(id);
      if (id !== 'root') {                     // 물체 뒤에 있으면 앞으로 돌아 나오게
        const p = at.get(id), a = Math.atan2(p.x, p.z) + .95, b = Math.asin(Math.max(-1, Math.min(1, p.y / p.length())));
        goal.a = now.a + Math.atan2(Math.sin(a - now.a), Math.cos(a - now.a));
        goal.b = Math.max(-.9, Math.min(1, b * .4 + .16));
      }
    }
    wake();
  }
  const aim = () => {
    cam.position.set(Math.sin(now.a) * Math.cos(now.b), Math.sin(now.b), Math.cos(now.a) * Math.cos(now.b)).multiplyScalar(now.d).add(now.t);
    cam.near = Math.max(.01, now.d * .04); cam.updateProjectionMatrix();
    cam.lookAt(now.t); cam.updateMatrixWorld();
  };

  // ── 그리기. 움직일 것이 있을 때만 ──
  let frame = 0, last = 0, size = [1, 1];
  const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  function tick(time) {
    const dt = Math.min(.05, Math.max(.001, (time - last) / 1000)); last = time;
    const k = still.matches ? 1 : 1 - Math.exp(-dt * 5.2);
    let moving = now.t.distanceTo(goal.t) > .0008 * goal.d || Math.abs(now.a - goal.a) > .0008 || Math.abs(now.b - goal.b) > .0008 || Math.abs(now.d - goal.d) > .001 * goal.d;
    now.t.lerp(goal.t, k); for (const c of ['a', 'b', 'd']) now[c] += (goal[c] - now[c]) * k;
    aim();
    const want = focus === 'root' ? 1 : .45;
    const ease = (v, to) => { if (Math.abs(v - to) < .01) return to; moving = true; return v + (to - v) * k; };
    paint.fade.value = ease(paint.fade.value, want);
    for (const [id, t] of things) {
      const n = nodes.get(id);
      t.shown = ease(t.shown, near.has(id) ? 1 : config.fade);
      t.grow = ease(t.grow, 1);
      t.sprite.material.opacity = t.shown;
      t.sprite.scale.setScalar(depthSize(n.depth) * 1.25 * (.4 + t.grow * .6) * (id === hover ? 1.07 : 1));
      t.line.material.uniforms.fade.value = t.shown * t.grow;
    }
    for (const m of ties.values()) m.material.uniforms.fade.value = ease(m.material.uniforms.fade.value, (focus === 'root' ? near.has(m.userData.a) && near.has(m.userData.b) : m.userData.a === focus || m.userData.b === focus) ? 1 : config.fade);
    renderer.render(scene, cam);
    onFrame(spot);
    frame = moving ? requestAnimationFrame(tick) : 0;
  }
  // 화면 속 자리. 글씨를 놓을 때 씀: { x, y, r: 그림 반지름(px), dim, hidden }
  const tmp = new THREE.Vector3();
  function spot(id) {
    const p = at.get(id), n = nodes.get(id);
    tmp.copy(p).project(cam);
    const d = cam.position.distanceTo(p), r = depthSize(n.depth) * 1.25 / 2 / (d * Math.tan(cam.fov * Math.PI / 360)) * size[1] / 2;
    const o = { x: (tmp.x + 1) / 2 * size[0], y: (1 - tmp.y) / 2 * size[1], r: id === 'root' ? r * 1.7 : r, d, near: near.has(id), hidden: tmp.z > 1 };
    if (id !== 'root' && !o.hidden) {          // 가운데 물체에 가렸는지
      const dir = p.clone().sub(cam.position).normalize(), t = -cam.position.dot(dir);
      if (t > 0 && t < d && cam.position.clone().addScaledVector(dir, t).length() < .92) o.hidden = true;
    }
    return o;
  }

  // ── 손 ──
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const cast = e => { const b = canvas.getBoundingClientRect(); mouse.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(mouse, cam); };
  // 그림의 투명한 귀퉁이는 빼고 고름
  function hit(e) {
    cast(e);
    const skin = ray.intersectObjects(skins, false)[0];
    const s = ray.intersectObjects([...things.values()].filter(t => t.shown > .1).map(t => t.sprite), false)
      .find(x => Math.hypot(x.uv.x - .5, x.uv.y - .47) < .42 && (!skin || x.distance < skin.distance));
    return s ? { id: s.object.userData.id } : skin ? { id: 'root', point: skin.point, normal: skin.face.normal.clone().transformDirection(skin.object.matrixWorld) } : null;
  }
  let hover = null, drag = null;
  canvas.addEventListener('pointerdown', e => {
    if (e.button) return;
    const on = hit(e);
    drag = { x: e.clientX, y: e.clientY, on, moved: false, a: goal.a, b: goal.b };
    if (on && on.id !== 'root') {
      const p = at.get(on.id), away = cam.getWorldDirection(new THREE.Vector3());
      drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(away, p);
      drag.off = ray.ray.intersectPlane(drag.plane, new THREE.Vector3())?.sub(p) ?? new THREE.Vector3();
    }
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) {
      const on = hit(e), id = on && on.id !== 'root' ? on.id : null;
      const add = on?.point && focus === 'root';
      pin.visible = !!add;
      if (add) { pin.position.copy(on.point).addScaledVector(on.normal, .02); pin.lookAt(pin.position.clone().add(on.normal)); }
      canvas.style.cursor = on ? 'pointer' : 'grab';
      if (hover !== id) { hover = id; onHover(id); }
      wake();
      return;
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true; pin.visible = false;
    canvas.style.cursor = 'grabbing';
    if (drag.plane) {
      cast(e);
      const q = ray.ray.intersectPlane(drag.plane, new THREE.Vector3());
      if (!q) return;
      const n = nodes.get(drag.on.id), p = q.sub(drag.off);
      if (p.length() < 1.35) p.setLength(1.35);      // 가운데 물체 속으로 들어가지 않게
      n.p = p.sub(at.get(n.parent)).toArray();
      refresh();
    } else {
      goal.a = now.a = drag.a - dx * .006; goal.b = now.b = Math.max(-1.35, Math.min(1.35, drag.b + dy * .006));
    }
    wake();
  });
  const up = () => {
    const d = drag; drag = null;
    if (!d) return;
    canvas.style.cursor = 'grab';
    if (d.moved) { if (d.plane) onMoved(d.on.id, nodes.get(d.on.id).p.map(v => Math.round(v * 1000) / 1000)); return; }
    if (!d.on) return;
    if (d.on.id === 'root' && focus === 'root') onSurface(d.on.point.clone().normalize().toArray()); else onNode(d.on.id);
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointerleave', () => { pin.visible = false; if (hover) { hover = null; onHover(null); } wake(); });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    goal.d = Math.max(reachOf(focus) * .35, Math.min(14, goal.d * Math.exp(e.deltaY * .0012)));
    wake();
  }, { passive: false });
  // 끌어 옮기는 동안: 그 아래 가지와 이은 선까지 같이
  function refresh() {
    place();
    for (const n of nodes.values()) if (n.id !== 'root') { things.get(n.id).sprite.position.copy(at.get(n.id)); drawLine(n); }
    for (const m of ties.values()) {
      const a = at.get(m.userData.a), b = at.get(m.userData.b);
      m.geometry.dispose(); m.geometry = tieTube(a, b, m.userData);
    }
  }

  const fit = new ResizeObserver(() => {
    size = [Math.max(1, host.clientWidth), Math.max(1, host.clientHeight)];
    renderer.setSize(...size, false);
    cam.aspect = size[0] / size[1];
    // 창이 좁으면 옆이 잘리지 않게 넓게 봄
    cam.fov = 2 * Math.atan(Math.tan(Math.PI / 10) * Math.max(1, Math.min(2, 1.22 / cam.aspect))) * 180 / Math.PI;
    wake();
  });
  fit.observe(host);
  return {
    set, look, spot,
    repaint() { repaint(); wake(); },      // 밝게·어둡게가 바뀌었을 때
    setLand(land) { setLand(land); wake(); },
    // 화면의 이 자리에 있는 생각의 id (가운데 물체는 'root'). 그 그림을 살짝 키워서 보여 줌
    pick(e) { const id = hit(e)?.id ?? null; hover = id === 'root' ? null : id; wake(); return id; },
    // 지금 앞에 보이는 쪽. 새 생각을 보이는 곳에 놓으려고
    face: () => cam.position.clone().normalize().toArray(),
    // 처음 화면에서 이 생각들만 진하게. null이면 모두
    only: ids => { only = ids && new Set(ids); look(focus, focus !== 'root'); },
    zoom: k => { goal.d = Math.max(reachOf(focus) * .35, Math.min(14, goal.d * k)); wake(); },
    destroy() {
      fit.disconnect(); cancelAnimationFrame(frame);
      scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
      textures.forEach(t => t.dispose());
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    },
  };
}
