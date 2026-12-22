// Reusable world-building kit: every world is assembled from these pieces.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Collider, CollisionWorld, ballisticVelocity, RADIUS } from './physics.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function rng(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTexture(size, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

let softDot;
export function dotTexture() {
  return softDot || (softDot = canvasTexture(64, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }, false));
}

// Speckled tile so flat ground never looks like flat paint.
const texCache = {};
function surfaceTexture(kind) {
  if (texCache[kind]) return texCache[kind];
  const r = rng(kind.length * 977);
  return texCache[kind] = canvasTexture(256, (g, s) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, s, s);
    const blot = (n, rad, col) => {
      for (let i = 0; i < n; i++) {
        const x = r() * s, y = r() * s, rr = rad * (0.5 + r());
        g.fillStyle = col[(r() * col.length) | 0];
        for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) {
          g.beginPath(); g.arc(x + dx, y + dy, rr, 0, 7); g.fill();
        }
      }
    };
    if (kind === 'grass') { blot(60, 18, ['rgba(60,120,30,.07)', 'rgba(255,255,160,.10)']); blot(900, 1.6, ['rgba(30,90,20,.16)', 'rgba(255,255,200,.25)']); }
    else if (kind === 'wood') {
      for (let y = 0; y < s; y += 32) {
        g.fillStyle = `rgba(90,50,20,${0.04 + r() * 0.12})`; g.fillRect(0, y, s, 30);
        g.fillStyle = 'rgba(60,30,10,.45)'; g.fillRect(0, y + 30, s, 2);
      }
      for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(80,40,15,.16)'; g.fillRect(r() * s, r() * s, 10 + r() * 40, 1); }
    } else if (kind === 'stone') {
      blot(40, 20, ['rgba(70,70,90,.08)', 'rgba(255,255,255,.2)']); blot(500, 1.4, ['rgba(50,50,60,.18)']);
      g.strokeStyle = 'rgba(60,60,80,.28)'; g.lineWidth = 3;
      for (let y = 0; y < s; y += 64) for (let x = (y / 64 % 2) * 32; x < s + 64; x += 64) g.strokeRect(x - 32, y, 64, 64);
    } else if (kind === 'grid') {
      g.strokeStyle = 'rgba(120,255,255,.9)'; g.lineWidth = 3; g.strokeRect(0, 0, s, s);
      g.strokeStyle = 'rgba(120,255,255,.3)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(s / 2, 0); g.lineTo(s / 2, s); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.stroke();
    } else if (kind === 'panel') {
      g.strokeStyle = 'rgba(30,40,80,.4)'; g.lineWidth = 4; g.strokeRect(6, 6, s - 12, s - 12);
      for (const [x, y] of [[24, 24], [s - 24, 24], [24, s - 24], [s - 24, s - 24]]) { g.fillStyle = 'rgba(30,40,80,.45)'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
      blot(200, 1.5, ['rgba(40,50,90,.15)']);
    } else if (kind === 'sand') {
      g.strokeStyle = 'rgba(120,100,70,.22)'; g.lineWidth = 5;
      for (let y = 8; y < s; y += 22) { g.beginPath(); for (let x = 0; x <= s; x += 8) g.lineTo(x, y + Math.sin(x / s * Math.PI * 4) * 5); g.stroke(); }
      blot(500, 1.3, ['rgba(110,90,60,.2)']);
    } else blot(400, 2, ['rgba(0,0,0,.08)']);
  });
}

