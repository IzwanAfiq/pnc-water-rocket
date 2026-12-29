// 3D world: field, launcher, water rocket, parachute and spray.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BOTTLE, NOSE, FIN_SHAPE, ZONE, TARGET_R } from './sim.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o; };
const cyl = (a, b, r, m) => {
  const d = b.clone().sub(a), o = mesh(new THREE.CylinderGeometry(r, r, d.length(), 12), m);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize());
  return o;
};
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function textSprite(text, scale = 3, bg = 'rgba(10,16,48,.85)') {
  const t = canvasTex(256, 96, (g, w, h) => {
    g.fillStyle = bg; g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 18); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 46px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t }));
  s.scale.set(scale, scale * 0.375, 1);
  return s;
}

// PET 1.5 L profile, nozzle mouth at y = 0, [y, radius]
const PROFILE = [[0,.0125],[.022,.0128],[.026,.0165],[.031,.0135],[.042,.0165],[.062,.027],[.085,.0375],[.108,.044],[.125,.045],
  [.15,.0435],[.175,.041],[.2,.0435],[.215,.045],[.28,.045],[.295,.043],[.308,.034],[.31,.015]];
export function radiusAt(y) {
  for (let i = 1; i < PROFILE.length; i++) if (y <= PROFILE[i][0]) {
    const [y0, r0] = PROFILE[i - 1], [y1, r1] = PROFILE[i];
    return r0 + (r1 - r0) * Math.max(0, y - y0) / (y1 - y0);
  }
  return 0.015;
}
// height of the water surface for a volume in mL (rocket upright, nozzle down)
export function waterHeight(ml) {
  let v = 0; const step = 0.002;
  for (let y = 0; y < 0.31; y += step) {
    v += Math.PI * radiusAt(y + step / 2) ** 2 * step * 1e6 * 0.97;
    if (v >= ml) return y + step;
  }
  return 0.31;
}

