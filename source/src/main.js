import * as THREE from 'three';
import { World, buildRocket, buildChute } from './scene.js';
import * as S from './sim.js';
import * as A from './audio.js';
import { countVisitor } from './visitors.js';

const $ = s => document.querySelector(s);
const ui = $('#ui'), hud = $('#hud');
let world;
try { world = new World($('#c')); } catch (e) {
  document.body.innerHTML = '<p style="margin:0;padding:40vh 24px 0;text-align:center;font:18px/1.5 sans-serif;color:#fff">This game needs 3D graphics (WebGL), which this browser has not turned on.<br>Try Chrome or Safari on a phone or computer.</p>';
  throw e;
}
const logo = new Image(); logo.src = window.PNC_LOGO;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clone = o => JSON.parse(JSON.stringify(o));
const rand = (a, b) => a + Math.random() * (b - a);

const STATES = ['Pahang','Johor','Kedah','Kelantan','Melaka','Negeri Sembilan','Perak','Perlis','Pulau Pinang','Sabah','Sarawak','Selangor','Terengganu','Kuala Lumpur','Labuan','Putrajaya'];
const G = {
  screen: 'gate', level: 'SR', team: 'Pahang', comp: null, ev: null, rocket: S.defaultRocket(),
  water: 0, psi: 0, angle: 45, azim: 0, wind: { x: 0, z: 0 }, timeLeft: 180, pumping: false,
  log: [], flight: null, speed: 1, tab: 'nose', orbit: 0.6, orbitV: 0.25,
};
let model = null, chute = null;

function setRocket() {
  if (model) world.scene.remove(model);
  model = buildRocket(G.rocket, logo, world.env);
  world.scene.add(model);
  place();
}
logo.onload = () => model && setRocket();
function place() {
  const show = G.screen === 'workshop' || ['gate', 'intro', 'menu', 'help', 'final'].includes(G.screen);
  world.turntable.visible = show; world.base.visible = !show; world.windGroup.visible = !show;
  if (!model) return;
  model.userData.nose.visible = true;
  model.quaternion.identity();
  if (show) model.position.set(0, 0.555, 0);
  else {
    const e = G.angle * Math.PI / 180, z = G.azim * Math.PI / 180;
    const d = V3(Math.cos(e) * Math.cos(z), Math.sin(e), Math.cos(e) * Math.sin(z));
    model.quaternion.setFromUnitVectors(V3(0, 1, 0), d);
    model.position.set(0, 0.7, 0);
  }
}
const clearChute = () => { if (chute) world.scene.remove(chute); chute = null; };

/* ---------- screens ---------- */
const btn = (label, act, cls = '') => `<button class="btn ${cls}" data-act="${act}">${label}</button>`;
function show(screen, html, cls = '') {
  G.screen = screen;
  ui.className = 's-' + screen + ' ' + cls; ui.innerHTML = html; hud.innerHTML = '';
  place();
}
const logoImg = c => `<img class="${c}" src="${window.PNC_LOGO}" alt="PNC Robotics">`;

