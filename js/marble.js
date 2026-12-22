// Marble skins, the pooled particle system, trails and crystal rendering.
import * as THREE from 'three';
import { canvasTexture, dotTexture, rng } from './kit.js';
import { RADIUS } from './physics.js';
import { CONFIG } from './economy.js';

function swirl(colors, bands = 26, seed = 3) {
  const r = rng(seed);
  return canvasTexture(256, (g, s) => {
    g.fillStyle = colors[0]; g.fillRect(0, 0, s, s);
    for (let i = 0; i < bands; i++) {
      g.strokeStyle = colors[1 + (i % (colors.length - 1))];
      g.lineWidth = 3 + r() * 16; g.globalAlpha = 0.35 + r() * 0.5;
      const y = r() * s, amp = 10 + r() * 36, ph = r() * 6.28;
      g.beginPath();
      for (let x = 0; x <= s; x += 8) g.lineTo(x, y + Math.sin(x / s * Math.PI * 2 + ph) * amp);
      g.stroke();
    }
    g.globalAlpha = 1;
  });
}

export function makeSkin(id) {
  const P = o => new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.3, ...o });
  switch (id) {
    case 'clear': return P({ color: 0xeaf8ff, transparent: true, opacity: 0.42, roughness: 0.02, metalness: 0.3, envMapIntensity: 2.4, core: 0xbfe8ff });
    case 'chrome': return P({ color: 0xffffff, metalness: 1, roughness: 0.04 });
    case 'obsidian': return P({ map: swirl(['#08070d', '#1c1430', '#35234f'], 16, 9), metalness: 0.35, roughness: 0.1 });
    case 'gold': return P({ color: 0xffc247, metalness: 1, roughness: 0.14, map: swirl(['#ffd36b', '#ffefb0', '#e09a20'], 20, 5) });
    case 'ocean': return P({ map: swirl(['#0d8f8a', '#7ff0d8', '#0a5f86', '#e8fff8'], 24, 11), transparent: true, opacity: 0.9, roughness: 0.16, metalness: 0.15 });
    case 'galaxy': {
      const t = canvasTexture(256, (g, s) => {
        g.fillStyle = '#0a0628'; g.fillRect(0, 0, s, s);
        const r = rng(21);
        for (let i = 0; i < 40; i++) {
          const x = r() * s, y = r() * s, rad = 14 + r() * 44, gr = g.createRadialGradient(x, y, 0, x, y, rad);
          gr.addColorStop(0, ['rgba(170,60,220,.6)', 'rgba(40,150,220,.5)', 'rgba(230,80,150,.45)'][i % 3]); gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = gr; g.fillRect(0, 0, s, s);
        }
        g.fillStyle = '#fff';
        for (let i = 0; i < 380; i++) g.fillRect(r() * s, r() * s, r() < .06 ? 3 : 1, 1 + r());
      });
      return P({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.55, roughness: 0.1 });
    }
    case 'pearl': return P({ color: 0xfff4ec, roughness: 0.28, metalness: 0.25, iridescence: 1, iridescenceIOR: 1.6, sheen: 1, sheenColor: new THREE.Color(0xffc8e0) });
    case 'lava': {
      const t = swirl(['#160503', '#ff5a00', '#ffb300', '#5a0f02'], 22, 17);
      return P({ map: t, emissive: 0xff6a20, emissiveMap: t, emissiveIntensity: 0.9, roughness: 0.4 });
    }
    case 'stripes': {
      const t = canvasTexture(256, (g, s) => {
        ['#f7f1e3', '#e4572e', '#f7f1e3', '#f3a712', '#f7f1e3', '#2e86ab', '#f7f1e3', '#33202a'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * s / 8, 0, s / 8 + 1, s); });
      });
      return P({ map: t, roughness: 0.18 });
    }
    default: return P({ map: swirl(['#1668d8', '#8fd6ff', '#0b3f9e', '#ffffff'], 18, 4), transparent: true, opacity: 0.93, roughness: 0.04, metalness: 0.28, envMapIntensity: 1.8 });
  }
}

