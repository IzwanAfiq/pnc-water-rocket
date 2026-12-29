// Water rocket physics and KSTEM 2026 rules. No DOM here, so it can be tested in node.
export const PSI = 6894.76, PATM = 101325, RHO_W = 1000, RHO_A = 1.2, G = 9.81;
export const BOTTLE = { V: 1.5e-3, d: 0.09, L: 0.31, noz: 0.0215 };
export const LIMITS = { span: 20, clearance: 4.5, psiTarget: 60, psiPayload: 70 };
export const DIST = { SR: [60, 70], SM: [70, 80] };
export const ZONE = { x: 100, z: 60 };          // landing zone (paper gives no size: assumed)
export const TARGET_R = 7;
export const RANK_TARGET = [60,56,52,48,44,40,36,32,28,24,20,16,12,8,4,2];
export const RANK_TIME = [25,20,16,13,11,10,9,8,7,6,5,4,3,2,1,1];

export const FIN_MAT = {
  straw: { name: 'Straw / corrugated board', kgm2: 0.55, stiff: 1.0 },
  pvc:   { name: 'PVC sheet', kgm2: 0.42, stiff: 0.95 },
  clear: { name: 'Clear binding cover', kgm2: 0.24, stiff: 0.55 },
};
export const FIN_SHAPE = {
  trapezoid: { name: 'Trapezoid', ct: 0.55, sweep: 0.45, cn: 1.0, cd: 1.0 },
  swept:     { name: 'Swept back', ct: 0.5, sweep: 0.8, cn: 1.08, cd: 1.04 },
  triangle:  { name: 'Triangle', ct: 0.05, sweep: 0.95, cn: 0.86, cd: 0.97 },
  elliptic:  { name: 'Rounded', ct: 0.65, sweep: 0.35, cn: 1.03, cd: 0.96 },
};
export const NOSE = {
  flat:  { name: 'No nose (bare bottle)', cd: 0.34, len: 0.0, mass: 0.000, xcp: 0.5 },
  round: { name: 'Rounded', cd: 0.08, len: 0.06, mass: 0.012, xcp: 0.45 },
  cone:  { name: 'Cone', cd: 0.11, len: 0.11, mass: 0.015, xcp: 0.666 },
  ogive: { name: 'Bullet (ogive)', cd: 0.05, len: 0.10, mass: 0.017, xcp: 0.466 },
};
export const PAD = {
  none:   { name: 'No padding', mass: 0.012, vmax: 2.6 },
  sponge: { name: 'Sponge wrap', mass: 0.025, vmax: 4.6 },
  crash:  { name: 'Sponge + board capsule', mass: 0.055, vmax: 6.8 },
};
export const FOLD = {
  zfold:  { name: 'Neat Z-fold', p: 0.95 },
  roll:   { name: 'Rolled up', p: 0.78 },
  stuff:  { name: 'Just stuffed in', p: 0.45 },
};

export const defaultRocket = () => ({
  nose: 'cone', finShape: 'trapezoid', finMat: 'straw', finCount: 3, span: 18, finH: 9,
  clearance: 5, clay: 40, color: '#ff7a00', stripe: '#ffffff',
  chute: 65, shroud: 60, fold: 'zfold', powder: false, fit: 50, pad: 'sponge',
});

export function inspect(r) {
  const bad = [];
  if (r.span > LIMITS.span) bad.push(`Fin tip to fin tip is ${r.span} cm. The limit is ${LIMITS.span} cm (spec 6.3).`);
  if (r.clearance < LIMITS.clearance) bad.push(`Fins sit ${r.clearance} cm above the nozzle. At least ${LIMITS.clearance} cm is required (spec 6.4).`);
  return bad;
}

