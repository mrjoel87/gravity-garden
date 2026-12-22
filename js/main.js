import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { MarbleBody, RADIUS } from './physics.js';
import { Input } from './input.js';
import { buildWorld, THEMES } from './worlds.js';
import { buildSky } from './scenery.js';
import { MarbleView, Particles, CrystalField, emitTrail, jumpBurst, landBurst, collectBurst } from './marble.js';
import { Circuit, buildGenerators } from './circuits.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';
import * as eco from './economy.js';

const QUALITY = {
  low:    { dpr: 1,    shadow: 0,    bloom: false },
  medium: { dpr: 1.5,  shadow: 1024, bloom: false },
  high:   { dpr: 2,    shadow: 2048, bloom: true },
};
const STEP = 1 / 120;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Game {
  constructor(canvas) {
    this.save = eco.loadSave();
    this.offline = eco.offlineEarnings(this.save);
    this.input = new Input(this.save.settings);
    this.audio = new Audio(this.save.settings);
    this.body = new MarbleBody();
    this.view = new MarbleView();
    this.particles = new Particles();

    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.3, 900);
    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.45;

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x445544, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -24; sc.right = sc.top = 24; sc.near = 1; sc.far = 110;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04; this.sun.shadow.radius = 3;
    this.scene.add(this.hemi, this.sun, this.sun.target, this.view.group, this.view.blob, this.particles.points);

    this.camYaw = 0; this.camPos = V(0, 5, 10); this.camLook = V(); this.shake = 0;
    this.time = 0; this.acc = 0; this.paused = true; this.fade = 0; this.saveTimer = 0; this.blobTimer = 0; this.incomeCarry = 0;
    this.input.onJump = (s, source) => this.jump(s, source);

    this.ui = new UI(this);
    this.view.setSkin(this.save.cosmetics.skin);
    this.loadWorld(this.save.worlds[this.save.world] ? this.save.world : 'sky');
    this.applyQuality();
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => this.visibility());
    addEventListener('pagehide', () => this.persist());
    this.last = performance.now();
    requestAnimationFrame(t => this.frame(t));
  }

  // ---------- world management ----------

  disposeObject(obj) {
    obj.traverse(o => {
      o.geometry?.dispose();
      for (const m of [].concat(o.material || [])) m.dispose();
    });
    this.scene.remove(obj);
  }

  loadWorld(id, keepPosition = false) {
    if (this.world) {
      for (const o of [this.world.group, this.field.group, this.skyDome, this.gens.group, this.circuit?.group]) if (o) this.disposeObject(o);
    }
    this.save.world = id;
    const theme = this.theme = THEMES[id];
    const w = this.world = buildWorld(id, this.save, THREE);
    w.finish();
    this.field = new CrystalField(w.crystals, theme.crystal);
    this.skyDome = buildSky(theme);
    this.scene.add(w.group, this.field.group, this.skyDome);
    this.scene.fog = new THREE.Fog(...theme.fog);
    this.hemi.color.set(theme.hemi[0]); this.hemi.groundColor.set(theme.hemi[1]); this.hemi.intensity = theme.hemi[2];
    this.sun.color.set(theme.sunColor); this.sun.intensity = theme.sunLight;
    this.sunOffset = V(...theme.sunDir).normalize();
    if (this.sunOffset.y < 0.45) this.sunOffset.set(0.3, 0.8, 0.4).normalize();   // keep shadows tidy at sunset
    this.sunOffset.multiplyScalar(45);
    this.renderer.toneMappingExposure = theme.exposure;
    if (this.bloom) this.bloom.strength = theme.bloom;
    this.circuit = null; this.gens = null;
    this.buildIdle();
    this.audio.setWorld(id);
    this.particles.clear();
    this.activeCourse = null;
    this.lift = false;

    const cp = w.checkpoints.find(c => c.id === this.save.checkpoints[id]) || w.checkpoints[0];
    this.checkpoint = cp;
    this.markCheckpoint(cp);
    if (!keepPosition) {
      this.body.reset(cp.pos);
      this.camYaw = 0;
      this.snapCamera();
    }
    this.ui.world(theme.name);
  }

  /** (Re)build the generators and circuit after a purchase. */
  buildIdle() {
    const id = this.save.world, g = eco.gen(this.save, id), w = this.world;
    if (this.gens) this.disposeObject(this.gens.group);
    if (this.circuit) this.disposeObject(this.circuit.group);
    this.gens = buildGenerators(w.genSpots, w.mineSpots, g, this.theme.crystal);
    this.scene.add(this.gens.group);
    this.circuit = null;
    if (g.circuit > 0) {
      this.circuit = new Circuit(w.circuitAt, g.circuit, g.marbles, this.theme.circuit, p => {
        if (p.distanceTo(this.camera.position) < 60) this.particles.burst(p, 5, 0x9af8ff, 2, 0.5, 0.22, 3);
      });
      this.scene.add(this.circuit.group);
    }
  }

  travel(id) {
    this.fade = 1;
    this.loadWorld(id);
    this.persist();
  }

  markCheckpoint(cp) {
    for (const c of this.world.checkpoints) c.mat.color.set(c === cp ? c.on : 0x9fb4d0);
  }

  respawn() {
    const c = this.activeCourse;
    const p = c && c.next > 0 ? c.rings[c.next - 1].clone() : this.checkpoint.pos;
    this.fade = 1;
    this.body.reset(p);
    this.snapCamera();
    this.audio.click();
  }

  // ---------- actions ----------

  jump(strength, source) {
    if (this.paused) return;
    const s = eco.stats(this.save);
    // gravity zones and low-gravity worlds make the same push carry further
    this.body.requestJump(THREE.MathUtils.lerp(s.jumpMin, s.jumpMax, strength) / Math.sqrt(this.env?.gravityScale || 1));
    this.lastStrength = strength;
    this.lastSource = source;
  }

  haptic(pattern) { if (this.save.settings.haptics && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(pattern); }

  persist() { eco.writeSave(this.save, localStorage, this.hiddenAt || Date.now()); }

  visibility() {
    if (document.hidden) { this.hiddenAt = Date.now(); this.persist(); this.audio.suspend(); }
    else {
      this.audio.resume();
      this.last = performance.now();
      if (this.hiddenAt) {
        this.save.lastActive = this.hiddenAt;
        const off = eco.offlineEarnings(this.save);
        eco.earn(this.save, off.amount);
        if (off.away > 90 && off.amount > 0) { if (!this.paused) this.ui.open('menu'); this.ui.showOffline(off); }
        this.hiddenAt = 0;
        this.persist();
      }
      this.input.gravity = null;
      if (this.ui.wake) navigator.wakeLock?.request('screen').then(w => { this.ui.wake = w; }).catch(() => {});
      this.input.flick.reset();
    }
  }

  applyQuality() {
    const q = this.q = QUALITY[this.save.settings.quality] || QUALITY.medium;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.dpr));
    this.renderer.shadowMap.enabled = q.shadow > 0;
    this.sun.castShadow = q.shadow > 0;
    if (q.shadow && this.sun.shadow.mapSize.x !== q.shadow) {
      this.sun.shadow.mapSize.set(q.shadow, q.shadow);
      this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
    }
    this.scene.traverse(o => { for (const m of [].concat(o.material || [])) m.needsUpdate = true; });
    this.composer?.dispose(); this.composer = null; this.bloom = null;
    if (q.bloom) {
      const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), this.theme.bloom, 0.45, 0.86);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
    this.resize();
  }

  resize() {
    const w = innerWidth || 1, h = innerHeight || 1;
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 72 : 56;
    this.camera.updateProjectionMatrix();
    this.particles.mat.uniforms.scale.value = h * this.renderer.getPixelRatio() / (2 * Math.tan(this.camera.fov * Math.PI / 360));
  }

  // ---------- simulation ----------

  environment(p) {
    const env = this.env || (this.env = { gravityScale: 1, zoneForce: V(), inZone: false });
    env.gravityScale = this.theme.gravity; env.zoneForce.set(0, 0, 0); env.inZone = false;
    for (const z of this.world.zones) {
      if (p.y > z.y - 0.5 && p.y < z.y + z.height && Math.hypot(p.x - z.x, p.z - z.z) < z.radius) {
        env.gravityScale *= z.scale; env.zoneForce.y += z.lift; env.inZone = true;
      }
    }
    return env;
  }

  physicsStep(dt, move) {
    const b = this.body, w = this.world, stats = eco.stats(this.save);
    w.col.update(dt);
    const env = this.environment(b.pos);
    b.step(dt, w.col, move, stats, env);
    if (env.inZone && b.vel.y > 9) b.vel.y = 9;

    for (const pad of w.pads) {
      pad.cool -= dt;
      if (pad.cool <= 0 && Math.hypot(b.pos.x - pad.pos.x, b.pos.z - pad.pos.z) < pad.radius && Math.abs(b.pos.y - pad.pos.y) < 0.7) {
        pad.cool = 1;
        b.pos.copy(pad.pos);
        b.launch(pad.velocity);
        this.audio.whoosh(); this.haptic(30);
        this.particles.burst(pad.pos, 26, this.theme.accent2, 6, 0.8, 0.4, 2);
      }
    }
    for (const z of w.boosts) {
      z.cool -= dt;
      if (z.cool <= 0 && b.pos.distanceTo(z.pos) < z.radius) {
        z.cool = 0.6;
        const along = b.vel.dot(z.dir);
        b.vel.addScaledVector(z.dir, Math.max(0, z.power - along));
        this.audio.whoosh(); this.haptic(15);
        this.particles.burst(b.pos, 14, this.theme.accent, 4, 0.5, 0.35, 0);
      }
    }
  }

  gameplay(dt) {
    const b = this.body, w = this.world, c = this.save.cosmetics;

    for (const e of b.events) {
      if (e.type === 'jump') {
        this.save.jumps++;
        this.audio.jump(this.lastStrength);
        this.haptic(12 + Math.round((this.lastStrength || 0) * 20));
        jumpBurst(this.particles, c.jump, b.pos.clone().setY(b.pos.y - 0.4));
      } else if (e.type === 'impact') {
        this.audio.impact(e.speed, e.surface.sound);
        if (e.landing && e.speed > 5) {
          const k = Math.min(1, (e.speed - 5) / 14);
          landBurst(this.particles, c.land, b.pos.clone().setY(b.pos.y - 0.4), k);
          this.haptic(8 + Math.round(k * 30));
          this.shake = Math.max(this.shake, k * 0.12);
        }
      } else if (e.type === 'spring') { this.audio.jump(1); this.haptic(25); }
    }
    b.events.length = 0;

    for (const cp of w.checkpoints) {
      if (cp !== this.checkpoint && b.grounded && cp.pos.distanceTo(b.pos) < 2.4) {
        this.checkpoint = cp; this.save.checkpoints[w.id] = cp.id;
        this.markCheckpoint(cp);
        this.audio.checkpoint();
        this.particles.burst(cp.pos, 24, cp.on, 4, 0.9, 0.3, 1);
        this.persist();
      }
    }

    for (let i = w.secrets.length - 1; i >= 0; i--) {
      const s = w.secrets[i];
      if (b.pos.distanceTo(s.pos) < 1.5) {
        this.save.secrets[s.id] = true;
        s.mesh.visible = false; w.secrets.splice(i, 1);
        const reward = Math.round(Math.max(150 * (1 + Object.keys(this.save.worlds).length), eco.incomePerMinute(this.save) * 4));
        eco.earn(this.save, reward);
        this.audio.secret(); this.haptic([20, 40, 40]);
        this.particles.burst(s.pos, 60, [0xffd86b, 0xffffff], 9, 1.4, 0.35, 5);
        this.ui.toast(`Secret found · ${s.name}`, `+${eco.format(reward)} crystals`);
        this.persist();
      }
    }

    for (const s of w.switches) {
      if (b.pos.distanceTo(s.pos) < 1.4) {
        this.save.owned[s.id] = true;
        this.audio.secret(); this.haptic([15, 30, 15]);
        this.ui.toast('Shortcut opened', s.label);
        this.persist();
        this.loadWorld(w.id, true);
        return;
      }
    }

    for (const course of w.courses) {
      const i = course.next;
      const start = course.rings[0];
      if (b.pos.distanceTo(start) < 1.8 && this.activeCourse !== course) {
        this.resetCourse(this.activeCourse);
        this.activeCourse = course; course.next = 1;
        this.ringStyle(course);
        this.audio.checkpoint();
        this.ui.toast(course.name, 'Follow the bright rings · no timer');
      } else if (this.activeCourse === course && i > 0 && b.pos.distanceTo(course.rings[i]) < 2.3) {
        course.next++;
        this.audio.crystal(false);
        this.particles.burst(course.rings[i], 20, 0xffffff, 5, 0.7, 0.3, 1);
        if (course.next >= course.rings.length) {
          const first = !this.save.courses[course.id];
          this.save.courses[course.id] = (this.save.courses[course.id] || 0) + 1;
          const reward = Math.round(Math.max(course.reward * (first ? 1 : 0.35), eco.incomePerMinute(this.save) * (first ? 3 : 1)));
          eco.earn(this.save, reward);
          this.audio.secret(); this.haptic([20, 40, 20]);
          this.ui.toast(`${course.name} complete`, `+${eco.format(reward)} crystals`);
          this.resetCourse(course); this.activeCourse = null;
          this.persist();
        } else this.ringStyle(course);
      }
    }

    if (b.pos.y < w.killY) this.respawn();

    const speed = Math.hypot(b.vel.x, b.vel.z);
    if (c.trail !== 'none' && speed > 2.5) {
      this.trailAcc = (this.trailAcc || 0) + dt * Math.min(60, speed * 5);
      while (this.trailAcc > 1) { this.trailAcc--; emitTrail(this.particles, c.trail, b.pos, this.time); }
    }
    if (b.grounded && speed > 7 && Math.random() < dt * speed)
      this.particles.emit(b.pos.clone().setY(b.pos.y - 0.42), V((Math.random() - .5) * 2, 1, (Math.random() - .5) * 2), this.theme.top === 0x7bcf55 ? 0xbdf09a : 0xffffff, 0.4, 0.16, 5);
  }

  ringStyle(course) {
    course.meshes.forEach((m, i) => {
      m.visible = i >= course.next || i === 0;
      m.material.opacity = i === course.next ? 0.95 : i === 0 ? 0.6 : 0.28;
      m.scale.setScalar(i === course.next ? 1.12 : 1);
    });
  }
  resetCourse(course) {
    if (!course) return;
    course.next = 0;
    course.meshes.forEach((m, i) => { m.visible = true; m.scale.setScalar(1); m.material.opacity = i === 0 ? 0.95 : 0.28; });
  }

  // ---------- camera ----------

  snapCamera() {
    const p = this.body.pos;
    this.camPos.set(p.x + Math.sin(this.camYaw) * 7.6, p.y + 3.8, p.z + Math.cos(this.camYaw) * 7.6);
    this.camLook.set(p.x, p.y + 0.6, p.z);
    this.focusY = p.y;
  }

  updateCamera(dt) {
    const b = this.body, v = b.vel;
    this.camYaw -= this.input.lookDelta; this.input.lookDelta = 0;
    if (this.input.keys.has('KeyQ')) this.camYaw += dt * 2;
    if (this.input.keys.has('KeyE')) this.camYaw -= dt * 2;
    const speed = Math.hypot(v.x, v.z);
    if (this.save.settings.cameraFollow && speed > 1.5 && !this.paused) {
      const target = Math.atan2(-v.x, -v.z);
      let diff = Math.atan2(Math.sin(target - this.camYaw), Math.cos(target - this.camYaw));
      // never swing round when the marble is braking or reversing
      if (Math.abs(diff) < 2.1) {
        const rate = (b.ballistic ? 3 : 1.35) * Math.min(1, speed / 8);
        this.camYaw += diff * Math.min(1, rate * dt);
      }
    }
    // follow height lazily during hops so jumps read on screen
    const rate = b.grounded ? 7 : Math.abs(b.pos.y - this.focusY) > 3.5 ? 6 : 1.8;
    this.focusY = (this.focusY ?? b.pos.y) + (b.pos.y - (this.focusY ?? b.pos.y)) * Math.min(1, rate * dt);
    const portrait = this.camera.aspect < 1;
    const dist = (portrait ? 9 : 7.6) + Math.min(1.6, speed * 0.08);
    const want = _a.set(b.pos.x + Math.sin(this.camYaw) * dist, this.focusY + (portrait ? 4.6 : 3.7), b.pos.z + Math.cos(this.camYaw) * dist);
    this.camPos.lerp(want, 1 - Math.exp(-7 * dt));
    this.camLook.lerp(_b.set(b.pos.x - Math.sin(this.camYaw) * 1.6, this.focusY + 0.55, b.pos.z - Math.cos(this.camYaw) * 1.6), 1 - Math.exp(-11 * dt));
    this.camera.position.copy(this.camPos);
    if (this.shake > 0.001) { this.camera.position.y += Math.sin(this.time * 60) * this.shake; this.shake *= Math.exp(-9 * dt); }
    this.camera.lookAt(this.camLook);
  }

  // ---------- main loop ----------

  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    let dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    // cap at 60 fps to save battery on 120 Hz screens; menus render at 30
    if (now - this.last < (this.paused ? 31 : 15)) return;
    this.last = now;
    this.tick(dt);
    this.render();
  }

  tick(dt) {
    this.time += dt;
    // passive income accrues in menus too
    this.incomeCarry += eco.incomePerMinute(this.save) / 60 * dt;
    if (this.incomeCarry >= 1) { const n = Math.floor(this.incomeCarry); this.incomeCarry -= n; eco.earn(this.save, n); }

    const b = this.body;
    if (!this.paused) {
      const tilt = this.input.read();
      const s = Math.sin(this.camYaw), c = Math.cos(this.camYaw);
      const move = { x: tilt.x * c - tilt.y * s, z: -tilt.x * s - tilt.y * c };
      this.acc = Math.min(this.acc + dt, 0.1);
      while (this.acc >= STEP) { this.physicsStep(STEP, move); this.acc -= STEP; }
      this.gameplay(dt);
      const value = () => eco.stats(this.save).magnet;
      this.field.update(this.time, dt, b.pos, value(), cr => {
        const n = eco.crystalValue(this.save, cr.big);
        eco.earn(this.save, n);
        this.audio.crystal(cr.big);
        this.haptic(cr.big ? 30 : 6);
        collectBurst(this.particles, this.save.cosmetics.collect, cr.pos, cr.color);
        this.ui.gain(n);
      });
    } else {
      this.world.col.update(dt);
      this.field.update(this.time, dt, _far, 0, () => {});
    }

    for (const f of this.world.animators) f(this.time);
    this.gens.update(this.time);
    this.circuit?.update(this.time, dt);
    this.view.update(this.paused ? 0 : dt, b.pos, b.vel, b.normal, b.grounded);
    this.particles.update(dt);
    this.updateCamera(dt);
    this.skyDome.userData.update(this.time, this.camera.position);

    // contact shadow under the marble
    this.blobTimer -= dt;
    if (this.blobTimer <= 0 || !b.grounded) { this.groundY = this.world.col.groundHeight(b.pos.x, b.pos.z, b.pos.y); this.blobTimer = 0.05; }
    const h = this.groundY === null ? 99 : b.pos.y - RADIUS - this.groundY;
    this.view.blob.visible = h < 9;
    if (h < 9) {
      this.view.blob.position.set(b.pos.x, this.groundY + 0.03, b.pos.z);
      this.view.blob.material.opacity = (this.q.shadow ? 0.28 : 0.45) * (1 - Math.min(1, Math.max(0, h) / 9));
      this.view.blob.scale.setScalar(1 - Math.min(0.5, h / 14));
    }
    // shadow frustum follows the marble, snapped to reduce shimmer
    this.sun.target.position.set(Math.round(b.pos.x), Math.round(b.pos.y), Math.round(b.pos.z));
    this.sun.position.copy(this.sun.target.position).add(this.sunOffset);

    if (!this.paused) {
      let water = 0;
      for (const f of this.world.falls) water = Math.max(water, 1 - f.distanceTo(b.pos) / 18);
      this.audio.update(b.vel.length(), b.grounded, b.surface.sound, water);
    } else this.audio.update(0, false, 'grass', 0);

    this.fade = Math.max(0, this.fade - dt * 1.8);
    this.ui.tick(dt);
    this.saveTimer += dt;
    if (this.saveTimer > 3 && !document.hidden) { this.saveTimer = 0; this.persist(); }
  }

  render() { if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); }
}
const _a = V(), _b = V(), _far = V(0, -9999, 0);

try {
  window.game = new Game(document.getElementById('view'));
} catch (e) {
  console.error(e);
  document.getElementById('boot').textContent = 'Gravity Garden could not start: ' + e.message;
}
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname))
  navigator.serviceWorker.register('./sw.js').catch(() => {});
