// Sphere-vs-triangle marble physics. Every solid in the game is a triangle mesh,
// so flats, ramps, banked curves and magnetic walls all use one code path.
import * as THREE from 'three';

export const SURFACES = {
  grass:  { grip: 1.0,  roll: 0.55, bounce: 0.28, sound: 'grass' },
  wood:   { grip: 1.0,  roll: 0.35, bounce: 0.34, sound: 'wood' },
  stone:  { grip: 1.05, roll: 0.40, bounce: 0.34, sound: 'stone' },
  neon:   { grip: 0.95, roll: 0.22, bounce: 0.36, sound: 'glass' },
  glass:  { grip: 0.45, roll: 0.08, bounce: 0.40, sound: 'glass' },
  metal:  { grip: 0.9,  roll: 0.25, bounce: 0.38, sound: 'metal' },
  magnet: { grip: 1.25, roll: 0.40, bounce: 0.0,  sound: 'metal', magnetic: true },
  bouncy: { grip: 1.0,  roll: 0.40, bounce: 0.0,  sound: 'wood', spring: 15 },
};

export const RADIUS = 0.5;
export const GRAVITY = 22;
const CELL = 8;
const BOUNCE_MIN = 4.5;

const _ab = new THREE.Vector3(), _ac = new THREE.Vector3(), _ap = new THREE.Vector3();
const _bp = new THREE.Vector3(), _cp = new THREE.Vector3();

// Ericson, Real-Time Collision Detection 5.1.5
export function closestOnTriangle(p, a, b, c, out) {
  _ab.subVectors(b, a); _ac.subVectors(c, a); _ap.subVectors(p, a);
  const d1 = _ab.dot(_ap), d2 = _ac.dot(_ap);
  if (d1 <= 0 && d2 <= 0) return out.copy(a);
  _bp.subVectors(p, b);
  const d3 = _ab.dot(_bp), d4 = _ac.dot(_bp);
  if (d3 >= 0 && d4 <= d3) return out.copy(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return out.copy(a).addScaledVector(_ab, d1 / (d1 - d3));
  _cp.subVectors(p, c);
  const d5 = _ab.dot(_cp), d6 = _ac.dot(_cp);
  if (d6 >= 0 && d5 <= d6) return out.copy(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return out.copy(a).addScaledVector(_ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0)
    return out.copy(b).addScaledVector(_cp.subVectors(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6)));
  const denom = 1 / (va + vb + vc);
  return out.copy(a).addScaledVector(_ab, vb * denom).addScaledVector(_ac, vc * denom);
}

export class Collider {
  constructor(surface = 'grass') {
    this.surface = SURFACES[surface];
    this.tris = [];
    this.offset = new THREE.Vector3();   // movers translate; static stays zero
    this.velocity = new THREE.Vector3();
    this.motion = null;                  // (time) => offset Vector3
  }
  tri(a, b, c) {
    this.tris.push({ a: a.clone(), b: b.clone(), c: c.clone(), col: this, mark: 0 });
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
}

export class CollisionWorld {
  constructor() { this.grid = new Map(); this.movers = []; this.time = 0; this.stamp = 0; }

  add(col) {
    if (col.motion) { this.movers.push(col); return col; }
    for (const t of col.tris) {
      const x0 = Math.floor(Math.min(t.a.x, t.b.x, t.c.x) / CELL), x1 = Math.floor(Math.max(t.a.x, t.b.x, t.c.x) / CELL);
      const z0 = Math.floor(Math.min(t.a.z, t.b.z, t.c.z) / CELL), z1 = Math.floor(Math.max(t.a.z, t.b.z, t.c.z) / CELL);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const k = x * 4096 + z;
        let list = this.grid.get(k);
        if (!list) this.grid.set(k, list = []);
        list.push(t);
      }
    }
    return col;
  }

  update(dt) {
    this.time += dt;
    for (const m of this.movers) {
      const next = m.motion(this.time);
      m.velocity.subVectors(next, m.offset).divideScalar(dt || 1);
      m.offset.copy(next);
    }
  }

  query(p, reach, fn) {
    const stamp = ++this.stamp;
    const x0 = Math.floor((p.x - reach) / CELL), x1 = Math.floor((p.x + reach) / CELL);
    const z0 = Math.floor((p.z - reach) / CELL), z1 = Math.floor((p.z + reach) / CELL);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const list = this.grid.get(x * 4096 + z);
      if (!list) continue;
      for (const t of list) if (t.mark !== stamp) { t.mark = stamp; fn(t, p, t.col); }
    }
    const local = new THREE.Vector3();
    for (const m of this.movers) {
      local.subVectors(p, m.offset);
      for (const t of m.tris) fn(t, local, m);
    }
  }

  /** Highest surface under (x,z) at or below fromY, or null. */
  groundHeight(x, z, fromY = 100) {
    const ray = new THREE.Ray(new THREE.Vector3(x, fromY, z), new THREE.Vector3(0, -1, 0));
    const hit = new THREE.Vector3();
    let best = null;
    this.query(ray.origin, 0.1, (t, p, col) => {
      const o = new THREE.Ray(p.clone(), ray.direction);
      if (o.intersectTriangle(t.a, t.b, t.c, false, hit)) {
        const y = hit.y + col.offset.y;
        if (best === null || y > best) best = y;
      }
    });
    return best;
  }
}