/** Accumulates flat-shaded or smooth triangles with vertex colours and world-space UVs. */
class GeoBuf {
  constructor() { this.p = []; this.c = []; this.u = []; }
  tri(a, b, c, ca, cb = ca, cc = ca) {
    const n = V().subVectors(b, a).cross(V().subVectors(c, a));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (const [v, col] of [[a, ca], [b, cb], [c, cc]]) {
      this.p.push(v.x, v.y, v.z); this.c.push(col.r, col.g, col.b);
      if (ay >= ax && ay >= az) this.u.push(v.x / 4, v.z / 4);
      else if (ax >= az) this.u.push(v.z / 4, v.y / 4);
      else this.u.push(v.x / 4, v.y / 4);
    }
  }
  quad(a, b, c, d, col, col2 = col) { this.tri(a, b, c, col, col, col2); this.tri(a, c, d, col, col2, col2); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.computeVertexNormals();
    return g;
  }
}

export class Kit {
  constructor(theme, save, seed = 7) {
    this.theme = theme;
    this.save = save;
    this.r = rng(seed);
    this.group = new THREE.Group();
    this.col = new CollisionWorld();
    this.bufs = new Map();      // material key -> GeoBuf
    this.instances = new Map(); // key -> {geo, mat, list}
    this.mats = new Map();
    this.animators = [];
    this.crystals = [];
    this.checkpoints = [];
    this.boosts = [];
    this.pads = [];
    this.zones = [];
    this.courses = [];
    this.secrets = [];
    this.switches = [];
    this.falls = [];
    this.minY = 0;
  }

  has(req) { return !req || !!this.save.owned[req]; }

  material(key) {
    let m = this.mats.get(key);
    if (m) return m;
    const [kind, extra] = key.split(':');
    if (kind === 'rock') m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
    else if (kind === 'glow') m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    else {
      const rough = { grid: 0.25, panel: 0.4, stone: 0.75, wood: 0.7, grass: 0.95, sand: 0.95, plain: 0.55 }[kind] ?? 0.8;
      m = new THREE.MeshStandardMaterial({ vertexColors: true, map: surfaceTexture(kind), roughness: rough, metalness: kind === 'grid' ? 0.6 : kind === 'panel' ? 0.45 : 0, side: extra === 'ds' ? THREE.DoubleSide : THREE.FrontSide });
      if (kind === 'grid') { m.emissiveMap = m.map; m.emissive = new THREE.Color(0x1c2a5a); m.envMapIntensity = 1.6; }
    }
    this.mats.set(key, m);
    return m;
  }

  buf(key) { let b = this.bufs.get(key); if (!b) this.bufs.set(key, b = new GeoBuf()); return b; }

