// Decorative props and skies. Nothing here collides unless stated.
import * as THREE from 'three';
import { canvasTexture, dotTexture, mergeGeometries, V } from './kit.js';
import { Collider } from './physics.js';

const paint = (geo, color) => {
  const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo.index ? geo.toNonIndexed() : geo;
};
const vc = kit => kit.std(0xffffff, { vertexColors: true, roughness: 0.85 });
const sway = (mat) => {
  if (mat.userData.sway) return mat;
  mat.userData.sway = { value: 0 };
  mat.onBeforeCompile = s => {
    s.uniforms.uTime = mat.userData.sway;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
       float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5;
       transformed.x += sin(uTime * 1.6 + ph) * 0.06 * max(position.y, 0.0);
       #endif`);
  };
  return mat;
};
function swayMat(kit, key, params) {
  let m = kit.mats.get(key);
  if (!m) { kit.mats.set(key, m = sway(new THREE.MeshStandardMaterial(params))); kit.animators.push(t => { m.userData.sway.value = t; }); }
  return m;
}

function trunkPillar(kit, x, y, z, r) {
  const col = new Collider('wood'), S = 8;
  const p = (i, h) => V(x + Math.cos(i / S * Math.PI * 2) * r, y + h, z + Math.sin(i / S * Math.PI * 2) * r);
  for (let i = 0; i < S; i++) col.quad(p(i, 0), p(i + 1, 0), p(i + 1, 2.2), p(i, 2.2));
  kit.col.add(col);
}