export class MarbleView {
  constructor() {
    this.group = new THREE.Group();
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 48, 32));
    this.ball.castShadow = true;
    this.core = new THREE.Mesh(new THREE.TorusKnotGeometry(RADIUS * 0.3, RADIUS * 0.09, 64, 8), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, toneMapped: false }));
    this.core.visible = false;
    this.group.add(this.ball, this.core);
    // soft contact shadow keeps jumps readable even on low graphics
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: dotTexture(), color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2;
  }
  setSkin(id) {
    this.ball.material?.map?.dispose();
    this.ball.material?.dispose?.();
    const m = makeSkin(id);
    this.ball.material = m;
    this.core.visible = id === 'clear';
  }
  update(dt, pos, vel, normal, grounded) {
    this.group.position.copy(pos);
    const axis = _v.crossVectors(grounded ? normal : _up, vel);
    const w = axis.length() / RADIUS;
    if (w > 0.01) {
      _q.setFromAxisAngle(axis.normalize(), w * dt * (grounded ? 1 : 0.6));
      this.ball.quaternion.premultiply(_q); this.core.quaternion.premultiply(_q);
    }
  }
}
const _v = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion();

/** One draw call, fixed pool. */
export class Particles {
  constructor(max = 900) {
    this.max = max; this.head = 0;
    this.p = new Float32Array(max * 3); this.c = new Float32Array(max * 3); this.a = new Float32Array(max); this.s = new Float32Array(max);
    this.items = Array.from({ length: max }, () => ({ life: 0, max: 1, v: new THREE.Vector3(), g: 0, size: 0 }));
    const geo = this.geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.c, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.a, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.s, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { map: { value: dotTexture() }, scale: { value: 500 } },
      vertexShader: 'attribute float size, alpha; attribute vec3 color; varying vec3 vc; varying float va; uniform float scale; void main(){ vc=color; va=alpha; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=size*scale/-mv.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vc; varying float va; void main(){ float a=texture2D(map,gl_PointCoord).a*va; if(a<0.01) discard; gl_FragColor=vec4(vc,a);\n#include <colorspace_fragment>\n}',
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
  }
  emit(pos, vel, color, life, size, gravity = 0) {
    const i = this.head; this.head = (this.head + 1) % this.max;
    const it = this.items[i];
    it.life = it.max = life; it.v.copy(vel); it.g = gravity; it.size = size;
    this.p.set([pos.x, pos.y, pos.z], i * 3);
    _c.set(color); this.c.set([_c.r, _c.g, _c.b], i * 3);
  }
  burst(pos, n, color, speed, life, size, gravity = 6, flat = false) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283, y = flat ? Math.random() * 0.15 : Math.random() * 2 - 0.6;
      const v = _d.set(Math.cos(a), y, Math.sin(a)).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.6));
      this.emit(pos, v, Array.isArray(color) ? color[k % color.length] : color, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.7), gravity);
    }
  }
  clear() { for (const it of this.items) it.life = 0; this.a.fill(0); this.s.fill(0); }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      const it = this.items[i];
      if (it.life <= 0) { this.a[i] = 0; this.s[i] = 0; continue; }
      it.life -= dt; it.v.y -= it.g * dt; it.v.multiplyScalar(1 - 1.4 * dt);
      this.p[i * 3] += it.v.x * dt; this.p[i * 3 + 1] += it.v.y * dt; this.p[i * 3 + 2] += it.v.z * dt;
      const f = Math.max(0, it.life / it.max);
      this.a[i] = f; this.s[i] = it.size * (0.4 + 0.6 * f);
    }
    for (const k of ['position', 'color', 'alpha', 'size']) this.geo.attributes[k].needsUpdate = true;
  }
}
const _c = new THREE.Color(), _d = new THREE.Vector3();

const RAINBOW = [0xff5d73, 0xffa94d, 0xffe14d, 0x6dff8a, 0x55c8ff, 0xa78bff];
export function emitTrail(particles, id, pos, t) {
  const at = _d2.copy(pos); at.x += (Math.random() - .5) * .25; at.z += (Math.random() - .5) * .25; at.y -= 0.15;
  const still = _z;
  if (id === 'mist') particles.emit(at, still, 0xffffff, 0.55, 0.42);
  else if (id === 'petals') particles.emit(at, _v2.set((Math.random() - .5), .4, (Math.random() - .5)), Math.random() < .5 ? 0xff9ac4 : 0xffd0e4, 1.1, 0.24, 1.6);
  else if (id === 'sparks') particles.emit(at, _v2.set((Math.random() - .5) * 2, Math.random(), (Math.random() - .5) * 2), Math.random() < .5 ? 0xffef9a : 0x9adfff, 0.6, 0.2);
  else if (id === 'rainbow') particles.emit(pos, still, RAINBOW[Math.floor(t * 9) % 6], 0.8, 0.5);
}
const _d2 = new THREE.Vector3(), _z = new THREE.Vector3(), _v2 = new THREE.Vector3();