  instance(key, make, matrix, color) {
    let e = this.instances.get(key);
    if (!e) { const [geo, mat, shadow] = make(); this.instances.set(key, e = { geo, mat, shadow, list: [] }); }
    e.list.push({ matrix, color });
  }
  place(key, make, x, y, z, s = 1, ry = 0, color = null, sy = s) {
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), V(s, sy, s));
    this.instance(key, make, m, color && new THREE.Color(color));
  }

  mesh(geo, mat, x = 0, y = 0, z = 0, parent = this.group) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  std(color, opts = {}) {
    const key = 'std' + color + JSON.stringify(opts);
    let m = this.mats.get(key);
    if (!m) this.mats.set(key, m = new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...opts }));
    return m;
  }

  // ---------- solid ground ----------

  /** Floating island. opts: {rx, rz, sides, wobble, square, surface, tex, top, edge, rock, depth, req, rim} */
  island(x, y, z, rx, opts = {}) {
    if (!this.has(opts.req)) return null;
    const th = this.theme;
    const rz = opts.rz ?? rx, sides = opts.sides ?? Math.max(20, Math.round((rx + rz) * 2.2));
    const wobble = opts.wobble ?? th.wobble, sq = opts.square ?? th.square;
    const tex = opts.tex ?? th.tex, surface = opts.surface ?? th.surface;
    const top = new THREE.Color(opts.top ?? th.top), edge = new THREE.Color(opts.edge ?? th.edge), rock = new THREE.Color(opts.rock ?? th.rock);
    const col = new Collider(surface);
    const tb = this.buf(tex), rb = this.buf('rock');
    const r = this.r, ph = r() * 6.28, ph2 = r() * 6.28;
    const outline = [];
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const k = 1 + wobble * (Math.sin(a * 3 + ph) * 0.6 + Math.sin(a * 5 + ph2) * 0.4);
      outline.push(V(x + Math.sign(c) * Math.pow(Math.abs(c), sq) * rx * k, y, z + Math.sign(s) * Math.pow(Math.abs(s), sq) * rz * k));
    }
    const centre = V(x, y, z);
    const ring = f => outline.map(p => V().lerpVectors(centre, p, f));
    const tint = (base, amt) => base.clone().offsetHSL((r() - 0.5) * amt * 0.3, 0, (r() - 0.5) * amt);
    const rings = [ring(0.38), ring(0.7), ring(0.93), outline];
    const cols = rings.map((ringPts, j) => ringPts.map(() => tint(j === 3 ? top.clone().lerp(edge, 0.25) : top, 0.07)));
    const cc = tint(top, 0.04);
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides;
      tb.tri(centre, rings[0][k], rings[0][i], cc, cols[0][k], cols[0][i]);
      col.tri(centre, rings[0][k], rings[0][i]);
      for (let j = 0; j < 3; j++) {
        const a = rings[j][i], b = rings[j][k], c = rings[j + 1][k], d = rings[j + 1][i];
        tb.tri(a, b, c, cols[j][i], cols[j][k], cols[j + 1][k]);
        tb.tri(a, c, d, cols[j][i], cols[j + 1][k], cols[j + 1][i]);
        col.quad(a, b, c, d);
      }
    }
    // lip, then tapering rock underneath
    const depth = opts.depth ?? Math.max(2, Math.min(rx, rz) * 0.95);
    const level = (f, dy, jitter) => outline.map(p => {
      const q = V().lerpVectors(centre, p, f * (1 + (r() - 0.5) * jitter));
      q.y = y + dy * (1 + (r() - 0.5) * jitter * 1.5);
      return q;
    });
    const layers = [outline, level(1.045, -0.28, 0), level(0.95, -0.75, 0.06), level(0.72, -depth * 0.45, 0.28), level(0.42, -depth * 0.75, 0.4), level(0.12, -depth, 0.5)];
    for (let j = 0; j < layers.length - 1; j++) {
      const c1 = j === 0 ? edge : tint(rock, 0.1), c2 = j === 0 ? edge : tint(rock, 0.12).multiplyScalar(1 - j * 0.06);
      for (let i = 0; i < sides; i++) {
        const k = (i + 1) % sides;
        (j < 2 ? tb : rb).quad(layers[j][i], layers[j][k], layers[j + 1][k], layers[j + 1][i], c1, c2);
      }
    }
    const apex = V(x, y - depth * 1.15, z), last = layers[layers.length - 1];
    for (let i = 0; i < sides; i++) rb.tri(last[i], last[(i + 1) % sides], apex, rock);
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides;
      col.quad(outline[i], outline[k], layers[2][k], layers[2][i]);
    }
    this.col.add(col);
    if (opts.rim ?? th.rim) this.rimLight(outline, opts.rim ?? th.rim);
    this.minY = Math.min(this.minY, y);
    return { x, y, z, rx, rz, outline };
  }

  rimLight(outline, color) {
    const c = new THREE.Color(color), b = this.buf('glow');
    const n = outline.length;
    for (let i = 0; i < n; i++) {
      const a = outline[i], d = outline[(i + 1) % n];
      const up = V(0, 0.03, 0), dn = V(0, -0.22, 0);
      const out = p => V(p.x - d.z + a.z, p.y, p.z + d.x - a.x).sub(p).setLength(0.06);
      const o = out(a);
      b.quad(V().copy(a).add(up).add(o), V().copy(d).add(up).add(o), V().copy(d).add(dn).add(o), V().copy(a).add(dn).add(o), c);
      b.quad(V().copy(d).add(up).add(o), V().copy(a).add(up).add(o), V().copy(a).add(dn).add(o), V().copy(d).add(dn).add(o), c);
    }
  }

  /** Gentle rolling hill sitting on an island. */
  mound(x, y, z, radius, height, opts = {}) {
    const th = this.theme, tb = this.buf(opts.tex ?? th.tex), col = new Collider(opts.surface ?? th.surface);
    const top = new THREE.Color(opts.top ?? th.top).offsetHSL(0, 0, 0.04), R = 7, S = 24;
    const pt = (i, j) => {
      const f = i / R, a = j / S * Math.PI * 2;
      return V(x + Math.cos(a) * radius * f, y + height * (0.5 + 0.5 * Math.cos(Math.PI * f)) + 0.005, z + Math.sin(a) * radius * f);
    };
    for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) {
      const a = pt(i, j), b = pt(i, j + 1), c = pt(i + 1, j + 1), d = pt(i + 1, j);
      const shade = top.clone().offsetHSL(0, 0, -0.04 * i / R);
      if (i > 0) { tb.tri(a, b, c, shade); col.tri(a, b, c); }
      tb.tri(a, c, d, shade); col.tri(a, c, d);
    }
    this.col.add(col);
  }

  /**
   * Ribbon path along control points: ramps, slopes, banked corners, spirals, magnet walls.
   * opts: {width, curb, bank, surface, tex, color, side, req, supports, rails, normals}
   */
  track(points, opts = {}) {
    if (!this.has(opts.req)) return null;
    const th = this.theme;
    const width = opts.width ?? 4, curb = opts.curb ?? 0.34, bank = opts.bank ?? 1;
    const curve = new THREE.CatmullRomCurve3(points.map(p => V(...p)), false, 'centripetal');
    const len = curve.getLength(), n = Math.max(8, Math.round(len / 0.9));
    const col = new Collider(opts.surface ?? th.pathSurface);
    const tb = this.buf(opts.tex ?? th.pathTex), sb = this.buf(opts.glowEdge ?? th.rim ? 'glow' : 'plain');
    const main = new THREE.Color(opts.color ?? th.path), side = new THREE.Color(opts.side ?? (th.rim || th.pathSide));
    const frames = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, p = curve.getPointAt(u), t = curve.getTangentAt(u);
      const t0 = curve.getTangentAt(Math.max(0, u - 3 / len)), t1 = curve.getTangentAt(Math.min(1, u + 3 / len));
      const turn = Math.atan2(t0.x * t1.z - t0.z * t1.x, t0.x * t1.x + t0.z * t1.z);
      const ease = Math.min(1, u * len / 4, (1 - u) * len / 4);
      const roll = THREE.MathUtils.clamp(turn * 0.75 * bank, -0.55, 0.55) * ease;
      const right = V().crossVectors(t, V(0, 1, 0)).normalize();
      right.applyAxisAngle(t, roll);
      const up = V().crossVectors(right, t).normalize();
      frames.push({ p, t, right, up });
    }
    const at = (f, x, h) => V().copy(f.p).addScaledVector(f.right, x).addScaledVector(f.up, h);
    const hw = width / 2;
    for (let i = 0; i < n; i++) {
      const a = frames[i], b = frames[i + 1];
      const shade = main.clone().offsetHSL(0, 0, (i % 2) * 0.035);
      for (const [x0, x1] of [[-hw, 0], [0, hw]]) {
        const q = [at(a, x0, 0), at(a, x1, 0), at(b, x1, 0), at(b, x0, 0)];
        tb.quad(q[0], q[1], q[2], q[3], shade); col.quad(q[0], q[1], q[2], q[3]);
      }
      for (const s of [-1, 1]) {
        const x = s * hw, xo = s * (hw + 0.22);
        const inner0 = at(a, x, 0), inner1 = at(b, x, 0), lip0 = at(a, x, curb), lip1 = at(b, x, curb);
        const o0 = at(a, xo, curb), o1 = at(b, xo, curb), d0 = at(a, xo, -0.45), d1 = at(b, xo, -0.45);
        const faces = [[inner0, inner1, lip1, lip0], [lip0, lip1, o1, o0], [o0, o1, d1, d0]];
        for (const [q0, q1, q2, q3] of faces) {
          if (s > 0) sb.quad(q0, q1, q2, q3, side); else sb.quad(q3, q2, q1, q0, side);
          if (curb > 0) col.quad(q0, q1, q2, q3);
        }
      }
      // underside
      tb.quad(at(a, -hw - 0.22, -0.45), at(a, hw + 0.22, -0.45), at(b, hw + 0.22, -0.45), at(b, -hw - 0.22, -0.45), main.clone().multiplyScalar(0.45));
    }
    this.col.add(col);
    for (const f of frames) this.minY = Math.min(this.minY, f.p.y);
    return curve;
  }

  /** Wooden (or themed) bridge between two points with posts and ropes. */
  bridge(a, b, opts = {}) {
    if (!this.has(opts.req)) return;
    const th = this.theme, width = opts.width ?? 3.4;
    const A = V(...a), B = V(...b), d = V().subVectors(B, A), len = d.length();
    const t = d.clone().normalize(), right = V().crossVectors(t, V(0, 1, 0)).normalize(), up = V().crossVectors(right, t).normalize();
    const col = new Collider(opts.surface ?? th.bridgeSurface), tb = this.buf(th.bridgeTex);
    const base = new THREE.Color(opts.color ?? th.bridge);
    const at = (s, x, h) => V().copy(A).addScaledVector(t, s).addScaledVector(right, x).addScaledVector(up, h);
    const hw = width / 2;
    col.quad(at(0, -hw, 0), at(0, hw, 0), at(len, hw, 0), at(len, -hw, 0));
    // flat aprons reach into both islands so their irregular outlines never leave a gap
    const flat = V(t.x, 0, t.z).normalize();
    for (const [end, sgn] of [[A, -1], [B, 1]]) {
      const e = (x, s) => V().copy(end).addScaledVector(right, x).addScaledVector(flat, s * sgn).add(V(0, 0.012, 0));
      const q = sgn > 0 ? [e(-hw, 0), e(hw, 0), e(hw, 1.7), e(-hw, 1.7)] : [e(-hw, 1.7), e(hw, 1.7), e(hw, 0), e(-hw, 0)];
      col.quad(...q);
      tb.quad(...q, base);
    }
    for (let s = 0; s < len - 0.05; s += 0.6) {
      const e = Math.min(len, s + 0.53), c = base.clone().offsetHSL(0, 0, (this.r() - 0.5) * 0.1);
      tb.quad(at(s, -hw, 0), at(s, hw, 0), at(e, hw, 0), at(e, -hw, 0), c);
      const dk = c.clone().multiplyScalar(0.55);
      tb.quad(at(s, -hw, -0.16), at(s, -hw, 0), at(e, -hw, 0), at(e, -hw, -0.16), dk);
      tb.quad(at(s, hw, 0), at(s, hw, -0.16), at(e, hw, -0.16), at(e, hw, 0), dk);
      tb.quad(at(s, hw, -0.16), at(s, -hw, -0.16), at(e, -hw, -0.16), at(e, hw, -0.16), dk);
      tb.quad(at(s, hw, 0), at(s, -hw, 0), at(s, -hw, -0.16), at(s, hw, -0.16), dk);
    }
    // waist-high side rails are solid near the deck so a slow marble stays on
    for (const sgn of [-1, 1]) {
      const x = sgn * (hw + 0.1);
      col.quad(at(0, x, -0.1), at(len, x, -0.1), at(len, x, 0.28), at(0, x, 0.28));
      const count = Math.max(2, Math.round(len / 3));
      for (let i = 0; i <= count; i++) {
        const p = at(len * i / count, x, 0.3);
        this.place('post', () => [new THREE.CylinderGeometry(0.09, 0.11, 0.9, 8), this.std(th.post), true], p.x, p.y, p.z);
      }
      for (const h of [0.3, 0.68]) {
        const m = this.mesh(new THREE.CylinderGeometry(0.045, 0.045, len, 6), this.std(th.rope), 0, 0, 0);
        m.position.copy(at(len / 2, x, h));
        m.quaternion.setFromUnitVectors(V(0, 1, 0), t);
      }
    }
    this.col.add(col);
  }

  /** Round floating platform that travels between two points. */
  mover(a, b, radius, period, opts = {}) {
    const th = this.theme, A = V(...a), B = V(...b);
    const col = new Collider(opts.surface ?? th.bridgeSurface);
    const S = 24;
    const rim = i => V(Math.cos(i / S * Math.PI * 2) * radius, 0, Math.sin(i / S * Math.PI * 2) * radius);
    for (let i = 0; i < S; i++) {
      col.tri(V(), rim(i + 1), rim(i));
      col.quad(rim(i), rim(i + 1), rim(i + 1).add(V(0, -0.4, 0)), rim(i).add(V(0, -0.4, 0)));
    }
    const phase = opts.phase ?? 0;
    col.motion = time => {
      // dwell at each end so it is easy to board
      const w = (Math.sin((time / period + phase) * Math.PI * 2) * 1.35);
      return V().lerpVectors(A, B, THREE.MathUtils.clamp(w, -1, 1) * 0.5 + 0.5);
    };
    col.offset.copy(col.motion(0));
    const g = new THREE.Group();
    const disc = this.mesh(new THREE.CylinderGeometry(radius, radius * 0.86, 0.4, 32), this.std(th.bridge, { map: surfaceTexture(th.bridgeTex) }), 0, -0.2, 0, g);
    disc.receiveShadow = true;
    const glow = new THREE.MeshBasicMaterial({ color: th.accent, toneMapped: false });
    const ring = this.mesh(new THREE.TorusGeometry(radius * 0.93, 0.06, 8, 40), glow, 0, 0.0, 0, g);
    ring.rotation.x = Math.PI / 2; ring.castShadow = false;
    const under = this.mesh(new THREE.ConeGeometry(radius * 0.5, radius * 0.8, 10), this.std(th.rock, { flatShading: true }), 0, -0.4 - radius * 0.4, 0, g);
    under.rotation.x = Math.PI;
    this.group.add(g);
    this.animators.push(() => g.position.copy(col.offset));
    this.col.add(col);
  }

  // ---------- gadgets ----------

  padVisual(x, y, z, r, color) {
    const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity: 0.9 });
    const base = this.mesh(new THREE.CylinderGeometry(r, r * 1.1, 0.14, 28), this.std(0x394063, { metalness: 0.4 }), x, y + 0.02, z);
    base.castShadow = false;
    const rings = [0, 1, 2].map(() => {
      const t = this.mesh(new THREE.TorusGeometry(r * 0.75, 0.06, 6, 32), mat.clone(), x, y + 0.15, z);
      t.rotation.x = Math.PI / 2; t.castShadow = false; return t;
    });
    this.animators.push(time => rings.forEach((t, i) => {
      const f = (time * 0.8 + i / 3) % 1;
      t.position.y = y + 0.12 + f * 1.1; t.scale.setScalar(1 - f * 0.4); t.material.opacity = (1 - f) * 0.8;
    }));
  }

  /** Throws the marble on an arc that lands on `to`. */
  launchPad(from, to, apex = 4, opts = {}) {
    if (!this.has(opts.req)) return;
    const gs = opts.gravityScale ?? this.theme.gravity;
    const at = V(from[0], from[1] + RADIUS, from[2]);
    const target = V(to[0], to[1] + RADIUS, to[2]);
    this.padVisual(from[0], from[1], from[2], 1.3, this.theme.accent2);
    this.pads.push({ pos: at, radius: 1.3, velocity: ballisticVelocity(at, target, apex, gs), target, cool: 0 });
  }

  bouncePad(x, y, z, r = 1.3) {
    const col = new Collider('bouncy');
    const S = 20, p = i => V(x + Math.cos(i / S * Math.PI * 2) * r, y + 0.12, z + Math.sin(i / S * Math.PI * 2) * r);
    for (let i = 0; i < S; i++) col.tri(V(x, y + 0.12, z), p(i + 1), p(i));
    this.col.add(col);
    this.mesh(new THREE.CylinderGeometry(r, r * 1.08, 0.12, 24), this.std(0xff6f91, { roughness: 0.35 }), x, y + 0.05, z);
    const ring = this.mesh(new THREE.TorusGeometry(r * 0.6, 0.08, 8, 28), this.std(0xfff0f4), x, y + 0.13, z);
    ring.rotation.x = Math.PI / 2;
  }

  boost(x, y, z, dirX, dirZ, power = 20) {
    const dir = V(dirX, 0, dirZ).normalize();
    const tex = canvasTexture(64, g => {
      g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(12, 44); g.lineTo(32, 22); g.lineTo(52, 44); g.stroke();
    });
    tex.repeat.set(1, 3);
    const m = this.mesh(new THREE.PlaneGeometry(2.4, 4), new THREE.MeshBasicMaterial({ map: tex, color: this.theme.accent, transparent: true, depthWrite: false, toneMapped: false }), x, y + 0.06, z);
    m.rotation.set(-Math.PI / 2, 0, Math.atan2(-dir.x, -dir.z));
    m.castShadow = false;
    this.animators.push(time => { tex.offset.y = -time * 2.2; });
    this.boosts.push({ pos: V(x, y + RADIUS, z), dir, power, radius: 2, cool: 0 });
  }

  /** Low-gravity or updraft column. */
  gravityZone(x, y, z, radius, height, scale, lift = 0, color = 0xa8e6ff) {
    this.zones.push({ x, y, z, radius, height, scale, lift });
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false });
    const c = this.mesh(new THREE.CylinderGeometry(radius, radius, height, 32, 1, true), mat, x, y + height / 2, z);
    c.castShadow = c.receiveShadow = false;
    const motes = [];
    const mm = new THREE.SpriteMaterial({ map: dotTexture(), color, transparent: true, opacity: 0.8, depthWrite: false });
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(mm); s.scale.setScalar(0.22);
      this.group.add(s);
      motes.push({ s, a: this.r() * 6.28, d: Math.sqrt(this.r()) * radius, h: this.r() });
    }
    this.animators.push(time => {
      for (const m of motes) m.s.position.set(x + Math.cos(m.a + time * 0.3) * m.d, y + ((m.h + time * 0.12) % 1) * height, z + Math.sin(m.a + time * 0.3) * m.d);
    });
  }

  checkpoint(id, x, y, z) {
    const th = this.theme;
    const mat = new THREE.MeshBasicMaterial({ color: 0x9fb4d0, toneMapped: false, transparent: true, opacity: 0.75 });
    const ring = this.mesh(new THREE.TorusGeometry(1.25, 0.07, 8, 48), mat, x, y + 0.08, z);
    ring.rotation.x = Math.PI / 2; ring.castShadow = false;
    const orb = this.mesh(new THREE.OctahedronGeometry(0.22), mat, x, y + 2.4, z);
    orb.castShadow = false;
    this.animators.push(time => { orb.position.y = y + 2.4 + Math.sin(time * 2 + x) * 0.15; orb.rotation.y = time; });
    this.checkpoints.push({ id, pos: V(x, y + RADIUS + 0.1, z), mat, on: th.accent });
  }

  // ---------- collectables ----------

  crystal(x, y, z, big = 0) { this.crystals.push({ home: V(x, y, z), pos: V(x, y, z), big, t: 0, phase: this.r() * 6.28, hue: this.r() }); }
  crystalLine(a, b, n, lift = 0) {
    for (let i = 0; i < n; i++) {
      const f = n === 1 ? 0.5 : i / (n - 1);
      this.crystal(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + Math.sin(f * Math.PI) * lift, a[2] + (b[2] - a[2]) * f);
    }
  }
  crystalRing(x, y, z, r, n) { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; this.crystal(x + Math.cos(a) * r, y, z + Math.sin(a) * r); } }
  crystalsOn(curve, n, lift = 0.75, from = 0.08, to = 0.92) {
    if (!curve) return;
    for (let i = 0; i < n; i++) { const p = curve.getPointAt(from + (to - from) * i / Math.max(1, n - 1)); this.crystal(p.x, p.y + lift, p.z); }
  }

  /** A hidden one-off giant gem. */
  secret(id, x, y, z, name) {
    if (this.save.secrets[id]) return;
    const m = this.mesh(new THREE.IcosahedronGeometry(0.55, 0), new THREE.MeshStandardMaterial({ color: 0xffd86b, emissive: 0xc08a10, roughness: 0.15, metalness: 0.6, flatShading: true }), x, y + 1, z);
    this.animators.push(t => { m.rotation.y = t; m.position.y = y + 1 + Math.sin(t * 2) * 0.18; });
    this.secrets.push({ id, name, pos: V(x, y + 1, z), mesh: m });
  }

  /** Rune that permanently opens a shortcut. */
  switchRune(id, x, y, z, label) {
    const open = !!this.save.owned[id];
    const mat = new THREE.MeshBasicMaterial({ color: open ? 0x77ffaa : 0xffc94d, toneMapped: false });
    const m = this.mesh(new THREE.TorusKnotGeometry(0.32, 0.09, 64, 8), mat, x, y + 1.1, z);
    this.animators.push(t => { m.rotation.y = t * 0.8; });
    if (!open) this.switches.push({ id, label, pos: V(x, y + 1, z) });
  }

  /** Optional ring course; no timer, no fail state. */
  course(id, name, rings, reward, opts = {}) {
    if (!this.has(opts.req)) return;
    const meshes = rings.map((p, i) => {
      const last = i === rings.length - 1;
      const mat = new THREE.MeshBasicMaterial({ color: i === 0 ? 0x7dffb0 : last ? 0xffd34d : 0xffffff, transparent: true, opacity: i === 0 ? 0.95 : 0.28, toneMapped: false });
      const m = this.mesh(new THREE.TorusGeometry(1.35, last || i === 0 ? 0.14 : 0.09, 8, 40), mat, p[0], p[1] + 1.1, p[2]);
      m.castShadow = false;
      const next = rings[i + 1] || rings[i - 1];
      m.rotation.y = Math.atan2(next[0] - p[0], next[2] - p[2]);
      return m;
    });
    this.courses.push({ id, name, reward, next: 0, meshes, rings: rings.map(p => V(p[0], p[1] + 1.1, p[2])) });
  }

  // ---------- finalise ----------

  finish() {
    for (const [key, b] of this.bufs) {
      if (!b.p.length) continue;
      const m = new THREE.Mesh(b.geometry(), this.material(key === 'rock' || key === 'glow' ? key : key + ':ds'));
      m.receiveShadow = key !== 'glow';
      m.castShadow = key !== 'glow';
      this.group.add(m);
    }
    for (const e of this.instances.values()) {
      const im = new THREE.InstancedMesh(e.geo, e.mat, e.list.length);
      e.list.forEach((it, i) => { im.setMatrixAt(i, it.matrix); if (it.color) im.setColorAt(i, it.color); });
      im.castShadow = e.shadow; im.receiveShadow = false;
      im.computeBoundingSphere();
      this.group.add(im);
    }
  }
}

export { mergeGeometries, V };