export const props = {
  tree(kit, x, y, z, s = 1, leaf = 0x63c24a) {
    kit.place('tree' + leaf, () => {
      const parts = [paint(new THREE.CylinderGeometry(0.14, 0.26, 1.5, 7).translate(0, 0.75, 0), 0x8a5a36)];
      const base = new THREE.Color(leaf);
      for (const [px, py, pz, r, l] of [[0, 2.1, 0, 0.95, 0], [0.6, 1.75, 0.2, 0.6, -0.05], [-0.55, 1.85, -0.25, 0.65, 0.04], [0.05, 2.75, 0.05, 0.6, 0.08]])
        parts.push(paint(new THREE.IcosahedronGeometry(r, 1).translate(px, py, pz), base.clone().offsetHSL(0, 0, l)));
      return [mergeGeometries(parts), swayMat(kit, 'treeMat', { vertexColors: true, roughness: 0.9, flatShading: true }), true];
    }, x, y, z, s, kit.r() * 6.28);
    trunkPillar(kit, x, y, z, 0.28 * s);
  },
  pine(kit, x, y, z, s = 1, leaf = 0x2f8f6b) {
    kit.place('pine' + leaf, () => {
      const parts = [paint(new THREE.CylinderGeometry(0.12, 0.2, 0.8, 7).translate(0, 0.4, 0), 0x7a4e30)];
      for (let i = 0; i < 3; i++) parts.push(paint(new THREE.ConeGeometry(1 - i * 0.24, 1.2, 9).translate(0, 1.1 + i * 0.62, 0), new THREE.Color(leaf).offsetHSL(0, 0, i * 0.05)));
      return [mergeGeometries(parts), swayMat(kit, 'pineMat', { vertexColors: true, roughness: 0.9, flatShading: true }), true];
    }, x, y, z, s, kit.r() * 6.28);
    trunkPillar(kit, x, y, z, 0.25 * s);
  },
  bamboo(kit, x, y, z, s = 1) {
    for (let i = 0; i < 7; i++) {
      const bx = x + (kit.r() - 0.5) * 1.6, bz = z + (kit.r() - 0.5) * 1.6;
      kit.place('bamboo', () => {
        const parts = [paint(new THREE.CylinderGeometry(0.07, 0.09, 4, 6).translate(0, 2, 0), 0x7fae45)];
        for (let k = 1; k < 5; k++) parts.push(paint(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 6).translate(0, k * 0.85, 0), 0x5d8432));
        for (let k = 0; k < 6; k++) parts.push(paint(new THREE.ConeGeometry(0.09, 0.8, 4).rotateZ(1.9 + k).translate(Math.cos(k * 2) * 0.3, 2.6 + k * 0.25, Math.sin(k * 2) * 0.3), 0x93c656));
        return [mergeGeometries(parts), swayMat(kit, 'bambooMat', { vertexColors: true, roughness: 0.7 }), true];
      }, bx, y, bz, s * (0.7 + kit.r() * 0.5), kit.r() * 6);
    }
  },
  grass(kit, isl, n, color = 0x6fcf4f) {
    for (let i = 0; i < n; i++) {
      const [x, z] = scatter(kit, isl, 0.93);
      kit.place('tuft', () => {
        const parts = [];
        for (let k = 0; k < 5; k++) parts.push(paint(new THREE.ConeGeometry(0.045, 0.34, 3).translate(0, 0.17, 0).rotateZ((k - 2) * 0.28).rotateY(k * 1.3), 0xffffff));
        return [mergeGeometries(parts), swayMat(kit, 'tuftMat', { vertexColors: true, roughness: 1 }), false];
      }, x, isl.y, z, 0.6 + kit.r() * 0.7, kit.r() * 6, new THREE.Color(color).offsetHSL((kit.r() - .5) * .05, 0, (kit.r() - .5) * .12));
    }
  },
  flowers(kit, isl, n) {
    const hues = [0xff7aa8, 0xffd34d, 0xffffff, 0xb98cff, 0xff9a4d];
    for (let i = 0; i < n; i++) {
      const [x, z] = scatter(kit, isl, 0.9);
      const c = hues[(kit.r() * hues.length) | 0];
      for (let k = 0; k < 4; k++) kit.place('flower', () => [mergeGeometries([paint(new THREE.IcosahedronGeometry(0.09, 0).translate(0, 0.2, 0), 0xffffff)]), vc(kit), false],
        x + (kit.r() - .5) * .9, isl.y, z + (kit.r() - .5) * .9, 0.8 + kit.r() * .5, 0, c);
    }
  },
  rocks(kit, isl, n, color = 0xb6b4c4) {
    for (let i = 0; i < n; i++) {
      const [x, z] = scatter(kit, isl, 0.92);
      kit.place('rock', () => [new THREE.DodecahedronGeometry(0.34, 0), kit.std(0xffffff, { flatShading: true, roughness: 0.95 }), true],
        x, isl.y + 0.08, z, 0.4 + kit.r() * 0.6, kit.r() * 6, color);
    }
  },
  lantern(kit, x, y, z, color = 0xffc676) {
    kit.place('lanternBody', () => [mergeGeometries([
      paint(new THREE.CylinderGeometry(0.09, 0.14, 1.1, 6).translate(0, 0.55, 0), 0x75727f),
      paint(new THREE.ConeGeometry(0.46, 0.32, 4).rotateY(Math.PI / 4).translate(0, 1.74, 0), 0x55525f),
      paint(new THREE.BoxGeometry(0.55, 0.08, 0.55).translate(0, 1.12, 0), 0x75727f)]), vc(kit), true], x, y, z);
    kit.place('lanternGlow' + color, () => [new THREE.BoxGeometry(0.34, 0.42, 0.34), new THREE.MeshBasicMaterial({ color, toneMapped: false }), false], x, y + 1.37, z);
  },
  torii(kit, x, y, z, ry = 0) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; kit.group.add(g);
    const red = kit.std(0xd8432f, { roughness: 0.5 });
    for (const sx of [-2.1, 2.1]) kit.mesh(new THREE.CylinderGeometry(0.2, 0.24, 3.8, 12), red, sx, 1.9, 0, g);
    kit.mesh(new THREE.BoxGeometry(5.8, 0.34, 0.5), kit.std(0x2e2430), 0, 3.95, 0, g);
    kit.mesh(new THREE.BoxGeometry(5.3, 0.3, 0.4), red, 0, 3.65, 0, g);
    kit.mesh(new THREE.BoxGeometry(4.8, 0.22, 0.3), red, 0, 2.9, 0, g);
  },
  pond(kit, x, y, z, r) {
    const m = kit.mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshStandardMaterial({ color: 0x4fb7c9, roughness: 0.06, metalness: 0.55, transparent: true, opacity: 0.92 }), x, y + 0.025, z);
    m.rotation.x = -Math.PI / 2; m.castShadow = false;
    for (let i = 0; i < 6; i++) {
      const a = kit.r() * 6.28, d = kit.r() * r * 0.8;
      const pad = kit.mesh(new THREE.CircleGeometry(0.3, 10, 0.4, 5.6), kit.std(0x4f9e52), x + Math.cos(a) * d, y + 0.04, z + Math.sin(a) * d);
      pad.rotation.x = -Math.PI / 2; pad.castShadow = false;
    }
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * 6.28;
      kit.place('rock', () => [new THREE.DodecahedronGeometry(0.34, 0), kit.std(0xffffff, { flatShading: true }), true], x + Math.cos(a) * (r + .1), y, z + Math.sin(a) * (r + .1), 0.6 + kit.r() * .4, kit.r() * 6, 0xaaa8b0);
    }
  },
  waterfall(kit, x, y, z, width, height, ry, up = false, color = 0xbfeaff) {
    const tex = canvasTexture(128, (g, s) => {
      g.clearRect(0, 0, s, s);
      for (let i = 0; i < 90; i++) {
        const px = (i * 47) % s, py = (i * 83) % s, len = 20 + (i * 13) % 40;
        const gr = g.createLinearGradient(0, py, 0, py + len);
        gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(px, py, 3 + i % 4, len); g.fillRect(px, py - s, 3 + i % 4, len);
      }
    });
    tex.repeat.set(width / 3, height / 5);
    const geo = new THREE.PlaneGeometry(width, height, 6, 16);
    const p = geo.attributes.position, alpha = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const f = (p.getY(i) + height / 2) / height;           // 1 at the lip
      const from = up ? 1 - f : f;
      p.setZ(i, Math.pow(1 - from, 1.5) * height * 0.18);
      alpha.set([1, 1, 1, Math.min(1, from * 1.7)], i * 4);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(alpha, 4));
    const mat = new THREE.MeshBasicMaterial({ map: tex, color, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.95 });
    const m = kit.mesh(geo, mat, x, up ? y + height / 2 : y - height / 2 - 0.05, z);
    m.rotation.y = ry; m.castShadow = m.receiveShadow = false;
    kit.animators.push(t => { tex.offset.y = (up ? -t : t) * 0.9; });
    const foam = new THREE.SpriteMaterial({ map: dotTexture(), color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Sprite(foam);
      s.position.set(x + Math.cos(ry) * (i - 2) * width / 5, y, z - Math.sin(ry) * (i - 2) * width / 5);
      s.scale.setScalar(width * 0.42); kit.group.add(s);
      kit.animators.push(t => s.scale.setScalar(width * (0.36 + Math.sin(t * 3 + i * 2) * 0.07)));
    }
    kit.falls.push(V(x, y, z));
  },
  windmill(kit, x, y, z) {
    kit.mesh(new THREE.CylinderGeometry(1, 1.6, 5, 10), kit.std(0xf4ead8), x, y + 2.5, z);
    kit.mesh(new THREE.ConeGeometry(1.45, 1.6, 10), kit.std(0xd95f55), x, y + 5.8, z);
    const hub = new THREE.Group(); hub.position.set(x, y + 4.4, z + 1.35); kit.group.add(hub);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; hub.add(arm);
      kit.mesh(new THREE.BoxGeometry(0.12, 3.6, 0.08), kit.std(0x8a5a36), 0, 1.8, 0, arm);
      kit.mesh(new THREE.BoxGeometry(0.8, 2.6, 0.04), kit.std(0xfff6e0), 0.45, 2.1, 0, arm);
    }
    kit.animators.push(t => { hub.rotation.z = t * 0.6; });
    trunkPillar(kit, x, y, z, 1.5);
  },
  balloon(kit, x, y, z, color) {
    const g = new THREE.Group(); g.position.set(x, y, z); kit.group.add(g);
    kit.mesh(new THREE.SphereGeometry(2.4, 24, 18).scale(1, 1.15, 1), kit.std(color, { roughness: 0.45 }), 0, 3.6, 0, g);
    for (let i = 0; i < 4; i++) kit.mesh(new THREE.TorusGeometry(2.42, 0.07, 6, 40).scale(1, 1.15, 1), kit.std(0xfff4d8), 0, 3.6, 0, g).rotation.y = i * Math.PI / 4;
    kit.mesh(new THREE.BoxGeometry(1, 0.7, 1), kit.std(0x9a6a40), 0, 0, 0, g);
    kit.animators.push(t => { g.position.y = y + Math.sin(t * 0.4 + x) * 0.8; g.rotation.y = t * 0.05; });
  },
  butterflies(kit, x, y, z, n = 8) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.1, .26, 0, -.16, .2, 0, .14, 0, 0, -.1, .2, 0, .14, 0, 0, .1], 3));
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: [0xffd34d, 0xff8fc0, 0x8fd8ff, 0xffffff][i % 4], side: THREE.DoubleSide });
      const b = new THREE.Group(), l = new THREE.Mesh(geo, mat), r = new THREE.Mesh(geo, mat);
      r.scale.x = -1; b.add(l, r); kit.group.add(b);
      const ph = kit.r() * 6.28, rad = 2 + kit.r() * 6, sp = 0.2 + kit.r() * 0.25;
      kit.animators.push(t => {
        const a = t * sp + ph;
        b.position.set(x + Math.cos(a) * rad, y + 1.3 + Math.sin(t * 1.7 + ph) * 0.5, z + Math.sin(a * 1.3) * rad);
        b.rotation.y = -a;
        l.rotation.z = Math.sin(t * 14 + ph) * 0.9; r.rotation.z = -l.rotation.z;
      });
    }
  },
  crystalCluster(kit, x, y, z, color, s = 1) {
    for (let i = 0; i < 6; i++) {
      const m = kit.mesh(new THREE.OctahedronGeometry(0.3), kit.std(color, { emissive: color, emissiveIntensity: 0.45, roughness: 0.2, flatShading: true }),
        x + (kit.r() - .5) * 1.4 * s, y + 0.3 * s, z + (kit.r() - .5) * 1.4 * s);
      m.scale.set(s * 0.7, s * (1.4 + kit.r() * 1.6), s * 0.7); m.rotation.set((kit.r() - .5) * .6, kit.r() * 6, (kit.r() - .5) * .6);
    }
  },
  arch(kit, x, y, z, ry, color, r = 3.2) {
    const m = kit.mesh(new THREE.TorusGeometry(r, 0.14, 8, 48, Math.PI), new THREE.MeshBasicMaterial({ color, toneMapped: false }), x, y, z);
    m.rotation.y = ry; m.castShadow = false;
  },
  planet(kit, x, y, z, r, c1, c2, ring = false) {
    const tex = canvasTexture(256, (g, s) => {
      g.fillStyle = c1; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 40; i++) { g.fillStyle = c2; g.globalAlpha = 0.12 + (i % 5) * 0.05; g.fillRect(0, (i * 61) % s, s, 3 + (i * 7) % 14); }
    });
    const m = kit.mesh(new THREE.SphereGeometry(r, 40, 30), new THREE.MeshStandardMaterial({ map: tex, roughness: 1, fog: false, emissive: 0x111122 }), x, y, z);
    m.castShadow = m.receiveShadow = false;
    kit.animators.push(t => { m.rotation.y = t * 0.02; });
    if (ring) {
      const rg = kit.mesh(new THREE.RingGeometry(r * 1.35, r * 2, 64), new THREE.MeshBasicMaterial({ color: c2, transparent: true, opacity: 0.45, side: THREE.DoubleSide, fog: false }), x, y, z);
      rg.rotation.x = -1.25; rg.castShadow = rg.receiveShadow = false;
    }
  },
};