// Mass, centre of mass, centre of pressure (Barrowman approximation) and drag.
export function analyse(r, payload = false) {
  const n = NOSE[r.nose], f = FIN_SHAPE[r.finShape], m = FIN_MAT[r.finMat];
  const d = BOTTLE.d, total = BOTTLE.L + n.len;
  const s = Math.max(0.005, (r.span / 100 - d) / 2), cr = r.finH / 100, ct = cr * f.ct;
  const finMass = r.finCount * s * (cr + ct) / 2 * m.kgm2 * 1.6 + r.finCount * 0.002;
  const xFinTip = total - r.clearance / 100 - cr;               // distance of fin root top from nose tip
  const sweep = (cr - ct) * f.sweep;                              // leading-edge sweep distance
  const xFin = xFinTip + cr * 0.55;                               // fin centre of mass
  // Barrowman fin centre of pressure, measured from the nose tip
  const xFinCp = xFinTip + sweep / 3 * (cr + 2 * ct) / (cr + ct) + (cr + ct - cr * ct / (cr + ct)) / 6;
  const parts = [[0.048, n.len + BOTTLE.L * 0.55], [finMass, xFin], [n.mass, n.len * 0.65],
    [r.clay / 1000, Math.max(0.015, n.len * 0.4)], [0.012, n.len + BOTTLE.L * 0.5]];
  if (payload) {
    parts.push([0.06 + PAD[r.pad].mass, n.len * 0.7 + 0.01]);
    parts.push([0.008 + (r.chute / 100) ** 2 * 0.025, n.len * 0.8]);
  }
  const mass = parts.reduce((a, p) => a + p[0], 0);
  const cg = parts.reduce((a, p) => a + p[0] * p[1], 0) / mass;
  const cnN = r.nose === 'flat' ? 1.6 : 2;
  const lm = Math.hypot(s, sweep + (ct - cr) / 2);
  const cnF = (1 + d / 2 / (s + d / 2)) * (4 * r.finCount * (s / d) ** 2) /
    (1 + Math.sqrt(1 + (2 * lm / (cr + ct)) ** 2)) * f.cn * m.stiff;
  const cp = (cnN * n.len * n.xcp + cnF * xFinCp) / (cnN + cnF);
  const margin = (cp - cg) / d;
  let cd = 0.17 + n.cd + 0.022 * r.finCount * f.cd * (s / 0.055) * (cr / 0.09);
  if (m.stiff < 0.7) cd += 0.09;
  // pitch inertia about the centre of mass (point masses plus the bottle as a rod)
  const I = parts.reduce((a, p) => a + p[0] * (p[1] - cg) ** 2, 0) + 0.048 * BOTTLE.L ** 2 / 12;
  return { mass, cg, cp, margin, cd, area: Math.PI * (d / 2) ** 2, total, I, cna: cnN + cnF, finArm: xFin - cg };
}
export const stabilityLabel = k => k < 0 ? ['Unstable: it will tumble', 'bad']
  : k < 0.25 ? ['Wobbly', 'warn'] : k <= 2 ? ['Stable', 'ok'] : ['Very stable, drifts with wind', 'warn'];

export function chuteStats(r) {
  const D = r.chute / 100, mass = 0.06 + PAD[r.pad].mass + 0.008 + D * D * 0.025;
  const shroudOk = r.shroud / r.chute;            // ideal shroud is about the canopy diameter
  const eff = shroudOk < 0.6 ? 0.55 + 0.75 * shroudOk : 1;
  const v = Math.sqrt(2 * mass * G / (RHO_A * 0.75 * Math.PI * D * D / 4 * eff));
  let p = FOLD[r.fold].p + (r.powder ? 0.04 : 0);
  p *= 1 - Math.min(0.75, Math.max(0, r.fit - 55) / 55);      // nose too tight
  if (r.fit < 20) p *= 0.6;                                   // nose falls off on the way up
  if (shroudOk > 1.45) p *= 0.75;                             // lines tangle
  return { v, mass, open: Math.min(0.97, p) };
}

