// Run from the browser console on the game page:  (await import('./tests.js')).run()
import * as THREE from 'three';
import { MarbleBody, RADIUS } from './js/physics.js';
import { FlickDetector, toScreen, tiltAngles } from './js/input.js';
import { buildWorld, EXPANSIONS, THEMES } from './js/worlds.js';
import * as eco from './js/economy.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const DT = 1 / 120;
let results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });

function fullSave() {
  const s = eco.freshSave();
  for (const list of Object.values(EXPANSIONS)) for (const x of list) s.owned[x.id] = true;
  s.owned.sc_sky = true;
  return s;
}

/** Feed a synthetic vertical-acceleration trace to the detector at 60 Hz. */
function flicks(trace, sens = 1) {
  const f = new FlickDetector(); f.sensitivity = sens;
  const out = [];
  trace.forEach((a, i) => { const s = f.sample(a, 0, 1000 + i * 16.7); if (s !== null) out.push(s); });
  return out;
}
const pulse = (peak, n) => Array.from({ length: n }, (_, i) => peak * Math.sin(Math.PI * (i + 0.5) / n));
const quiet = n => Array(n).fill(0);

function gestureTests() {
  const gentle = flicks([...quiet(10), ...pulse(8, 9), ...pulse(-7, 9), ...quiet(20)]);
  const strong = flicks([...quiet(10), ...pulse(16, 9), ...pulse(-12, 9), ...quiet(20)]);
  check('gentle flick jumps once', gentle.length === 1, gentle);
  check('stronger flick jumps higher', strong.length === 1 && strong[0] > gentle[0] + 0.2, [gentle[0], strong[0]]);
  check('walking jitter ignored', flicks(Array.from({ length: 200 }, (_, i) => Math.sin(i / 3) * 3)).length === 0);
  check('lowering the phone ignored', flicks([...quiet(10), ...pulse(-9, 10), ...pulse(9, 10), ...quiet(20)]).length === 0);
  const shake = flicks(Array.from({ length: 120 }, (_, i) => Math.sin(i / 2.4) * 14));
  check('shaking does not machine-gun', shake.length <= 1, shake.length);
  check('low sensitivity needs more force', flicks([...quiet(5), ...pulse(8, 9), ...quiet(20)], 0.6).length === 0);
  const flat = tiltAngles({ x: 0, y: 0, z: 9.8 }), held = tiltAngles({ x: 0, y: 6.9, z: 6.9 }), right = tiltAngles({ x: -3, y: 6, z: 7 });
  check('tilt angles', Math.abs(flat.pitch) < 0.1 && Math.abs(held.pitch - 45) < 0.1 && right.roll > 10, [flat, held, right]);
  const l = toScreen({ x: 1, y: 0, z: 0 }, 90);
  check('landscape axis mapping', l.x === -0 && l.y === 1, l);
}

function sim(world, body, seconds, control, stats = eco.stats(eco.freshSave())) {
  const theme = THEMES[world.id];
  for (let i = 0; i < seconds / DT; i++) {
    const move = control?.(body, i * DT) || { x: 0, z: 0 };
    const env = { gravityScale: theme.gravity, zoneForce: V(0, 0, 0), inZone: false };
    for (const z of world.zones) if (body.pos.y > z.y - .5 && body.pos.y < z.y + z.height && Math.hypot(body.pos.x - z.x, body.pos.z - z.z) < z.radius) { env.gravityScale *= z.scale; env.zoneForce.y += z.lift; env.inZone = true; }
    world.col.update(DT);
    body.step(DT, world.col, move, stats, env);
    if (env.inZone && body.vel.y > 9) body.vel.y = 9;
    for (const z of world.boosts) { if ((z.until || 0) <= i && body.pos.distanceTo(z.pos) < z.radius) { z.until = i + 72; body.vel.addScaledVector(z.dir, Math.max(0, z.power - body.vel.dot(z.dir))); } }
    body.events.length = 0;
    if (body.pos.y < world.killY) return false;
    if (control?.done) return true;
  }
  return true;
}