export function jumpBurst(p, id, pos) {
  if (id === 'stars') p.burst(pos, 26, [0xffef9a, 0xffffff, 0x9adfff], 5, 0.8, 0.32, 3);
  else if (id === 'petals') p.burst(pos, 30, [0xff9ac4, 0xffd0e4, 0xffffff], 4, 1.3, 0.3, 4);
  else p.burst(pos, 12, 0xffffff, 3, 0.45, 0.45, 1, true);
}
export function landBurst(p, id, pos, strength) {
  const n = Math.round(10 + strength * 22);
  if (id === 'ripple') for (let i = 0; i < 36; i++) { const a = i / 36 * 6.283; p.emit(pos, _v2.set(Math.cos(a) * 7, 0, Math.sin(a) * 7), 0x9af2ff, 0.55, 0.3); }
  else if (id === 'confetti') p.burst(pos, n + 14, RAINBOW, 6, 1.2, 0.24, 9);
  else p.burst(pos, n, 0xf4ecd8, 2 + strength * 3, 0.5, 0.45, 1, true);
}
export function collectBurst(p, id, pos, color) {
  if (id === 'bubbles') p.burst(pos, 14, [color, 0xffffff], 2.2, 1.1, 0.36, -3);
  else if (id === 'fireworks') p.burst(pos, 36, [color, 0xffffff, 0xffe14d], 8, 0.9, 0.22, 7);
  else p.burst(pos, 14, [color, 0xffffff], 4.5, 0.55, 0.26, 5);
}

/** All crystals in a world as one instanced mesh plus a glow sprite cloud. */
export class CrystalField {
  constructor(list, palette) {
    this.list = list;
    const n = Math.max(1, list.length);
    const geo = new THREE.OctahedronGeometry(0.27).scale(0.85, 1.35, 0.85);
    const mat = new THREE.MeshPhysicalMaterial({ roughness: 0.08, metalness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.22, flatShading: true, envMapIntensity: 2 });
    mat.onBeforeCompile = s => {
      s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb * 2.0;');
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.glowPos = new Float32Array(n * 3);
    const gc = new Float32Array(n * 3);
    list.forEach((c, i) => {
      c.color = c.big ? 0xffd34d : palette[Math.floor(c.hue * palette.length)];
      _c.set(c.color); this.mesh.setColorAt(i, _c); gc.set([_c.r, _c.g, _c.b], i * 3);
    });
    const gg = this.gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(this.glowPos, 3));
    gg.setAttribute('color', new THREE.BufferAttribute(gc, 3));
    this.glow = new THREE.Points(gg, new THREE.PointsMaterial({ map: dotTexture(), size: 1.25, vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false }));
    this.glow.frustumCulled = false;
    this.group = new THREE.Group(); this.group.add(this.mesh, this.glow);
    if (!list.length) this.group.visible = false;
  }

  /** Spins, magnetises and collects. Calls onCollect(crystal) for each pickup. */
  update(time, dt, marble, magnet, onCollect) {
    for (let i = 0; i < this.list.length; i++) {
      const c = this.list[i];
      let s = c.big ? 2 : 1;
      if (c.t > 0) {
        c.t -= dt;
        if (c.t <= 0) c.pos.copy(c.home);
        s = 0;
      } else {
        const d = c.pos.distanceTo(marble);
        if (d < RADIUS + 0.35 * s) { c.t = CONFIG.crystalRespawn * (c.big ? 4 : 1); s = 0; onCollect(c); }
        else if (d < magnet) c.pos.lerp(marble, Math.min(1, dt * (4 + (magnet - d) * 7)));
      }
      _o.position.set(c.pos.x, c.pos.y + Math.sin(time * 2.2 + c.phase) * 0.11, c.pos.z);
      _o.rotation.set(0, time * 1.6 + c.phase, 0);
      _o.scale.setScalar(s);
      _o.updateMatrix();
      this.mesh.setMatrixAt(i, _o.matrix);
      this.glowPos.set([_o.position.x, s ? _o.position.y : -9999, _o.position.z], i * 3);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.gg.attributes.position.needsUpdate = true;
  }
}
const _o = new THREE.Object3D();