export function buildRocket(r, logo, env) {
  const g = new THREE.Group();
  const paint = std(r.color, { roughness: 0.35, metalness: 0.1 }), stripe = std(r.stripe, { roughness: 0.4 });
  const pts = PROFILE.map(([y, x]) => new THREE.Vector2(x, y));
  pts.push(new THREE.Vector2(0.001, 0.306));
  const pet = new THREE.MeshPhysicalMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.3, roughness: 0.04, clearcoat: 1,
    envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false, specularIntensity: 1 });
  const bottle = mesh(new THREE.LatheGeometry(pts, 48), pet); bottle.renderOrder = 2; g.add(bottle);

  const water = mesh(new THREE.BufferGeometry(), std(0x1e9bff, { transparent: true, opacity: 0.62, roughness: 0.1 }));
  water.renderOrder = 1; water.castShadow = false; g.add(water);
  let lastMl = -1;
  g.userData.setWater = ml => {
    ml = Math.round(ml / 5) * 5;
    if (ml === lastMl) return; lastMl = ml;
    water.geometry.dispose();
    water.visible = ml > 0;
    if (!ml) { water.geometry = new THREE.BufferGeometry(); return; }
    const h = waterHeight(ml), p = [new THREE.Vector2(0.001, 0.001)];
    for (let y = 0.001; y < h; y += 0.006) p.push(new THREE.Vector2(radiusAt(y) * 0.97, y));
    p.push(new THREE.Vector2(radiusAt(h) * 0.97, h), new THREE.Vector2(0.001, h));
    water.geometry = new THREE.LatheGeometry(p, 40);
  };

  // nozzle ring and collar
  g.add(mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.012, 24), std(0x222831, { metalness: 0.5 }), 0, 0.012));
  // label with logo
  const label = canvasTex(1024, 192, (c, w, h) => {
    c.fillStyle = r.color; c.fillRect(0, 0, w, h);
    c.fillStyle = r.stripe; c.fillRect(0, 0, w, 14); c.fillRect(0, h - 14, w, 14);
    for (let i = 0; i < 2; i++) {
      const x = i * w / 2 + 70;
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x + 76, h / 2, 76, 0, 7); c.fill();
      if (logo.complete) c.drawImage(logo, x + 10, h / 2 - 70, 132, 140);
      c.font = 'italic 900 54px sans-serif'; c.lineWidth = 8; c.strokeStyle = '#0a1030'; c.textBaseline = 'middle';
      c.strokeText('PNC ROCKET', x + 170, h / 2); c.fillText('PNC ROCKET', x + 170, h / 2);
    }
  });
  g.add(mesh(new THREE.CylinderGeometry(0.0456, 0.0456, 0.058, 48, 1, true), new THREE.MeshStandardMaterial({ map: label, roughness: 0.35, side: THREE.DoubleSide }), 0, 0.247));
  for (const y of [0.125, 0.212]) { const t = mesh(new THREE.TorusGeometry(radiusAt(y) + 0.0006, 0.0022, 8, 48), stripe, 0, y); t.rotation.x = Math.PI / 2; g.add(t); }

  // fins: inner edge follows the bottle
  const f = FIN_SHAPE[r.finShape], cr = r.finH / 100, ct = cr * f.ct, y0 = r.clearance / 100, out = r.span / 200;
  const shape = new THREE.Shape();
  shape.moveTo(radiusAt(y0) - 0.001, y0);
  for (let i = 1; i <= 10; i++) { const y = y0 + cr * i / 10; shape.lineTo(radiusAt(y) - 0.001, y); }
  const tipLo = y0 + (cr - ct) * (1 - f.sweep);
  if (r.finShape === 'elliptic') shape.quadraticCurveTo(out * 1.08, y0 + cr * 0.85, out, tipLo + ct * 0.5), shape.quadraticCurveTo(out, tipLo, out * 0.92, y0);
  else { shape.lineTo(out, tipLo + ct); shape.lineTo(out, tipLo); }
  shape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(shape, { depth: r.finMat === 'straw' ? 0.0045 : 0.0022, bevelEnabled: false });
  finGeo.translate(0, 0, -0.0016);
  const finMat = r.finMat === 'clear' ? std(r.color, { transparent: true, opacity: 0.45, roughness: 0.1 }) : paint;
  for (let i = 0; i < r.finCount; i++) { const fin = mesh(finGeo, finMat); fin.rotation.y = i / r.finCount * Math.PI * 2 + 0.4; g.add(fin); }

  // nose
  const n = NOSE[r.nose], nose = new THREE.Group(); nose.position.y = 0.292;
  if (r.nose !== 'flat') {
    const p = [new THREE.Vector2(0.0462, -0.012)], L = n.len;
    for (let i = 0; i <= 16; i++) {
      const k = i / 16;
      const x = r.nose === 'cone' ? 1 - k : r.nose === 'round' ? Math.sqrt(Math.max(0, 1 - k * k)) : Math.pow(Math.max(0, 1 - k * k), 0.75);
      p.push(new THREE.Vector2(Math.max(0.0005, 0.0462 * x), k * L + 0.008));
    }
    nose.add(mesh(new THREE.LatheGeometry(p, 40), paint));
    const band = mesh(new THREE.TorusGeometry(0.046, 0.0025, 8, 40), stripe, 0, -0.004); band.rotation.x = Math.PI / 2; nose.add(band);
  }
  g.add(nose);
  g.userData.nose = nose;
  g.traverse(o => { if (o.material && env) o.material.envMap = env; });
  g.userData.setWater(0);
  return g;
}

export function buildChute(r) {
  const g = new THREE.Group(), R = r.chute / 200, L = r.shroud / 100;
  const cols = ['#19b394', '#8bd17c', '#ffd23f', '#f28c28', '#c0392b', '#34495e', '#1e9bff', '#8e5cf7'];
  const cap = 1.15;
  cols.forEach((c, i) => {
    const s = new THREE.SphereGeometry(R, 6, 8, i * Math.PI / 4, Math.PI / 4, 0, cap);
    g.add(mesh(s, std(c, { side: THREE.DoubleSide, roughness: 0.55 }), 0, L - R * Math.cos(cap) * 0.6));
  });
  const rimY = L - R * Math.cos(cap) * 0.6 + R * Math.cos(cap), rimR = R * Math.sin(cap);
  const pts = [];
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; pts.push(V3(-Math.cos(a) * rimR, rimY, Math.sin(a) * rimR), V3(0, 0.05, 0)); }
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x222222 })));
  g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 16), std(r.pad === 'none' ? '#dddddd' : r.pad === 'sponge' ? '#ffd23f' : '#b08050'), 0, 0.03));
  const egg = mesh(new THREE.SphereGeometry(0.024, 24, 18), std('#f3dfc4', { roughness: 0.5 }), 0, -0.02); egg.scale.y = 1.3; g.add(egg);
  g.userData.egg = egg;
  return g;
}

