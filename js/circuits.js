// The visible idle machinery: automatic marble circuits, crystal sprouts and mines.
import * as THREE from 'three';
import { dotTexture } from './kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Closed loop: lift, spiral, tunnel, bounce, launch and back to the lift. */
function circuitPath() {
  const pts = [], kinds = [];
  const add = (x, y, z, kind) => { pts.push(V(x, y, z)); kinds.push(kind); };
  add(-6, 0, 0, 'lift'); add(-6, 3, 0, 'lift'); add(-6, 6.2, 0, 'lift'); add(-6, 9, 0, 'roll');
  add(-4.5, 9.4, -2, 'roll');
  for (let i = 0; i <= 16; i++) {                       // two-turn spiral
    const a = -Math.PI / 2 + i / 16 * Math.PI * 4;
    add(Math.cos(a) * 2.8, 9 - i * 0.34, -1 + Math.sin(a) * 2.8, 'spiral');
  }
  add(3.5, 3.2, -3.5, 'tunnel'); add(6.5, 2.4, -1, 'tunnel'); add(6.5, 1.6, 2.5, 'tunnel');
  add(4.5, 1.1, 4.5, 'roll');
  add(3, 0.6, 5, 'bounce'); add(1.8, 2.5, 5, 'bounce'); add(0.6, 0.6, 5, 'bounce'); add(-0.6, 2, 5, 'bounce'); add(-1.8, 0.5, 5, 'launch');
  add(-3.2, 3.6, 4, 'launch'); add(-4.8, 1.6, 2.6, 'roll'); add(-5.8, 0.1, 1.4, 'roll');
  return { curve: new THREE.CatmullRomCurve3(pts, true, 'centripetal'), kinds };
}

export class Circuit {
  constructor(at, level, marbles, color, onStation) {
    this.group = new THREE.Group();
    this.group.position.set(...at);
    this.level = level;
    this.onStation = onStation;
    this.marbles = [];
    const { curve, kinds } = circuitPath();
    this.curve = curve; this.kinds = kinds;
    const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.35, ...o });
    const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; this.group.add(m); return m; };

    add(new THREE.CylinderGeometry(9, 8.2, 0.7, 40), std(0x6d6a86, { roughness: 0.8 }), 0, -0.85, 0);
    const under = add(new THREE.ConeGeometry(8, 6, 12), std(0x5b4b63, { roughness: 1, flatShading: true }), 0, -4.2, 0);
    under.rotation.x = Math.PI;

    // twin rails
    const N = 260, left = [], right = [];
    for (let i = 0; i < N; i++) {
      const u = i / N, p = curve.getPointAt(u), t = curve.getTangentAt(u);
      const side = V(t.z, 0, -t.x); if (side.lengthSq() < 0.05) side.set(0, 0, 1); side.normalize().multiplyScalar(0.26);
      left.push(p.clone().add(side).setY(p.y - 0.16)); right.push(p.clone().sub(side).setY(p.y - 0.16));
    }
    const rail = std(color, { metalness: 0.75, roughness: 0.22, emissive: color, emissiveIntensity: 0.12 });
    for (const pts of [left, right]) add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 320, 0.055, 6, true), rail);
    for (let i = 0; i < N; i += 13) {
      const p = curve.getPointAt(i / N);
      if (p.y > 0.6) add(new THREE.CylinderGeometry(0.07, 0.09, p.y + 0.5, 6), std(0xbfc4e0), p.x, (p.y - 0.5) / 2 - 0.2, p.z);
    }
    // lift tower
    for (const dz of [-0.6, 0.6]) add(new THREE.BoxGeometry(0.16, 10, 0.16), std(0xbfc4e0), -6.55, 4.6, dz);
    this.cups = [0, 1, 2, 3].map(() => add(new THREE.TorusGeometry(0.36, 0.06, 8, 20).rotateX(Math.PI / 2), rail, -6, 0, 0));
    // tunnel hoops and bounce pads
    for (let i = 0; i < N; i += 3) {
      const u = i / N;
      if (this.kindAt(u) !== 'tunnel') continue;
      const p = curve.getPointAt(u), ring = add(new THREE.TorusGeometry(0.62, 0.1, 8, 20), std(0x8f7bff, { transparent: true, opacity: 0.75 }), p.x, p.y, p.z);
      ring.lookAt(this.group.position.clone().add(p).add(curve.getTangentAt(u)));
    }
    for (const x of [3, 0.6]) add(new THREE.CylinderGeometry(0.55, 0.65, 0.2, 16), std(0xff6f91), x, 0.18, 5);
    add(new THREE.CylinderGeometry(0.7, 0.8, 0.25, 16), std(0xffb13d), -1.8, 0.05, 5);

    // crystal collection stations (more appear as the circuit levels up)
    const stations = 1 + Math.min(3, Math.floor(level / 3));
    this.stations = [0.93, 0.55, 0.3, 0.74].slice(0, stations).map(u => {
      const p = curve.getPointAt(u);
      const ring = add(new THREE.TorusGeometry(0.7, 0.08, 8, 24), new THREE.MeshBasicMaterial({ color: 0x8ff7ff, toneMapped: false }), p.x, p.y, p.z);
      ring.lookAt(this.group.position.clone().add(p).add(curve.getTangentAt(u)));
      const gem = add(new THREE.OctahedronGeometry(0.28), std(0x6fe8ff, { emissive: 0x2aa8c8 }), p.x, p.y + 1.15, p.z);
      return { u, ring, gem, pulse: 0 };
    });
    const geo = new THREE.SphereGeometry(0.28, 20, 14);
    const hues = [0x3f8fff, 0xff6f91, 0xffc94d, 0x6dffa8, 0xb98cff, 0xffffff, 0xff8a3d, 0x55e0ff];
    for (let i = 0; i < marbles; i++) this.marbles.push({ u: i / marbles, mesh: add(geo, std(hues[i % hues.length], { metalness: 0.6, roughness: 0.1 })) });
  }

  kindAt(u) {
    const t = this.curve.getUtoTmapping(u);
    return this.kinds[Math.floor(t * this.kinds.length) % this.kinds.length];
  }

  update(time, dt) {
    const boost = 1 + this.level * 0.07;
    const len = this.curve.getLength();
    this.cups.forEach((c, i) => { c.position.y = ((time * 0.22 * boost + i / 4) % 1) * 9 - 0.2; });
    for (const m of this.marbles) {
      const before = m.u, p = this.curve.getPointAt(m.u), kind = this.kindAt(m.u);
      // energy-style speed: fast low down, slow at the top; lift is mechanical
      const speed = kind === 'lift' ? 2.4 : Math.sqrt(Math.max(4, 7 + (9.6 - p.y) * 5.5));
      m.u = (m.u + speed * boost * dt / len) % 1;
      m.mesh.position.copy(this.curve.getPointAt(m.u));
      m.mesh.rotation.x += speed * dt * 3;
      for (const s of this.stations) {
        if ((before < s.u && m.u >= s.u)) { s.pulse = 1; this.onStation?.(s.ring.position.clone().add(this.group.position)); }
      }
    }
    for (const s of this.stations) {
      s.pulse = Math.max(0, s.pulse - dt * 2.5);
      s.ring.scale.setScalar(1 + s.pulse * 0.35);
      s.gem.rotation.y = time * 1.5; s.gem.scale.setScalar(1 + s.pulse * 0.6);
    }
  }
}