let visitors = null;
const tally = () => `<p class="crew" id="crew-tally" ${visitors === null ? 'hidden' : ''}>👥 Visitors: <b>${visitors ?? ''}</b></p>`;
countVisitor().then(n => {
  visitors = n;
  const el = $('#crew-tally');
  if (el && n !== null) { el.querySelector('b').textContent = n; el.hidden = false; }
});
function gate() {
  show('gate', `<div class="center">${logoImg('biglogo')}<p class="presents">PNC ROBOTICS PRESENTS</p>
  <h1>WATER ROCKET<br><span>CHALLENGE</span></h1>${btn('TAP TO START', 'start', 'go pulse')}<p class="hint">Turn your sound on</p>${tally()}</div>`);
}
function menu() {
  A.music('intro'); clearChute(); G.comp = null; world.wind = { x: 1.4, z: 0.6 };
  world.layout(60, false); setRocket();
  show('menu', `<div class="menu">${logoImg('midlogo')}<h1>WATER ROCKET<br><span>CHALLENGE</span></h1>
  <p class="sub">Based on the Karnival STEM Kebangsaan 2026 rules</p>
  <div class="row seg"><button data-act="level" data-v="SR" class="${G.level === 'SR' ? 'on' : ''}">Primary (SR)<small>60 m · 70 m</small></button>
  <button data-act="level" data-v="SM" class="${G.level === 'SM' ? 'on' : ''}">Secondary (SM)<small>70 m · 80 m</small></button></div>
  <label class="team">Your state team <select id="team">${STATES.map(s => `<option ${s === G.team ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
  ${btn('▶ START HERE<small>Practice with easy steps</small>', 'practice-t', 'go start pulse')}
  ${btn('🏆 COMPETITION', 'comp')}
  <div class="row">${btn('🪂 Practise parachute', 'practice-p')}</div>
  ${btn('How to play', 'help', 'ghost')}</div>`);
  $('#team').onchange = e => G.team = e.target.value;
}
function help() {
  show('help', `<div class="card wide"><h2>How to play</h2>
  <ol><li><b>Build</b> your 1.5 L bottle rocket: nose, fins, nose weight and paint. For the parachute event also pack a parachute and protect the egg.</li>
  <li><b>Pass inspection</b>: fins no wider than 20 cm tip to tip, and at least 4.5 cm above the nozzle.</li>
  <li><b>Fill water</b> with + WATER, then <b>tap or hold PUMP</b>. Limit: <b>60 psi</b> for target, <b>70 psi</b> for parachute. Over the limit voids the launch.</li>
  <li><b>Aim</b>: set the angle and left/right direction. Read the wind flag.</li>
  <li><b>Launch!</b> You have 3 minutes to prepare each launch in a competition.</li></ol>
  <h3>Marks</h3><p><b>Target (60%)</b>: two distances, two launches each. The best launch at each distance is averaged and ranked against 16 teams.<br>
  <b>Parachute with egg (40%)</b>: air time ranking 25 · egg unbroken 8 · lands inside the zone 7. No air time counts if the parachute stays shut.</p>
  <p class="tip">Scientist's tip: change <b>one thing at a time</b> and read your flight log.</p>${btn('Back', 'menu', 'go')}</div>`);
}

/* ---------- competition flow ---------- */
function events() {
  const [a, b] = S.DIST[G.level];
  return [{ payload: false, dist: a, title: `Target ${a} m`, rocket: 'Rocket 1' },
    { payload: false, dist: b, title: `Target ${b} m`, rocket: 'Rocket 2' },
    { payload: true, dist: 0, title: 'Parachute + egg', rocket: 'Payload rocket' }];
}
function startComp() {
  G.comp = { list: events(), i: 0, n: 0, res: [[], [], []] };
  G.ev = G.comp.list[0]; G.log = []; openWorkshop();
}
function startPractice(payload) {
  G.comp = null; G.log = [];
  G.ev = { payload, dist: payload ? 0 : S.DIST[G.level][0], title: payload ? 'Practice: parachute' : 'Practice: target', rocket: 'Practice rocket' };
  openWorkshop();
}

/* ---------- workshop ---------- */
const choice = (key, map) => `<div class="chips">${Object.entries(map).map(([k, v]) => `<button data-act="set" data-k="${key}" data-v="${k}" class="${String(G.rocket[key]) === k ? 'on' : ''}">${v.name || v}</button>`).join('')}</div>`;
const slider = (key, label, min, max, stepv, unit) => `<label class="sl"><span>${label}<b id="v-${key}">${G.rocket[key]} ${unit}</b></span><input type="range" data-k="${key}" data-u="${unit}" min="${min}" max="${max}" step="${stepv}" value="${G.rocket[key]}"></label>`;
const swatch = key => `<div class="sw">${['#ff7a00','#e5383b','#1e5fd1','#22d3ee','#19b394','#8e5cf7','#ffd23f','#111827','#ffffff'].map(c => `<button data-act="set" data-k="${key}" data-v="${c}" style="background:${c}" class="${G.rocket[key] === c ? 'on' : ''}" aria-label="${c}"></button>`).join('')}</div>`;

function openWorkshop() {
  A.music('game'); clearChute(); world.wind = { x: 1, z: 0.4 };
  world.layout(G.ev.dist || 60, G.ev.payload); setRocket(); renderWorkshop();
}
function renderWorkshop() {
  const p = G.ev.payload;
  const tabs = [['nose', 'Nose'], ['fins', 'Fins'], ['paint', 'Paint'], ...(p ? [['chute', 'Parachute']] : [])];
  if (!tabs.some(t => t[0] === G.tab)) G.tab = 'nose';
  const body = {
    nose: () => `<h4>Nose cone</h4>${choice('nose', S.NOSE)}${slider('clay', 'Plasticine in the nose', 0, 120, 5, 'g')}<p class="tip">Weight at the front helps the rocket fly straight, but heavy rockets need more push.</p>`,
    fins: () => `<h4>Shape</h4>${choice('finShape', S.FIN_SHAPE)}<h4>Material</h4>${choice('finMat', S.FIN_MAT)}<h4>Number of fins</h4>${choice('finCount', { 3: '3 fins', 4: '4 fins' })}
      ${slider('span', 'Width, tip to tip', 12, 26, 1, 'cm')}${slider('finH', 'Fin height', 4, 14, 1, 'cm')}${slider('clearance', 'Gap above nozzle', 2, 9, 0.5, 'cm')}`,
    paint: () => `<h4>Body colour</h4>${swatch('color')}<h4>Stripe colour</h4>${swatch('stripe')}`,
    chute: () => `${slider('chute', 'Canopy width (garbage bag)', 30, 110, 5, 'cm')}${slider('shroud', 'String length', 20, 160, 5, 'cm')}
      <h4>Folding</h4>${choice('fold', S.FOLD)}<h4>Talc powder on the canopy</h4>${choice('powder', { false: 'No', true: 'Yes' })}
      ${slider('fit', 'Nose cap tightness', 0, 100, 5, '%')}<h4>Egg protection</h4>${choice('pad', S.PAD)}`,
  };
  const scroll = ui.querySelector('.scroll')?.scrollTop || 0;
  show('workshop', `<div class="panel"><header><small>${G.ev.title} · ${G.ev.rocket}</small><h2>Workshop</h2></header>
  <div class="tabs">${tabs.map(([k, n]) => `<button data-act="tab" data-v="${k}" class="${G.tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>
  <div class="scroll">${body[G.tab]()}</div>
  <div id="stats"></div>
  <div class="row">${btn('‹ Menu', 'menu', 'ghost')}<button class="btn go grow" data-act="gopad" id="gopad">NEXT: LAUNCH PAD ›</button></div></div>
  <button class="mapbtn hidden"></button>`);
  ui.querySelector('.scroll').scrollTop = scroll;
  stats();
}
function stats() {
  const a = S.analyse(G.rocket, G.ev.payload), [lab, cls] = S.stabilityLabel(a.margin), bad = S.inspect(G.rocket);
  let extra = '';
  if (G.ev.payload) { const c = S.chuteStats(G.rocket); extra = `<div><span>Parachute fall speed</span><b>${c.v.toFixed(1)} m/s</b></div>`; }
  $('#stats').innerHTML = `<div><span>Empty mass</span><b>${Math.round(a.mass * 1000)} g</b></div>
  <div><span>Stability</span><b class="${cls}">${lab}</b></div>${extra}
  <div class="meter"><i style="left:${Math.max(0, Math.min(100, (a.margin + 0.6) / 1.8 * 100))}%"></i></div>
  <p class="${bad.length ? 'bad' : 'ok'}">${bad.length ? '✖ ' + bad.join(' ') : '✔ Passes inspection'}</p>`;
  $('#gopad').disabled = !!bad.length;
}

/* ---------- launch pad ---------- */
function newWind() {
  const sp = rand(0.2, G.ev.payload ? 3 : 2.5), a = rand(0, Math.PI * 2);
  G.wind = { x: Math.cos(a) * sp, z: Math.sin(a) * sp }; world.wind = G.wind;
}
function openPad() {
  A.music('game'); clearChute();
  world.layout(G.ev.dist, G.ev.payload);
  if (!G.comp) G.log.filter(l => l.title === G.ev.title).slice(-6).forEach(l => world.pin(l.x, l.z, String(l.no)));
  newWind(); G.step = 1; G.water = 0; G.psi = 0; G.timeLeft = 180; G.pumping = false;
  setRocket(); renderPad();
}
const HELP = {
  1: ['Fill water', 'Press <b>+ WATER</b> until the bottle is about one third full.'],
  2: ['Pump air', '<b>Tap or hold</b> the big PUMP button. Watch the number go up.'],
  3: ['Aim and launch', 'Set the angle and direction, then press <b>LAUNCH</b>.'],
};
const maxWater = 1200;
function renderPad() {
  const lim = G.ev.payload ? S.LIMITS.psiPayload : S.LIMITS.psiTarget;
  const w = Math.hypot(G.wind.x, G.wind.z), arrow = Math.atan2(G.wind.z, G.wind.x) * 180 / Math.PI;
  const practiceDist = !G.comp && !G.ev.payload ? `<div class="chips">Target: ${S.DIST[G.level].map(d => `<button data-act="dist" data-v="${d}" class="${G.ev.dist === d ? 'on' : ''}">${d} m</button>`).join('')}</div>` : '';
  const dots = Object.entries(HELP).map(([n, h]) => `<button data-act="step" data-v="${n}" id="dot${n}"><i>${n}</i>${h[0]}</button>`).join('');
  show('pad', `<div class="top"><div class="pill"><small>${G.comp ? G.ev.rocket + ' · launch ' + (G.comp.n + 1) + ' of 2' : 'Practice'}</small><b>${G.ev.title}</b></div>
    <div class="pill wind"><small>Wind</small><b><i style="transform:rotate(${arrow - 90}deg)">➤</i> ${w.toFixed(1)} m/s</b></div>
    ${G.comp ? '<div class="pill"><small>Time left</small><b id="clock">3:00</b></div>' : ''}</div>
  <div class="console step${G.step}" id="console">
    <nav class="steps">${dots}</nav>
    <p class="do" id="do"></p>
    <section class="s1">
      <svg class="bottle" viewBox="0 0 60 130" aria-hidden="true"><defs><clipPath id="bc"><path d="M14 4h32v10q10 8 10 22v54q0 10-8 16l-10 8v12H22v-12l-10-8q-8-6-8-16V36Q4 22 14 14z"/></clipPath></defs>
        <g clip-path="url(#bc)"><rect width="60" height="130" fill="#10205c"/><rect id="lvl" y="126" width="60" height="130" fill="#1e9bff"/></g>
        <path d="M14 4h32v10q10 8 10 22v54q0 10-8 16l-10 8v12H22v-12l-10-8q-8-6-8-16V36Q4 22 14 14z" fill="none" stroke="#cfe8ff" stroke-width="2.5"/></svg>
      <div class="ctl"><output id="v-water">0 mL</output>
        <div class="row"><button class="btn big" data-act="water" data-v="-50">− LESS</button><button class="btn big blue grow" data-act="water" data-v="100">+ WATER</button></div>
        <input type="range" id="water" min="0" max="${maxWater}" step="25" value="${G.water}" aria-label="Water in millilitres">
        <button class="btn go next" data-act="step" data-v="2" id="next1">NEXT: PUMP AIR ›</button></div>
    </section>
    <section class="s2">
      <svg viewBox="0 0 120 92" class="gauge"><path d="M17 80A50 50 0 1 1 103 80" class="arc"/>
        <path d="M17 80A50 50 0 1 1 103 80" class="red" pathLength="90" stroke-dasharray="0 ${lim} ${90 - lim}"/>
        <line id="needle" x1="60" y1="55" x2="60" y2="14"/><circle cx="60" cy="55" r="5"/>
        <text x="60" y="78" id="psi">0</text><text x="60" y="89" class="u">psi · max ${lim}</text></svg>
      <button class="pump" id="pump"><b>⬆ PUMP</b><small>tap or hold</small></button>
      <div class="ctl"><p id="psimsg" role="status"></p><button class="btn ghost" data-act="vent">Let air out</button>
        <button class="btn go next" data-act="step" data-v="3" id="next2">NEXT: AIM ›</button></div>
    </section>
    <section class="s3">
      <div class="ctl">${practiceDist}
        <label class="sl"><span>📐 Up angle<b id="v-angle">${G.angle}°</b></span><input type="range" id="angle" min="20" max="88" step="1" value="${G.angle}"></label>
        <label class="sl"><span>🧭 Left / right<b id="v-azim"></b></span><input type="range" id="azim" min="-20" max="20" step="0.5" value="${G.azim}"></label></div>
      <div class="ctl"><p id="ready"></p>${btn('🚀 LAUNCH', 'launch', 'fire')}</div>
    </section>
    <div class="row foot">${btn('🔧 Change rocket', 'workshop', 'ghost')}${btn(G.comp ? 'Quit' : 'Menu', 'menu', 'ghost')}${!G.comp && G.log.length ? btn('📋 Flight log', 'log', 'ghost') : ''}</div>
  </div>`);
  const bind = (id, f) => { $('#' + id).oninput = e => { G[id] = +e.target.value; f(); }; };
  const aimText = () => $('#v-azim').textContent = G.azim === 0 ? 'Straight' : `${Math.abs(G.azim)}° ${G.azim < 0 ? 'left' : 'right'}`;
  bind('water', () => setWater(G.water));
  bind('angle', () => { $('#v-angle').textContent = G.angle + '°'; place(); });
  bind('azim', () => { aimText(); place(); });
  aimText(); setWater(G.water); setStep(G.step);
  const pb = $('#pump');
  const down = () => { A.unlock(); G.pumping = true; G.stroke = 0; pumpOnce(); };   // one tap = one stroke
  pb.onpointerdown = e => { e.preventDefault(); pb.setPointerCapture?.(e.pointerId); down(); };
  pb.onpointerup = pb.onpointercancel = pb.onlostpointercapture = () => G.pumping = false;
  pb.onkeydown = e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); down(); } };
  pb.onkeyup = () => G.pumping = false;
  pb.oncontextmenu = e => e.preventDefault();
}
function setWater(ml) {
  ml = Math.max(0, Math.min(maxWater, ml));
  if (ml !== G.water && G.psi > 0) { G.psi = 0; A.sfx('vent'); toast('Air let out. Pump again after filling.'); }
  G.water = ml; model.userData.setWater(ml);
  $('#water').value = ml; $('#v-water').textContent = ml + ' mL';
  $('#lvl').setAttribute('y', 126 - ml / 1500 * 122);
  $('#next1').disabled = !ml;
}
function setStep(n) {
  G.step = n; G.pumping = false;
  $('#console').className = 'console step' + n;
  $('#do').innerHTML = HELP[n][1];
  for (const k of [1, 2, 3]) $('#dot' + k).classList.toggle('on', k === n);
}
function pumpOnce() {
  G.stroke = 0.34;
  G.psi = Math.min(90, G.psi + S.pumpStroke(G.psi, G.water) * (0.9 + Math.random() * 0.2));
  A.sfx('pump');
}
function logView() {
  const rows = G.log.slice(-10).reverse().map(l => `<tr><td>${l.no}</td><td>${l.water}</td><td>${l.psi}</td><td>${l.angle}°</td><td>${l.result}</td></tr>`).join('');
  const d = document.createElement('div'); d.className = 'modal';
  d.innerHTML = `<div class="card wide"><h2>Flight log</h2><table><tr><th>#</th><th>Water mL</th><th>psi</th><th>Angle</th><th>Result</th></tr>${rows}</table><button class="btn go" data-act="close">Close</button></div>`;
  ui.appendChild(d);
}

/* ---------- flight ---------- */
function launch(forfeit) {
  const lim = G.ev.payload ? S.LIMITS.psiPayload : S.LIMITS.psiTarget;
  if (forfeit) return finish({ void: 'Time is up. The 3 minute preparation limit passed (rule 3.5).' });
  if (G.psi < 8) { A.sfx('bad'); return toast('Pump some air in first!'); }
  if (G.psi > lim + 0.49) return finish({ void: `Pressure was ${Math.round(G.psi)} psi. The limit is ${lim} psi, so the judge voids this launch.` });
  const o = S.fly({ rocket: G.rocket, water: G.water, psi: G.psi, angle: G.angle, azim: G.azim, wind: G.wind, payload: G.ev.payload });
  G.used = { water: G.water, psi: Math.round(G.psi), angle: G.angle };
  G.screen = 'count'; ui.className = 's-count'; ui.innerHTML = '<div class="count" id="count">3</div>';
  G.pumping = false; G.count = 3; G.countT = 0; G.pending = o; A.sfx('beep');
}
function liftoff() {
  const o = G.pending; A.sfx(G.water > 0 ? 'launch' : 'vent');
  G.flight = { o, t: 0, i: 0, chuteOn: false, done: false }; G.speed = 1;
  show('flight', `<div class="top"><div class="pill"><small>Altitude</small><b id="f-alt">0 m</b></div><div class="pill"><small>Distance</small><b id="f-dist">0 m</b></div><div class="pill"><small>Air time</small><b id="f-time">0.0 s</b></div></div>
  <div class="bottom">${btn('Speed ×1', 'speed', 'ghost')}${btn('Skip ⏭', 'skip', 'ghost')}</div>`);
  model.userData.nose.visible = true;
}
function animateFlight(dt) {
  const F = G.flight, o = F.o, path = o.path;
  F.t += dt * G.speed;
  while (F.i < path.length - 2 && path[F.i + 1].t <= F.t) F.i++;
  const a = path[F.i], b = path[F.i + 1], k = Math.min(1, Math.max(0, (F.t - a.t) / (b.t - a.t || 1)));
  const p = V3(...a.p).lerp(V3(...b.p), k), dir = V3(...a.dir).normalize();
  if (!F.done) {
    model.userData.setWater(a.water);
    if (a.chute && !F.chuteOn) {
      F.chuteOn = true; A.sfx('chute'); chute = buildChute(G.rocket); world.scene.add(chute);
      // the rocket body separates and drops while the canopy carries the capsule
      F.body = { p: p.clone(), v: V3(0.5, -0.5, 0.3) }; model.userData.nose.visible = false;
    }
    if (F.chuteOn) {
      chute.position.copy(p); chute.rotation.z = Math.sin(F.t * 2.1) * 0.12; chute.rotation.x = Math.cos(F.t * 1.7) * 0.09;
      chute.scale.setScalar(Math.min(1, 0.2 + (F.t - F.openT || 0) * 1.6));
      F.openT ??= F.t;
      const B = F.body;
      if (B.p.y > 0.05) { B.v.y -= 9.8 * dt * G.speed; B.v.y = Math.max(B.v.y, -18); B.p.addScaledVector(B.v, dt * G.speed); model.position.copy(B.p); model.rotateZ(dt * 5 * G.speed); }
    } else {
      model.position.copy(p);
      model.quaternion.setFromUnitVectors(V3(0, 1, 0), dir);
      if (o.unstable && F.t > 0.15) model.rotateZ(F.t * 11); else model.rotateY(F.t * 3);
      if (a.thrust > 1) world.emit(p, dir.clone().negate(), a.water > 0 ? 9 : 4, a.water > 0 ? 26 : 8, a.water > 0 ? 1.4 : 4);
    }
    const focus = F.chuteOn ? p.clone().add(V3(0, G.rocket.shroud / 200, 0)) : p;
    const near = F.chuteOn ? 1.6 + G.rocket.chute / 40 : 1.9;
    const back = dir.clone().setY(0).normalize();
    const want = F.chuteOn ? focus.clone().add(V3(-near * 0.8, near * 0.35, near))
      : focus.clone().addScaledVector(back, -near * 0.7).add(V3(0, 0.45, near * 0.85));
    want.y = Math.max(0.35, want.y);
    // the first moment is watched from the pad, then the camera chases
    if (F.t < 0.3) world.camera.position.set(-1.9, 1.2, 2.4);
    else world.camera.position.lerp(want, 1 - Math.exp(-dt * G.speed * (F.chuteOn ? 3 : 9)));
    world.camera.lookAt(focus); world.follow(focus);
    $('#f-alt').textContent = p.y.toFixed(1) + ' m';
    $('#f-dist').textContent = Math.hypot(p.x, p.z).toFixed(1) + ' m';
    $('#f-time').textContent = Math.min(F.t, o.time).toFixed(1) + ' s';
    if (F.t >= o.time) land(p);
  }
}
function land(p) {
  const F = G.flight, o = F.o; F.done = true;
  if (G.ev.payload) {
    A.sfx(o.eggOk ? 'chute' : 'crack');
    if (!F.chuteOn) { model.position.copy(p); model.position.y = 0.05; }
    else { model.position.copy(F.body.p); model.position.y = 0.05; chute.rotation.set(0, 0, 0); if (!o.eggOk) chute.userData.egg.scale.set(1.8, 0.2, 1.8); }
  } else {
    A.sfx('splash'); world.emit(p.clone().setY(0.1), V3(0, 1, 0), 3, 60, 4);
    model.position.copy(p).setY(0.05); model.rotation.set(0, 0, Math.PI / 2 - 0.15);
  }
  setTimeout(() => G.flight === F && finish(o), 1300);
}

/* ---------- results ---------- */
function miniMap(o) {
  const p = G.ev.payload, W = 300, H = 150;
  const x0 = p ? -60 : -5, x1 = p ? 60 : Math.max(G.ev.dist + 20, o.x + 5);
  const sc = Math.min(W / (x1 - x0), H / (p ? 76 : 44));
  const X = x => (x - x0) * sc, Z = z => H / 2 + z * sc;
  const clampX = Math.min(W - 6, Math.max(6, X(o.x))), clampZ = Math.min(H - 6, Math.max(6, Z(o.z)));
  return `<svg class="map" viewBox="0 0 ${W} ${H}">${p ? `<rect x="${X(-S.ZONE.x / 2)}" y="${Z(-S.ZONE.z / 2)}" width="${S.ZONE.x * sc}" height="${S.ZONE.z * sc}" class="ln"/>`
    : `<circle cx="${X(G.ev.dist)}" cy="${Z(0)}" r="${S.TARGET_R * sc}" class="ln"/><circle cx="${X(G.ev.dist)}" cy="${Z(0)}" r="3" fill="#ff4d4d"/>`}
  <path d="M${X(0)} ${Z(0)}L${clampX} ${clampZ}" class="trk"/><circle cx="${X(0)}" cy="${Z(0)}" r="4" fill="#fff"/><circle cx="${clampX}" cy="${clampZ}" r="5" fill="#22d3ee"/></svg>`;
}
function finish(o) {
  let head, rows = [], hint = '', rec, good = false;
  if (o.void) { head = 'Launch void'; hint = o.void; rec = { void: true }; A.sfx('bad'); }
  else if (!G.ev.payload) {
    const miss = Math.hypot(o.x - G.ev.dist, o.z), inz = miss <= S.TARGET_R; good = inz;
    head = inz ? (miss < 1 ? '🎯 BULLSEYE!' : miss < 3 ? 'Excellent!' : 'In the target zone') : 'Outside the zone';
    rows = [['From bull\'s-eye', miss.toFixed(2) + ' m'], ['Range', o.range.toFixed(1) + ' m'], ['Highest point', o.apogee.toFixed(1) + ' m'], ['Top speed', (o.vmax * 3.6).toFixed(0) + ' km/h']];
    const dx = o.x - G.ev.dist;
    hint = o.unstable ? 'Your rocket tumbled. Add nose weight or bigger fins.' : inz ? 'Note these settings in your log.' :
      (Math.abs(dx) > 3 ? (dx < 0 ? 'Short: try more pressure, or an angle near 45°.' : 'Too far: ease the pressure down.') + ' ' : '') + (Math.abs(o.z) > 3 ? `Drifted ${o.z < 0 ? 'left' : 'right'}: aim the other way.` : '');
    rec = { miss, inz };
  } else {
    good = o.opened && o.eggOk && o.inZone;
    head = !o.opened ? 'Parachute did not open' : !o.eggOk ? 'Egg broke! 🍳' : !o.inZone ? 'Drifted out of the zone' : 'Safe landing! 🪂';
    rows = [['Counted air time', o.opened ? o.time.toFixed(2) + ' s' : 'none (rule 3.24)'], ['Highest point', o.apogee.toFixed(1) + ' m'], ['Egg', o.eggOk ? 'Good ✔' : 'Broken ✖'], ['Landing', o.inZone ? 'Inside zone ✔' : 'Outside zone ✖']];
    hint = !o.opened ? 'Try a looser nose cap, a neat Z-fold and a little talc powder.' : !o.eggOk ? 'Use more egg padding or a wider canopy.' : !o.inZone ? 'A smaller canopy drifts less. Aim into the wind.' : 'A wider canopy gives more air time, but drifts further.';
    rec = { time: o.opened ? o.time : 0, egg: !!o.eggOk, zone: o.inZone, opened: o.opened };
  }
  if (good) A.sfx('win');
  if (!o.void) world.pin(o.x, o.z, G.ev.payload ? 'Landed' : rec.miss.toFixed(1) + ' m');
  let next;
  if (G.comp) { G.comp.res[G.comp.i].push(rec); G.comp.n++; next = btn('Continue ›', 'next', 'go'); }
  else {
    next = `<div class="row">${btn('🔧 Change rocket', 'workshop', 'ghost')}${btn('Launch again ›', 'gopad', 'go grow')}</div>`;
    const u = o.void ? { water: G.water, psi: Math.round(G.psi), angle: G.angle } : G.used;
    G.log.push({ no: G.log.length + 1, title: G.ev.title, x: o.x ?? 0, z: o.z ?? 0, ...u,
      result: o.void ? 'void' : G.ev.payload ? `${rec.time.toFixed(1)} s ${rec.egg ? '🥚' : '🍳'}` : `${o.range.toFixed(1)} m (${rec.miss.toFixed(1)} off)` });
  }
  // keep the 3D view behind the card where the rocket landed
  G.screen = 'result'; ui.className = 's-result'; hud.innerHTML = '';
  ui.innerHTML = `<div class="card result"><h2 class="${good ? 'ok' : 'bad'}">${head}</h2>${o.void ? '' : miniMap(o)}
  <table>${rows.map(r => `<tr><td>${r[0]}</td><th>${r[1]}</th></tr>`).join('')}</table><p class="tip">${hint}</p>${next}</div>`;
}
function nextStep() {
  const C = G.comp;
  if (C.n < 2) return openPad();
  C.n = 0; C.i++;
  if (C.i >= C.list.length) return final();
  G.ev = C.list[C.i]; G.tab = G.ev.payload ? 'chute' : 'nose'; openWorkshop();
}

// Computer teams and the marking tables from the paper
function standings() {
  const C = G.comp, others = STATES.filter(s => s !== G.team);
  const rankPts = (list, better, table) => [...list].sort(better).forEach((t, i) => t.pts = table[i]);
  const best = i => { const h = C.res[i].filter(r => r.inz).map(r => r.miss); return h.length ? Math.min(...h) : null; };
  const mine = [best(0), best(1)].filter(v => v !== null);
  const tgt = [{ me: true, n: mine.length, avg: mine.length ? mine.reduce((a, b) => a + b) / mine.length : 99 },
    ...others.map(name => { const n = Math.random() < 0.08 ? 1 : 2; return { name, n, avg: rand(0.5, 3) + Math.random() ** 2 * 3.5 }; })];
  rankPts(tgt, (a, b) => b.n - a.n || a.avg - b.avg, S.RANK_TARGET);
  const me = C.res[2].filter(r => !r.void).sort((a, b) => b.time - a.time || (b.egg + b.zone) - (a.egg + a.zone))[0];
  const par = [{ me: true, time: me?.time || 0 }, ...others.map(name => ({ name, time: Math.random() < 0.08 ? 0 : rand(8, 24), egg: Math.random() < 0.75, zone: Math.random() < 0.75 }))];
  rankPts(par, (a, b) => b.time - a.time, S.RANK_TIME);
  const all = [{ me: true, name: G.team, egg: me?.egg, zone: me?.zone, t: tgt.find(t => t.me), p: par.find(t => t.me) }]
    .concat(others.map(name => ({ name, t: tgt.find(t => t.name === name), p: par.find(t => t.name === name) })));
  all.forEach(x => {
    x.sas = x.t.n ? x.t.pts : 0;
    x.time = x.p.time > 0 ? x.p.pts : 0;
    x.load = (x.me ? x.egg : x.p.egg) ? 8 : 0; x.zn = (x.me ? x.zone : x.p.zone) ? 7 : 0;
    x.total = x.sas + x.time + x.load + x.zn;
  });
  all.sort((a, b) => b.total - a.total || a.t.avg - b.t.avg);   // tie: best target distance (rule 4.3)
  return { all, mine: all.find(x => x.me), avg: tgt.find(t => t.me) };
}
function final() {
  const { all, mine, avg } = standings(), rank = all.indexOf(mine) + 1;
  A.music('intro'); clearChute(); world.layout(60, false); setRocket(); if (rank <= 5) A.sfx('win');
  const title = ['🥇 JOHAN', '🥈 NAIB JOHAN', '🥉 TEMPAT KE-3', '🏅 TEMPAT KE-4', '🏅 TEMPAT KE-5'][rank - 1] || `Place ${rank} of 16`;
  show('final', `<div class="card wide result">${logoImg('tiny')}<h2 class="ok">${title}</h2>
  <p>${G.team} · ${G.level === 'SR' ? 'Primary' : 'Secondary'} · ${avg.n ? 'average miss ' + avg.avg.toFixed(2) + ' m' : 'no launch landed in the target zone'}</p>
  <div class="scores"><div><b>${mine.sas}</b><small>Target /60</small></div><div><b>${mine.time}</b><small>Air time /25</small></div><div><b>${mine.load}</b><small>Egg /8</small></div><div><b>${mine.zn}</b><small>Zone /7</small></div><div class="tot"><b>${mine.total}</b><small>Total /100</small></div></div>
  <div class="scroll"><table><tr><th>#</th><th>Team</th><th>Target</th><th>Parachute</th><th>Total</th></tr>${all.map((x, i) => `<tr class="${x.me ? 'me' : ''}"><td>${i + 1}</td><td>${x.name}</td><td>${x.sas}</td><td>${x.time + x.load + x.zn}</td><td>${x.total}</td></tr>`).join('')}</table></div>
  <p class="hint">Other teams are computer-generated.</p><div class="row">${btn('Menu', 'menu', 'ghost')}${btn('Play again', 'comp', 'go grow')}</div></div>`);
}

let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }

/* ---------- input ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const act = b.dataset.act, v = b.dataset.v;
  A.unlock(); if (act !== 'launch') A.sfx('click');
  if (act === 'start') { A.music('intro'); intro(); }
  else if (act === 'skipintro' || act === 'menu') { G.flight = null; menu(); }
  else if (act === 'help') help();
  else if (act === 'level') { G.level = v; menu(); }
  else if (act === 'comp') startComp();
  else if (act === 'practice-t') startPractice(false);
  else if (act === 'practice-p') { G.tab = 'chute'; startPractice(true); }
  else if (act === 'tab') { G.tab = v; renderWorkshop(); }
  else if (act === 'set') { const k = b.dataset.k; G.rocket[k] = k === 'finCount' ? +v : k === 'powder' ? v === 'true' : v; setRocket(); renderWorkshop(); }
  else if (act === 'workshop') { G.flight = null; openWorkshop(); }
  else if (act === 'gopad') openPad();
  else if (act === 'dist') { G.ev.dist = +v; openPad(); }
  else if (act === 'step') setStep(+v);
  else if (act === 'water') setWater(G.water + +v);
  else if (act === 'vent') { G.psi = Math.max(0, G.psi - 2); A.sfx('vent'); }
  else if (act === 'launch') launch();
  else if (act === 'speed') { G.speed = G.speed >= 4 ? 1 : G.speed * 2; b.textContent = 'Speed ×' + G.speed; }
  else if (act === 'skip') { const F = G.flight; if (F && !F.done) { F.t = F.o.time - 0.05; } }
  else if (act === 'next') { G.flight = null; nextStep(); }
  else if (act === 'log') logView();
  else if (act === 'close') b.closest('.modal').remove();
  else if (act === 'music' || act === 'sound') { const on = A.toggle(act === 'music' ? 'music' : 'sfx'); b.classList.toggle('off', !on); }
});
ui.addEventListener('input', e => {
  const k = e.target.dataset.k; if (!k) return;
  G.rocket[k] = +e.target.value;
  $('#v-' + k).textContent = e.target.value + ' ' + e.target.dataset.u;
  setRocket(); stats();
});
let drag = null;
$('#c').addEventListener('pointerdown', e => drag = e.clientX);
addEventListener('pointerup', () => { drag = null; G.pumping = false; });
addEventListener('pointermove', e => { if (drag !== null && G.screen === 'workshop') { G.orbit -= (e.clientX - drag) * 0.01; drag = e.clientX; G.orbitV = 0; } });
for (const k of ['music', 'sfx']) if (!A.prefs[k]) $(`#t-${k}`).classList.add('off');

/* ---------- intro ---------- */
function intro() {
  setRocket(); G.introT = 0;
  show('intro', `<div class="intro">${logoImg('fly')}<h1 class="l1">WATER ROCKET</h1><h1 class="l2"><span>CHALLENGE</span></h1>
  <p class="l3">Build it · Pump it · Land it</p>${tally()}</div>${btn('Skip ›', 'skipintro', 'ghost skip')}`);
}

/* ---------- main loop ---------- */
function resize() {
  const w = innerWidth, h = innerHeight;
  world.renderer.setSize(w, h, false);
  world.camera.aspect = w / h; world.camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
let last = performance.now(), total = 0;
function frame(now) {
  const rdt = Math.min(0.4, (now - last) / 1000), dt = Math.min(0.05, rdt); last = now; total += dt;
  const cam = world.camera, w = innerWidth, h = innerHeight, portrait = w < h;
  let shiftX = 0, shiftY = 0;
  if (['gate', 'intro', 'menu', 'help', 'final', 'workshop'].includes(G.screen)) {
    const ws = G.screen === 'workshop';
    if (!drag) G.orbit += dt * (ws ? G.orbitV : 0.2);
    const r = ws ? (portrait ? 1.75 : 1.25) : portrait ? 2.6 : 2.0;
    const t = V3(0, 0.76, 0);
    cam.position.set(Math.sin(G.orbit) * r, 1.0, Math.cos(G.orbit) * r);
    if (G.screen === 'intro') {
      G.introT += dt;
      const k = Math.min(1, G.introT / 6), e = 1 - (1 - k) ** 3;
      cam.position.set(Math.sin(G.orbit + (1 - e) * 2.5) * (r + (1 - e) * 7), 1 + (1 - e) * 3, Math.cos(G.orbit + (1 - e) * 2.5) * (r + (1 - e) * 7));
      if (G.introT > 9) menu();
    }
    cam.lookAt(t); world.follow(t);
    if (ws) { if (portrait) shiftY = h * 0.25; else shiftX = Math.min(200, w * 0.22); }
    else if (G.screen === 'menu' && !portrait) shiftX = w * 0.19;
  } else if (G.screen === 'pad' || G.screen === 'count') {
    const k = portrait ? 1.15 : 0.76;
    cam.position.set(0.25 - 2.35 * k, 0.68 + 0.67 * k, 1.75 * k);
    const t = V3(0.25, 0.68, 0); cam.lookAt(t); world.follow(t);
    shiftY = h * (portrait ? 0.2 : h < 500 ? 0.3 : 0.13);
  } else if (G.flight) animateFlight(dt);
  if (shiftX || shiftY) cam.setViewOffset(w, h, shiftX, shiftY, w, h); else cam.clearViewOffset();

  if (G.screen === 'pad') {
    if (G.pumping) {
      G.stroke = (G.stroke || 0) - rdt;
      if (G.stroke <= 0) pumpOnce();
      world.handle.position.y = 0.55 + 0.11 * Math.abs(Math.sin(G.stroke / 0.34 * Math.PI));
      if (G.water > 0 && Math.random() < 0.5) world.emit(V3(0, 0.74, 0), V3(0, -1, 0), 0.3, 1, 0.3);
    } else G.psi = Math.max(0, G.psi - dt * 0.12);      // small leak at the seal
    const n = $('#needle'), lim = G.ev.payload ? 70 : 60;
    n.setAttribute('transform', `rotate(${-120 + G.psi / 90 * 240} 60 55)`);
    $('#psi').textContent = Math.round(G.psi);
    $('#psi').classList.toggle('over', G.psi > lim + 0.49);
    const over = G.psi > lim + 0.49, msg = $('#psimsg');
    msg.textContent = over ? 'TOO MUCH! Let some air out.' : G.psi < 8 ? 'Keep pumping…' : G.psi < 30 ? 'Low: it will fly a short way.' : G.psi > lim - 5 ? 'Near the limit. Stop now!' : 'Good pressure.';
    msg.className = over ? 'bad' : G.psi < 30 ? 'warn' : 'ok';
    $('#next2').disabled = G.psi < 8 || over;
    $('#ready').textContent = `Loaded: ${G.water} mL water · ${Math.round(G.psi)} psi`;
    if (G.comp) {
      const before = Math.ceil(G.timeLeft); G.timeLeft -= rdt;
      const s = Math.max(0, Math.ceil(G.timeLeft));
      $('#clock').textContent = `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`;
      if (s <= 10 && s !== before) A.sfx('beep');
      if (G.timeLeft <= 0) launch(true);
    }
  }
  if (G.screen === 'count') {
    G.countT += dt;
    if (G.countT > 0.8) { G.countT = 0; G.count--; if (G.count > 0) { $('#count').textContent = G.count; A.sfx('beep'); } else liftoff(); }
  }
  world.update(dt, total);
  world.renderer.render(world.scene, cam);
  requestAnimationFrame(frame);
}
gate(); setRocket(); world.layout(60, false); requestAnimationFrame(frame);
window.__game = G;