export class World {
  constructor(canvas) {
    const R = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    R.setPixelRatio(Math.min(devicePixelRatio, 2));
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
    const S = this.scene = new THREE.Scene();
    S.fog = new THREE.Fog(0xbfdcf5, 120, 520);
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.08, 1500);
    this.env = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture;

    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, fog: false, depthWrite: false,
      vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 p;void main(){vec3 d=normalize(p);float h=max(d.y,0.);vec3 c=mix(vec3(.75,.86,.96),vec3(.12,.42,.82),pow(h,.55));float s=max(dot(d,normalize(vec3(-.4,.55,.5))),0.);c+=vec3(1.,.9,.7)*(pow(s,600.)*2.+pow(s,12.)*.18);gl_FragColor=vec4(c,1.);}' }));
    S.add(sky); this.sky = sky;
    S.add(new THREE.HemisphereLight(0xcfe6ff, 0x4c6b2f, 1.1));
    const sun = this.sun = new THREE.DirectionalLight(0xfff1d8, 2.4);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004;
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 60 });
    S.add(sun, sun.target);

    const grass = canvasTex(512, 512, (c, w, h) => {
      c.fillStyle = '#4f8a32'; c.fillRect(0, 0, w, h); c.fillStyle = '#58953a'; c.fillRect(0, 0, w / 2, h);
      for (let i = 0; i < 9000; i++) { c.strokeStyle = `hsl(${85 + Math.random() * 30},${40 + Math.random() * 30}%,${22 + Math.random() * 30}%)`; const x = Math.random() * w, y = Math.random() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.random() * 4 - 2, y - 3 - Math.random() * 6); c.stroke(); }
    });
    grass.wrapS = grass.wrapT = THREE.RepeatWrapping; grass.repeat.set(150, 150);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), std(0xffffff, { map: grass, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; S.add(ground);
    this.decor(); this.launcher();
    this.marks = new THREE.Group(); S.add(this.marks);

    const N = 700, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3).fill(-50), 3));
    this.spray = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xd8f0ff, size: 0.045, transparent: true, opacity: 0.8, depthWrite: false }));
    this.spray.frustumCulled = false; S.add(this.spray);
    this.drops = Array.from({ length: N }, () => ({ v: V3(0, 0, 0), life: 0 })); this.di = 0;
    this.wind = { x: 0, z: 0 };
  }

  decor() {
    const S = this.scene;
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const trunk = std(0x6b4a2b), leaves = [std(0x2f6b2f), std(0x3f7f34), std(0x276049)];
    const tg = new THREE.CylinderGeometry(0.3, 0.45, 3, 7), lg = new THREE.IcosahedronGeometry(2.4, 1);
    for (let i = 0; i < 150; i++) {
      const side = i % 3, x = side === 2 ? 135 + rnd() * 60 : -30 + rnd() * 180, z = side === 2 ? -80 + rnd() * 160 : (side ? 1 : -1) * (42 + rnd() * 35);
      const s = 0.8 + rnd() * 0.9;
      const a = mesh(tg, trunk, x, 1.5 * s, z), b = mesh(lg, leaves[i % 3], x, (3.4 + rnd()) * s, z);
      a.scale.setScalar(s); b.scale.set(s, s * 1.15, s); S.add(a, b);
    }
    // school block
    const wall = std(0xf3ead6), roof = std(0xa63d2f), glass = std(0x2b4a6b, { roughness: 0.2, metalness: 0.4 });
    S.add(mesh(new THREE.BoxGeometry(46, 9, 10), wall, 45, 4.5, -70), mesh(new THREE.BoxGeometry(48, 1.4, 12), roof, 45, 9.6, -70));
    for (let i = 0; i < 12; i++) for (const y of [2.6, 6.4]) S.add(mesh(new THREE.BoxGeometry(2.2, 1.8, 0.2), glass, 25 + i * 3.6, y, -64.9));
    // canopies and spectators behind the launch area
    const shirt = [0x1e9bff, 0xff7a00, 0xe5383b, 0xffffff, 0x8e5cf7, 0x19b394].map(c => std(c));
    const skin = std(0xc68a5c), body = new THREE.CapsuleGeometry(0.2, 0.6, 3, 8), head = new THREE.SphereGeometry(0.16, 12, 10), pole = std(0xdddddd);
    for (const [x, z, c] of [[-3, -13, 0x1f4fd1], [6, -13, 0xd13b3b], [15, -13, 0x1f4fd1]]) {
      const t = mesh(new THREE.ConeGeometry(2.6, 1, 4), std(c), x, 2.9, z); t.rotation.y = Math.PI / 4; S.add(t);
      for (const [dx, dz] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) S.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.5, 6), pole, x + dx, 1.25, z + dz));
      for (let i = 0; i < 6; i++) { const px = x - 2 + i * 0.8, pz = z + rnd() * 1.4; S.add(mesh(body, shirt[(i + x + 30) % 6 | 0], px, 0.65, pz), mesh(head, skin, px, 1.35, pz)); }
    }
    // clouds
    const puff = canvasTex(256, 128, c => { for (let i = 0; i < 26; i++) { const x = 50 + rnd() * 156, y = 55 + rnd() * 35, r = 18 + rnd() * 30, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 128); } });
    this.clouds = [];
    for (let i = 0; i < 16; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, fog: false, depthWrite: false }));
      s.position.set(-300 + rnd() * 800, 90 + rnd() * 80, -400 + rnd() * 800); s.scale.set(90 + rnd() * 60, 36, 1);
      S.add(s); this.clouds.push(s);
    }
  }

  launcher() {
    const S = this.scene, pvc = std(0xe9eef5, { roughness: 0.35 }), dark = std(0x26303f, { metalness: 0.4 });
    const base = this.base = new THREE.Group(); S.add(base);
    for (const z of [-0.25, 0.25]) base.add(cyl(V3(-0.45, 0.03, z), V3(0.3, 0.03, z), 0.025, pvc));
    for (const x of [-0.45, 0, 0.3]) base.add(cyl(V3(x, 0.03, -0.25), V3(x, 0.03, 0.25), 0.025, pvc));
    for (const z of [-0.2, 0.2]) base.add(cyl(V3(0, 0.03, z), V3(0, 0.66, z * 0.3), 0.022, pvc));
    base.add(mesh(new THREE.BoxGeometry(0.09, 0.07, 0.16), dark, 0, 0.66, 0));
    this.hose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(0, 0.62, 0), V3(-0.25, 0.1, 0.15), V3(-0.8, 0.03, 0.55), V3(-1.25, 0.12, 0.75)]), 40, 0.012, 8), std(0x111111));
    base.add(this.hose);
    base.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.55, 20), std(0x1e5fd1, { metalness: 0.5, roughness: 0.3 }), -1.3, 0.3, 0.77));
    base.add(mesh(new THREE.BoxGeometry(0.3, 0.02, 0.14), dark, -1.3, 0.02, 0.77));
    this.handle = new THREE.Group();
    this.handle.add(cyl(V3(0, -0.2, 0), V3(0, 0.12, 0), 0.012, pvc), cyl(V3(0, 0.12, -0.13), V3(0, 0.12, 0.13), 0.022, dark));
    this.handle.position.set(-1.3, 0.62, 0.77); base.add(this.handle);
    this.turntable = mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.55, 40), std(0x101a44, { metalness: 0.3 }), 0, 0.275, 0);
    this.turntable.add(mesh(new THREE.TorusGeometry(0.16, 0.008, 8, 48).rotateX(Math.PI / 2), std(0x22d3ee, { emissive: 0x0e7490 }), 0, 0.275, 0));
    S.add(this.turntable);
    // wind flag
    this.windGroup = new THREE.Group(); this.windGroup.position.set(1.8, 0, -1.4); S.add(this.windGroup);
    this.windGroup.add(cyl(V3(0, 0, 0), V3(0, 2.2, 0), 0.025, pvc));
    this.flag = mesh(new THREE.PlaneGeometry(0.8, 0.45, 12, 4).translate(0.4, 0, 0), std(0xff3b3b, { side: THREE.DoubleSide }), 0, 1.95, 0);
    this.windGroup.add(this.flag);
  }

  // field markings for the current event
  layout(dist, payload) {
    const M = this.marks; M.clear();
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -2 });
    const line = (ax, az, bx, bz, w = 0.14) => {
      const l = Math.hypot(bx - ax, bz - az), m = new THREE.Mesh(new THREE.PlaneGeometry(l, w), white);
      m.rotation.set(-Math.PI / 2, 0, -Math.atan2(bz - az, bx - ax)); m.position.set((ax + bx) / 2, 0.02, (az + bz) / 2); M.add(m);
    };
    for (let x = 10; x <= 110; x += 10) {
      line(x, -12, x, -10); line(x, 10, x, 12);
      const s = textSprite(x + ' m', 2.6); s.position.set(x, 0.9, 11); M.add(s);
    }
    if (payload) {
      const hx = ZONE.x / 2, hz = ZONE.z / 2;
      for (const [a, b, c, d] of [[-hx, -hz, hx, -hz], [hx, -hz, hx, hz], [hx, hz, -hx, hz], [-hx, hz, -hx, -hz]]) line(a, b, c, d, 0.35);
      for (const x of [-hx, hx]) for (const z of [-hz, hz]) M.add(cyl(V3(x, 0, z), V3(x, 2, z), 0.08, std(0xff7a00)));
      return;
    }
    const ring = (r0, r1, color) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 72), new THREE.MeshBasicMaterial({ color, polygonOffset: true, polygonOffsetFactor: -3 })); m.rotation.x = -Math.PI / 2; m.position.set(dist, 0.03, 0); M.add(m); };
    ring(TARGET_R - 0.25, TARGET_R, 0xffffff); ring(4.6, 4.8, 0xffffff); ring(2.3, 2.5, 0xffd23f); ring(0, 0.6, 0xe5383b);
    const a = Math.asin(TARGET_R / dist), tx = dist - TARGET_R * Math.sin(a), tz = TARGET_R * Math.cos(a);
    line(0, 0, tx, tz); line(0, 0, tx, -tz);
    M.add(cyl(V3(dist, 0, 0), V3(dist, 3.2, 0), 0.05, std(0xffffff)));
    M.add(mesh(new THREE.PlaneGeometry(1.3, 0.8).translate(0.65, 0, 0), std(0xff2d2d, { side: THREE.DoubleSide }), dist, 2.75, 0));
    const s = textSprite(`TARGET ${dist} m`, 5); s.position.set(dist, 4.4, 0); M.add(s);
  }
  pin(x, z, label) { const s = textSprite(label, 2.4, 'rgba(229,56,59,.95)'); s.position.set(x, 1.7, z); this.marks.add(s, cyl(V3(x, 0, z), V3(x, 1.4, z), 0.04, std(0xe5383b))); }

  emit(pos, dir, speed, n, spread = 1.6) {
    const a = this.spray.geometry.attributes.position;
    for (let i = 0; i < n; i++) {
      const k = this.di = (this.di + 1) % this.drops.length, d = this.drops[k];
      d.life = 0.5 + Math.random() * 0.8;
      d.v.copy(dir).multiplyScalar(speed * (0.5 + Math.random() * 0.6)).add(V3((Math.random() - .5) * spread, (Math.random() - .5) * spread, (Math.random() - .5) * spread));
      a.setXYZ(k, pos.x, pos.y, pos.z);
    }
  }

  update(dt, t) {
    const a = this.spray.geometry.attributes.position;
    this.drops.forEach((d, i) => {
      if (d.life <= 0) return;
      d.life -= dt; d.v.y -= 9.8 * dt; d.v.multiplyScalar(1 - dt * 0.8);
      let y = a.getY(i) + d.v.y * dt; if (y < 0.01) { y = 0.01; d.v.set(0, 0, 0); }
      a.setXYZ(i, a.getX(i) + d.v.x * dt, d.life <= 0 ? -50 : y, a.getZ(i) + d.v.z * dt);
    });
    a.needsUpdate = true;
    const w = Math.hypot(this.wind.x, this.wind.z), lift = Math.min(1, w / 3.5);
    this.flag.rotation.y = -Math.atan2(this.wind.z, this.wind.x);
    this.flag.rotation.z = -(1 - lift) * 1.35;
    const p = this.flag.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9 - t * (4 + w * 3)) * 0.07 * p.getX(i));
    p.needsUpdate = true;
    for (const c of this.clouds) { c.position.x += dt * (0.4 + this.wind.x * 0.4); if (c.position.x > 520) c.position.x = -300; }
  }
  follow(v) {
    this.sun.position.set(v.x - 8, v.y + 14, v.z + 10); this.sun.target.position.copy(v);
    this.sky.position.copy(this.camera.position);
  }
}