export class MarbleBody {
  constructor() {
    this.pos = new THREE.Vector3(0, 2, 0);
    this.vel = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);      // away from gravity
    this.normal = new THREE.Vector3(0, 1, 0);  // last ground normal
    this.surface = SURFACES.grass;
    this.grounded = false;
    this.airTime = 0;
    this.sinceGround = 0;
    this.jumpBuffer = 0;
    this.jumpHeight = 0;
    this.cooldown = 0;
    this.ballistic = false;
    this.ground = null;
    this.events = [];
    this._magnet = null;
  }

  reset(p) {
    this.pos.copy(p); this.vel.set(0, 0, 0); this.up.set(0, 1, 0); this.normal.set(0, 1, 0);
    this.grounded = false; this.ballistic = false; this.jumpBuffer = 0; this.ground = null; this._magnet = null; this.sinceGround = 1;
  }

  /** Ask for a jump of the given apex height; honoured if grounded now or very soon. */
  requestJump(height) { this.jumpBuffer = 0.16; this.jumpHeight = height; }

  launch(velocity) {
    this.vel.copy(velocity);
    this.grounded = false; this.sinceGround = 1; this.ballistic = true; this.jumpBuffer = 0;
  }

  /**
   * @param input {x, z} desired world-space direction, length <= 1
   * @param stats {accel, maxSpeed, grip}
   * @param env   {gravityScale, zoneForce}
   */
  step(dt, world, input, stats, env) {
    const gScale = env.gravityScale;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    // Magnetic surfaces pull along their own normal
    const up = _up.set(0, 1, 0);
    if (this._magnet && !this.ballistic) up.copy(this._magnet);
    this.up.lerp(up, 1 - Math.exp(-14 * dt)).normalize();

    if (this.jumpBuffer > 0 && this.cooldown === 0 && (this.grounded || this.sinceGround < 0.13)) {
      const v = Math.sqrt(2 * GRAVITY * gScale * this.jumpHeight);
      const along = this.vel.dot(this.up);
      this.vel.addScaledVector(this.up, v - along);
      if (this.ground && this.ground.motion) this.vel.y += Math.max(0, this.ground.velocity.y);
      this.grounded = false; this.sinceGround = 1; this.jumpBuffer = 0; this.cooldown = 0.32;
      this._magnet = null;
      this.events.push({ type: 'jump', height: this.jumpHeight });
    }

    // Drive
    const n = this.grounded ? this.normal : this.up;
    const dir = _dir.set(input.x, 0, input.z);
    let amount = Math.min(1, dir.length());
    if (amount > 0.001 && !this.ballistic) {
      // lay the input onto the surface so steep and magnetic surfaces drive correctly
      _q.setFromUnitVectors(_yUp, n);
      dir.applyQuaternion(_q).normalize();
      const along = this.vel.dot(dir);
      let a = stats.accel * amount * (this.grounded ? this.surface.grip * stats.grip : 0.38);
      if (along < 0) a *= 1.55;                                      // braking bites harder
      if (along < stats.maxSpeed * amount + 1.5) this.vel.addScaledVector(dir, a * dt);
    }

    // Friction and drag
    if (this.grounded) {
      const vn = this.vel.dot(n);
      _tan.copy(this.vel).addScaledVector(n, -vn);
      const k = this.surface.roll * (amount < 0.05 ? 2.2 : 0.45);
      let sp = _tan.length() * Math.exp(-k * dt);
      if (sp > stats.maxSpeed) sp += (stats.maxSpeed - sp) * (1 - Math.exp(-0.7 * dt));  // boosts bleed off gently
      if (amount < 0.05 && sp < 0.35) sp *= Math.exp(-6 * dt);
      _tan.setLength(sp);
      this.vel.copy(_tan).addScaledVector(n, vn);
    }

    this.vel.addScaledVector(this.up, -GRAVITY * gScale * dt);
    if (env.zoneForce) this.vel.addScaledVector(env.zoneForce, dt);
    if (this.vel.lengthSq() > 34 * 34) this.vel.setLength(34);
    this.pos.addScaledVector(this.vel, dt);
    if (this.ground && this.ground.motion && this.grounded) this.pos.addScaledVector(this.ground.velocity, dt);

    this.collide(world, dt);
  }

  collide(world, dt) {
    const wasAir = !this.grounded;
    const contacts = [];
    let magnet = null, magnetDist = RADIUS + 0.75;
    world.query(this.pos, RADIUS + 0.8, (t, p, col) => {
      closestOnTriangle(p, t.a, t.b, t.c, _cl);
      const d = p.distanceTo(_cl);
      if (col.surface.magnetic && d < magnetDist && d > 0.05) {
        magnetDist = d;
        magnet = (magnet || new THREE.Vector3()).subVectors(p, _cl).divideScalar(d);
      }
      if (d < RADIUS + 0.03) contacts.push({ t, col, depth: RADIUS - d });
    });
    contacts.sort((a, b) => b.depth - a.depth);

    let grounded = false, bestUp = 0.45, impact = 0, spring = 0;
    for (const c of contacts) {
      const p = _p.copy(this.pos).sub(c.col.offset);
      closestOnTriangle(p, c.t.a, c.t.b, c.t.c, _cl);
      const nrm = _n.subVectors(p, _cl);
      let d = nrm.length();
      if (d > RADIUS + 0.03 || d < 1e-5) continue;
      nrm.divideScalar(d);
      if (d < RADIUS) this.pos.addScaledVector(nrm, RADIUS - d);
      const surfVel = c.col.velocity;
      const rel = _rel.copy(this.vel).sub(surfVel);
      const vn = rel.dot(nrm);
      const upness = nrm.dot(this.up);
      if (vn < 0.6 && upness > bestUp) {
        grounded = true; bestUp = upness;
        this.normal.copy(nrm); this.surface = c.col.surface; this.ground = c.col;
      }
      if (vn < 0 && d < RADIUS + 1e-4) {          // skin-only neighbours must not deflect
        impact = Math.max(impact, -vn);
        const s = c.col.surface;
        if (s.spring && upness > 0.7) spring = s.spring;
        let e = -vn > BOUNCE_MIN ? s.bounce : 0;
        if (this.ballistic && upness > 0.7) {
          // a launch ends in a soft catch, not a skid past the landing zone
          e = 0;
          const h = Math.hypot(this.vel.x, this.vel.z);
          if (h > 4) { this.vel.x *= 4 / h; this.vel.z *= 4 / h; }
        }
        this.vel.addScaledVector(nrm, -(1 + e) * vn);
      }
    }
    this._magnet = magnet;

    if (spring) {
      this.vel.y = spring; grounded = false; this.sinceGround = 1;
      this.events.push({ type: 'spring' });
    }
    if (impact > 3.2) this.events.push({ type: 'impact', speed: impact, surface: this.surface, landing: wasAir });
    if (this.ballistic && impact > 0.5) this.ballistic = false;

    this.grounded = grounded && this.vel.dot(this.up) - (this.ground ? this.ground.velocity.y : 0) < 6;
    if (this.grounded) { this.sinceGround = 0; this.airTime = 0; }
    else { this.sinceGround += dt; this.airTime += dt; }
  }
}

const _up = new THREE.Vector3(), _dir = new THREE.Vector3(), _tan = new THREE.Vector3();
const _cl = new THREE.Vector3(), _p = new THREE.Vector3(), _n = new THREE.Vector3(), _rel = new THREE.Vector3();
const _yUp = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion();

/** Velocity that carries the marble from `from` to `to`, peaking `apex` above the higher of the two. */
export function ballisticVelocity(from, to, apex, gravityScale = 1) {
  const g = GRAVITY * gravityScale;
  const top = Math.max(from.y, to.y) + apex;
  const vy = Math.sqrt(2 * g * (top - from.y));
  const time = vy / g + Math.sqrt(2 * (top - to.y) / g);
  return new THREE.Vector3((to.x - from.x) / time, vy, (to.z - from.z) / time);
}