const GAMMA = 1.4, R_AIR = 287, T0 = 303;            // 30 °C field
const CD_NOZ = 0.97, GUIDE = 0.25;                   // nozzle discharge; launcher guide length (m)

// Isentropic flow of the leftover air through the nozzle (choked above a 1.89 pressure ratio)
export function airNozzle(P, T, A) {
  const crit = Math.pow((GAMMA + 1) / 2, GAMMA / (GAMMA - 1));
  const M = P / PATM >= crit ? 1 : Math.sqrt(2 / (GAMMA - 1) * (Math.pow(P / PATM, (GAMMA - 1) / GAMMA) - 1));
  const t = 1 + (GAMMA - 1) / 2 * M * M;
  const pe = P / Math.pow(t, GAMMA / (GAMMA - 1)), Te = T / t, ve = M * Math.sqrt(GAMMA * R_AIR * Te);
  const mdot = CD_NOZ * pe / (R_AIR * Te) * A * ve;
  return { mdot, thrust: mdot * ve + (pe - PATM) * A };
}
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Full flight: 3D point-mass motion plus pitch/yaw rotation about the centre of mass.
// cfg: rocket, water (mL), psi (gauge), angle (deg), azim (deg), wind {x,z} m/s, payload, rnd(), dt
export function fly(cfg) {
  const { rocket: r, payload = false } = cfg, rnd = cfg.rnd || Math.random;
  const a = analyse(r, payload), dt = cfg.dt || 0.0002;
  const el = cfg.angle * Math.PI / 180, az = cfg.azim * Math.PI / 180;
  const dir = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
  const An = Math.PI * (BOTTLE.noz / 2) ** 2;
  let water = Math.min(cfg.water / 1e6, BOTTLE.V * 0.95);
  const air0 = BOTTLE.V - water, P0 = cfg.psi * PSI + PATM;
  let air = air0, P = P0, T = T0, airMass = P0 * air0 / (R_AIR * T0), blowdown = false;
  let pos = [0, 0.7, 0], vel = [0, 0, 0], u = dir.slice(), om = [0, 0, 0];
  const start = pos.slice(), path = [], w = [cfg.wind.x, 0, cfg.wind.z];
  let t = 0, apogee = 0.7, chute = null, opened = false, tryDone = false, vmax = 0, thrustEnd = 0, next = 0;
  let onGuide = true, maxAlpha = 0;
  const cs = payload ? chuteStats(r) : null;
  // small random knock as the nozzle leaves the launcher (rad/s)
  const knock = [(rnd() - 0.5) * 1.6, (rnd() - 0.5) * 1.6, (rnd() - 0.5) * 1.6];
  while (t < 120) {
    let thrust = 0;
    if (water > 0 && P > PATM && !blowdown) {
      P = P0 * Math.pow(air0 / air, GAMMA);                     // adiabatic expansion
      const ve = Math.sqrt(Math.max(0, 2 * (P - PATM) / RHO_W));  // Bernoulli
      const q = Math.min(water, CD_NOZ * An * ve * dt);
      water -= q; air += q; thrust = RHO_W * q / dt * ve;
      T = T0 * Math.pow(P / P0, (GAMMA - 1) / GAMMA);
      thrustEnd = t;
    } else if (P > PATM * 1.01) {
      blowdown = true;
      const f = airNozzle(P, T, An);
      const dm = Math.min(airMass, f.mdot * dt), k = 1 - dm / airMass;
      airMass -= dm; thrust = f.thrust;
      P *= Math.pow(k, GAMMA); T *= Math.pow(k, GAMMA - 1);
      thrustEnd = t;
    }
    // centre of mass, inertia and stability margin, including the water still on board
    const mw = water * RHO_W, dry = a.mass + airMass, m = dry + mw;
    const xw = a.total - Math.min(0.28, water / 6e-3) / 2 - 0.03;       // water sits at the neck end
    const cg = (a.mass * a.cg + mw * xw) / (a.mass + mw);
    const I = a.I + a.mass * (cg - a.cg) ** 2 + mw * (xw - cg) ** 2;
    const rel = add(vel, w, -1), sp = Math.hypot(...rel);
    let force = [0, -m * G, 0];
    if (chute) {
      const k = G / (cs.v * cs.v) * Math.min(1, (t - chute.t) / 0.7);
      for (let i = 0; i < 3; i++) vel[i] += (-k * sp * rel[i] - (i === 1 ? G : 0)) * dt;
    } else {
      const vh = unit(rel), q = 0.5 * RHO_A * sp * sp;
      const cosA = sp > 0.01 ? dot(u, vh) : 1, sin2 = Math.max(0, 1 - cosA * cosA);
      // axial drag, extra cross-flow drag when the body is sideways, and fin/nose normal force
      force = add(force, vh, -q * a.area * (a.cd + 2.5 * sin2));
      if (!onGuide) force = add(force, add(u, vh, -cosA), q * a.area * a.cna * (cosA > 0 ? 1 : 0.3));
      force = add(force, u, thrust);
      let acc = [force[0] / m, force[1] / m, force[2] / m];
      if (onGuide) {
        const along = Math.max(0, dot(acc, dir));
        acc = [dir[0] * along, dir[1] * along, dir[2] * along];
      }
      vel = add(vel, acc, dt);
      if (!onGuide) {
        const arm = (a.cp - cg);                                  // positive: CP behind CG (stable)
        const torque = cross(u, vh);
        const stiff = q * a.area * a.cna * arm / I;
        const damp = 0.5 * RHO_A * sp * a.area * a.cna * (a.finArm ** 2 + 0.004) / I;
        for (let i = 0; i < 3; i++) om[i] = (om[i] + torque[i] * stiff * dt) / (1 + damp * dt);
        u = unit(add(u, cross(om, u), dt));
        if (sp > 8) maxAlpha = Math.max(maxAlpha, Math.acos(Math.max(-1, Math.min(1, dot(u, unit(add(vel, w, -1)))))));
      }
    }
    pos = add(pos, vel, dt);
    if (onGuide && Math.hypot(...add(pos, start, -1)) >= GUIDE) { onGuide = false; om = knock.slice(); }
    vmax = Math.max(vmax, Math.hypot(...vel));
    apogee = Math.max(apogee, pos[1]);
    if (payload && !tryDone && t > 0.3 && vel[1] <= 0) {
      tryDone = true;
      if (rnd() < cs.open) { chute = { t }; opened = true; }
    }
    if (t >= next) {
      path.push({ t, p: pos.slice(), dir: u.slice(), water: water * 1e6, thrust, chute: !!chute });
      next += 0.02;
    }
    t += dt;
    if (pos[1] <= 0 && t > 0.2) { pos[1] = 0; break; }
    if (onGuide && t > 0.5) break;                               // not enough thrust to leave the pad
  }
  path.push({ t, p: pos.slice(), dir: u.slice(), water: 0, thrust: 0, chute: !!chute });
  return {
    path, time: t, apogee, vmax, thrustEnd, x: pos[0], z: pos[2], range: Math.hypot(pos[0], pos[2]),
    landSpeed: Math.hypot(...vel), opened, unstable: a.margin < 0 || maxAlpha > 1.2, maxAlpha, margin: a.margin,
    eggOk: payload ? opened && Math.abs(vel[1]) <= PAD[r.pad].vmax : null,
    inZone: Math.abs(pos[0]) <= ZONE.x / 2 && Math.abs(pos[2]) <= ZONE.z / 2,
  };
}

// One pump stroke adds the same amount of free air (about 0.19 L). The less air space in the
// bottle, the faster the pressure climbs (Boyle's law). The pump loses efficiency at high pressure.
export const pumpStroke = (psi, water) => PATM / PSI * 0.19e-3 / (BOTTLE.V - water / 1e6) * (1 - psi / 200);