/** Drive through waypoints, braking into each one and jumping at edges and ledges. */
export function drive(world, waypoints, { jumps = true, limit = 14 } = {}) {
  const body = new MarbleBody();
  body.reset(V(waypoints[0][0], waypoints[0][1] + RADIUS + 0.2, waypoints[0][2]));
  const theme = THEMES[world.id];
  sim(world, body, 0.6);
  for (let w = 1; w < waypoints.length; w++) {
    const [x, y, z, opt = {}] = waypoints[w];
    let reached = false;
    const control = b => {
      if (waypoints.trace && b.pos.z < -10 && waypoints.trace.length < 400) waypoints.trace.push([+b.pos.z.toFixed(1), +b.pos.y.toFixed(1), +b.vel.z.toFixed(1), +b.vel.y.toFixed(1), b.grounded ? 1 : 0]);
      const dx = x - b.pos.x, dz = z - b.pos.z, d = Math.hypot(dx, dz);
      if (d < (opt.r || 1.4) && Math.abs(b.pos.y - y - RADIUS) < 1.6 && (b.grounded || opt.air)) { reached = true; control.done = true; return { x: 0, z: 0 }; }
      let speed = opt.speed || Math.min(7, 2.5 + d * 0.9);
      if (!b.grounded && !opt.speed) {          // aim the landing
        const g = 22 * theme.gravity, dy = b.pos.y - RADIUS - y;
        const t = (b.vel.y + Math.sqrt(Math.max(0, b.vel.y * b.vel.y + 2 * g * dy))) / g;
        speed = Math.min(9, d / Math.max(0.15, t));
      }
      let mx = dx / d * speed - b.vel.x, mz = dz / d * speed - b.vel.z;
      const m = Math.hypot(mx, mz) / 2.5; if (m > 1) { mx /= m; mz /= m; }
      mx /= 2.5; mz /= 2.5;
      if (jumps && b.grounded && d > 1.5) {
        const v = Math.hypot(b.vel.x, b.vel.z);
        const ahead = world.col.groundHeight(b.pos.x + dx / d * (0.45 + v * 0.03), b.pos.z + dz / d * (0.45 + v * 0.03), b.pos.y + 0.3);
        if ((ahead === null || ahead < b.pos.y - RADIUS - 1.2) && v > 3) b.requestJump(Math.max(1.7, y - b.pos.y + RADIUS + 1.4) / Math.sqrt(theme.gravity));
      }
      return { x: mx, z: mz };
    };
    const alive = sim(world, body, opt.time || limit, control);
    if (!alive || !reached) return { ok: false, at: w, pos: body.pos.toArray().map(n => +n.toFixed(1)), target: [x, y, z], fell: !alive };
  }
  return { ok: true };
}