export function scatter(kit, isl, f = 0.9) {
  const a = kit.r() * Math.PI * 2, d = Math.sqrt(kit.r()) * f;
  const i = Math.floor(a / (Math.PI * 2) * isl.outline.length) % isl.outline.length;
  const p = isl.outline[i];
  return [isl.x + (p.x - isl.x) * d, isl.z + (p.z - isl.z) * d];
}

/** Gradient sky dome with sun, stars and nebula, plus drifting cloud layers. Follows the camera. */
export function buildSky(t) {
  const g = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(t.skyTop) }, mid: { value: new THREE.Color(t.skyMid) }, low: { value: new THREE.Color(t.skyLow) },
      sunDir: { value: V(...t.sunDir).normalize() }, sunCol: { value: new THREE.Color(t.sunColor) },
      stars: { value: t.stars || 0 }, nebula: { value: t.nebula || 0 }, synth: { value: t.synth || 0 }, time: { value: 0 },
    },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `
      varying vec3 d; uniform vec3 top, mid, low, sunDir, sunCol; uniform float stars, nebula, synth, time;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.99,78.23,37.72)))*43758.5453); }
      float noise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x), mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x), mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){
        vec3 n = normalize(d);
        vec3 c = n.y > 0. ? mix(mid, top, pow(n.y, .65)) : mix(mid, low, pow(-n.y, .5));
        float s = max(dot(n, sunDir), 0.);
        if (synth > 0.) {
          float disc = smoothstep(.9788, .9800, s);
          float bands = step(.35, fract(n.y * 38.)) + step(sunDir.y + .03, n.y);
          c = mix(c, mix(vec3(1.,.2,.6), vec3(1.,.85,.35), smoothstep(-.1,.25,n.y)), disc * min(bands, 1.));
          c += sunCol * pow(s, 14.) * .35;
        } else c += sunCol * (pow(s, 600.) * 1.6 + pow(s, 12.) * .28);
        if (nebula > 0.) {
          float a = noise(n*2.3) * .6 + noise(n*5.1) * .3 + noise(n*11.) * .1;
          float b = noise(n*3.1 + 7.) * .7 + noise(n*7.) * .3;
          c += (vec3(.55,.12,.6) * smoothstep(.45,.85,a) + vec3(.05,.4,.55) * smoothstep(.55,.9,b)) * nebula;
        }
        if (stars > 0.) {
          vec3 p = n * 190.; float r = h(floor(p));
          float tw = .7 + .3 * sin(time*2. + r*200.);
          c += step(.985, r) * smoothstep(.45, .0, length(fract(p)-.5)) * tw * stars * smoothstep(-.3, .2, n.y + nebula);
        }
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  mat.toneMapped = false;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), mat);
  dome.renderOrder = -10; dome.frustumCulled = false;
  g.add(dome);
  const clouds = [];
  if (t.clouds) {
    const tex = canvasTexture(256, (c, s) => {
      for (let i = 0; i < 26; i++) {
        const x = s * (0.2 + ((i * 0.381) % 1) * 0.6), y = s * (0.45 + ((i * 0.618) % 1) * 0.2), r = s * (0.08 + ((i * 0.271) % 1) * 0.12);
        const gr = c.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(255,255,255,.62)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = gr; c.fillRect(0, 0, s, s);
      }
    }, false);
    const sm = new THREE.SpriteMaterial({ map: tex, color: t.clouds, transparent: true, depthWrite: false, fog: false, opacity: 0.85 });
    for (let i = 0; i < 46; i++) {
      const s = new THREE.Sprite(sm);
      const a = i * 2.39996, below = i % 3 !== 0;
      const rad = below ? 40 + (i * 37) % 230 : 190 + (i * 29) % 120;
      const size = below ? 55 + (i * 13) % 60 : 70 + (i * 7) % 50;
      s.scale.set(size, size * 0.55, 1);
      const c = { s, a, rad, y: below ? -38 - (i * 11) % 40 : 8 + (i * 17) % 60 };
      clouds.push(c); g.add(s);
    }
  }
  g.userData.update = (time, camPos) => {
    mat.uniforms.time.value = time;
    g.position.set(camPos.x, camPos.y * 0.6, camPos.z);
    dome.position.y = camPos.y * 0.4;
    for (const c of clouds) c.s.position.set(Math.cos(c.a + time * 0.004) * c.rad, c.y, Math.sin(c.a + time * 0.004) * c.rad);
  };
  return g;
}