export function buildGenerators(spots, mineSpots, counts, palette) {
  const group = new THREE.Group(), animated = [];
  const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, ...o });
  const stem = std(0x55586e, { metalness: 0.5 }), leaf = std(0x57c46a, { flatShading: true });
  const glow = new THREE.SpriteMaterial({ map: dotTexture(), color: palette[0], transparent: true, opacity: 0.5, depthWrite: false });
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  spots.slice(0, Math.min(spots.length, counts.sprout)).forEach(([x, y, z], i) => {
    const g = new THREE.Group(); g.position.set(x, y, z); group.add(g);
    const tier = 1 + Math.min(0.7, Math.floor((counts.sprout - 1) / spots.length) * 0.22);
    g.scale.setScalar(tier);
    add(g, new THREE.CylinderGeometry(0.34, 0.45, 0.22, 10), stem, 0, 0.11);
    for (let k = 0; k < 3; k++) add(g, new THREE.ConeGeometry(0.13, 0.55, 4), leaf, Math.cos(k * 2.1) * 0.25, 0.4, Math.sin(k * 2.1) * 0.25).rotation.set(Math.sin(k * 2.1) * 0.7, 0, -Math.cos(k * 2.1) * 0.7);
    const c = palette[i % palette.length];
    const gem = add(g, new THREE.OctahedronGeometry(0.24), std(c, { emissive: c, emissiveIntensity: 0.6, flatShading: true }), 0, 0.85);
    const s = new THREE.Sprite(glow); s.scale.setScalar(1.3); s.position.y = 0.85; g.add(s);
    animated.push(t => { gem.rotation.y = t + i; gem.position.y = 0.88 + Math.sin(t * 2 + i) * 0.1; });
  });
  mineSpots.slice(0, Math.min(mineSpots.length, counts.mine)).forEach(([x, y, z], i) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = Math.atan2(-x, -z); group.add(g);
    add(g, new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), std(0x8c8298, { flatShading: true }));
    add(g, new THREE.CircleGeometry(0.42, 16, 0, Math.PI), std(0x1c1628), 0, 0.02, 1.0);
    add(g, new THREE.TorusGeometry(0.46, 0.08, 6, 16, Math.PI), std(0x9a6a40), 0, 0.02, 1.01);
    const wheel = add(g, new THREE.TorusGeometry(0.35, 0.06, 6, 14), std(0xd8b060, { metalness: 0.7 }), 0, 1.35);
    for (let k = 0; k < 4; k++) {
      const c = palette[(i + k) % palette.length];
      add(g, new THREE.OctahedronGeometry(0.2), std(c, { emissive: c, emissiveIntensity: 0.5, flatShading: true }), Math.cos(k * 1.7 + 1) * 0.85, 0.55, Math.sin(k * 1.7 + 1) * 0.6 - 0.2).scale.y = 1.9;
    }
    animated.push(t => { wheel.rotation.z = t * 1.4; });
  });
  return { group, update: t => { for (const f of animated) f(t); } };
}