export function run() {
  results = [];
  gestureTests();

  const worlds = Object.fromEntries(Object.keys(THEMES).map(id => { const w = buildWorld(id, fullSave(), THREE); w.finish(); return [id, w]; }));
  const sky = worlds.sky;

  const b = new MarbleBody(); b.reset(V(3, 2, 3));
  sim(sky, b, 2);
  check('marble comes to rest on the ground', b.grounded && Math.abs(b.pos.y - RADIUS) < 0.05 && b.vel.length() < 0.2, b.pos.y);
  let peak = 0; b.requestJump(2);
  sim(sky, b, 1.2, m => { peak = Math.max(peak, m.pos.y - RADIUS); });
  check('jump reaches requested height', Math.abs(peak - 2) < 0.25, peak);
  let air = 0; b.reset(V(3, 8, 3)); b.requestJump(2);
  sim(sky, b, 0.1, m => { air = Math.max(air, m.vel.y); });
  check('no jump in mid-air', air <= 0, air);

  for (const [id, w] of Object.entries(worlds)) {
    for (const cp of w.checkpoints) {
      const m = new MarbleBody(); m.reset(cp.pos.clone()); sim(w, m, 1.5);
      check(`${id} checkpoint ${cp.id} is safe`, m.grounded && m.pos.distanceTo(cp.pos) < 1, m.pos.toArray().map(n => +n.toFixed(1)));
    }
    for (const [i, pad] of w.pads.entries()) {
      const m = new MarbleBody(); m.reset(pad.pos.clone()); m.launch(pad.velocity);
      let landed = null;
      sim(w, m, 7, x => { if (!landed && x.grounded) landed = x.pos.clone(); });
      check(`${id} launch pad ${i} lands on target`, landed && landed.distanceTo(pad.target) < 2.5, landed ? landed.toArray().map(n => +n.toFixed(1)) : 'fell');
    }
    const unsupported = w.crystals.filter(c => w.col.groundHeight(c.home.x, c.home.z, c.home.y + 0.2) === null).length;
    check(`${id} crystal count`, w.crystals.length > 40, `${w.crystals.length} crystals, ${unsupported} over open air`);
  }

  const route = (id, name, pts, opt) => { const r = drive(worlds[id], pts, opt); check(`${id} route: ${name}`, r.ok, r.ok ? '' : r); };
  route('sky', 'home to meadow over the bridge', [[0, 0, -4], [0, 0, -16], [0, 0, -30], [0, 0, -40]]);
  route('sky', 'slope up to terrace', [[8, 0, -44], [13, 0, -44], [25.5, 3, -44], [33, 3, -44]]);
  route('sky', 'stepping stones to orchard', [[36, 3, -48], [36, 3.2, -60.2], [36, 3.7, -69.4], [36, 4.2, -78.6], [36, 4.5, -90]]);
  route('sky', 'sweep down to windmill', [[30, 4.5, -95], [26.5, 4.5, -95], [21, 4, -102], [15, 2.9, -106], [9.5, 2, -103], [4, 2, -99]], { jumps: false });
  route('sky', 'falls to sanctuary ledge', [[-36, 12, -39], [-44, 12, -39], [-52, 12.8, -39]]);
  route('sky', 'ribbon back to meadow', [[-36, 12, -44], [-36, 12, -47.5], [-35, 11, -56], [-28, 8, -62], [-20, 4.5, -60], [-16, 2, -52], [-9, 0, -45]], { jumps: false });
  route('sky', 'shortcut bridge', [[-30, .6, 4], [-27, .6, 5], [-16, 0, 6], [-8, 0, 5]], { jumps: false });
  route('sky', 'ridge circuit', [[9, 0, 6], [14.6, 0, 6], [30, 0, 10], [40, 0, 13], [50.5, 0, 13], [60, 0, 11], [66, .5, -2], [60, 1.5, -15], [48, 2.4, -18], [42, 3, -26], [39, 3, -34], [36, 3, -40]], { jumps: false });
  route('sky', 'magnet climb to summit', [[0, 2, -104], [0, 2, -111], [0, 2.6, -121, { speed: 11, air: true, r: 2 }], [0, 11.5, -134, { speed: 14, air: true, r: 2.5 }], [0, 11.5, -142]], { jumps: false });
  route('neon', 'speedway and banked loop', [[0, 0, -6], [0, 0, -30], [0, 0, -58], [0, 0, -68], [10, 0, -68], [24, 0, -70], [38, 1, -60], [42, 2, -44], [34, 2.5, -30], [22, 2, -18], [16, .5, -6], [8, 0, 0]], { jumps: false });
  route('neon', 'hologram hops', [[-4, 0, -68], [-18, .6, -68], [-28, 1.4, -68], [-38, 2.2, -68], [-49, 3, -68]]);
  route('zen', 'bridge to courtyard', [[0, 0, -6], [0, 0, -14], [0, 1, -30], [0, 1, -38]]);
  route('zen', 'lily hops', [[9, 1, -43], [18, 1.2, -43], [25, 1.4, -48], [32, 1.6, -43], [39, 1.8, -48], [49, 2, -46]]);
  route('zen', 'red ramp to the falls', [[-8, 1, -43], [-13, 1, -43], [-20, 1.6, -43], [-27, 3.5, -40], [-35, 4, -32]], { jumps: false });
  route('space', 'great leaps', [[0, 0, -4], [0, 1, -25], [8, 3, -43], [0, 4.5, -59], [0, 6, -80]]);
  route('space', 'comet slide', [[24, 22, -83], [24, 22, -79.5], [26, 20, -66], [40, 15, -55], [42, 10, -38], [30, 6, -26], [20, 2, -10], [6, 0, -1]], { jumps: false });
  route('space', 'magnet halo', [[0, 6, -90], [0, 6, -95], [0, 7, -108], [14, 9, -122], [0, 11, -136], [-14, 9, -122], [-3, 7, -108], [-3, 6, -93]], { jumps: false });

  const s = eco.freshSave();
  s.gens.sky = { sprout: 3, mine: 1, circuit: 1, marbles: 2 };
  const rate = eco.incomePerMinute(s);
  s.lastActive = Date.now() - 3600e3;
  check('offline earnings for one hour', Math.abs(eco.offlineEarnings(s).amount - Math.floor(rate * 60)) <= 1, [rate, eco.offlineEarnings(s).amount]);
  s.lastActive = Date.now() - 100 * 3600e3;
  const capped = eco.offlineEarnings(s);
  check('offline earnings are capped', capped.capped && Math.abs(capped.amount - rate * 240) <= 1, capped.amount);
  s.lastActive = Date.now() + 1e7;
  check('clock set backwards earns nothing', eco.offlineEarnings(s).amount === 0);
  const mem = {}; const store = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  s.crystals = 1234; eco.writeSave(s, store);
  check('save round-trips', eco.loadSave(store).crystals === 1234 && eco.loadSave(store).gens.sky.sprout === 3);
  mem[eco.SAVE_KEY] = '{broken';
  check('corrupt save recovers', eco.loadSave(store).crystals === 0);

  return { passed: results.filter(r => r.ok).length, total: results.length, failed: results.filter(r => !r.ok) };
}
