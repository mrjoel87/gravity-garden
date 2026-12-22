// Motion, touch and keyboard input.
// Android Chrome gives both accelerationIncludingGravity and a gyro-fused linear
// `acceleration`; their difference is a clean gravity vector with no Euler angles,
// so there is no gimbal lock however the phone is held.

const DEG = 180 / Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Detects a deliberate upward flick from vertical linear acceleration (m/s², + is up). */
export class FlickDetector {
  constructor() { this.sensitivity = 1; this.reset(); }
  reset() { this.history = []; this.armed = null; this.blockedUntil = 0; this.lastDown = -1e9; this.crossings = []; }
  get threshold() { return 5.5 / this.sensitivity; }

  /** @returns strength 0..1 when a flick completes, else null. t in ms. */
  sample(aUp, rotation, t) {
    const th = this.threshold;
    // A strong downward push first means the upward spike that follows is just the
    // phone being stopped (lowering it, or shaking it), not a flick.
    if (aUp < -th * 0.75 && !this.armed) this.lastDown = t;

    if (this.armed) {
      const a = this.armed;
      if (aUp > a.peak) a.peak = aUp;
      a.spin = Math.max(a.spin, rotation);
      if (aUp < a.peak * 0.55 || t - a.start > 110) {
        this.armed = null;
        this.blockedUntil = t + 380;
        const bonus = Math.min(a.spin, 400) / 400 * th * 0.5;   // wrist snap adds height
        return clamp((a.peak + bonus - th) / (th * 2.2), 0, 1);
      }
      return null;
    }
    if (aUp > th) {
      if (t < this.blockedUntil || t - this.lastDown < 230) { this.blockedUntil = Math.max(this.blockedUntil, t + 120); return null; }
      this.armed = { start: t, peak: aUp, spin: rotation };
    }
    return null;
  }
}

/** Rotate a device-frame vector into the current screen frame (x right, y up, z out). */
export function toScreen(v, angle) {
  const a = ((angle % 360) + 360) % 360;
  if (a === 90) return { x: -v.y, y: v.x, z: v.z };
  if (a === 270) return { x: v.y, y: -v.x, z: v.z };
  if (a === 180) return { x: -v.x, y: -v.y, z: v.z };
  return { x: v.x, y: v.y, z: v.z };
}

/** Pitch and roll (degrees) of a screen-frame gravity vector. */
export function tiltAngles(g) {
  const len = Math.hypot(g.x, g.y, g.z) || 1;
  return {
    pitch: Math.atan2(g.y / len, g.z / len) * DEG,            // grows as the top tips toward you
    roll: Math.asin(clamp(-g.x / len, -1, 1)) * DEG,          // positive = right side down
  };
}

export class Input {
  constructor(settings) {
    this.settings = settings;
    this.flick = new FlickDetector();
    this.gravity = null;          // screen frame
    this.motionActive = false;
    this.lastMotion = 0;
    this.holdUntil = 0;
    this.held = { x: 0, y: 0 };
    this.tilt = { x: 0, y: 0 };
    this.keys = new Set();
    this.stick = null;            // {x, y} from touch
    this.lookDelta = 0;
    this.onJump = () => {};
    this.onMotionSample = null;
    this.ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
    this._onMotion = this.onMotion.bind(this);
    addEventListener('keydown', e => {
      this.keys.add(e.code);
      if (e.code === 'Space' && !e.repeat) { this.onJump(0.55, 'key'); e.preventDefault(); }
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.stick = null; });
    screen.orientation?.addEventListener?.('change', () => { this.gravity = null; this.flick.reset(); });
  }

  get angle() { return screen.orientation?.angle ?? window.orientation ?? 0; }

  /** Must be called from a tap (iOS requires it). Resolves to an error string or null. */
  async enableMotion() {
    if (!window.isSecureContext) return 'Motion sensors need a secure (https://) address.';
    if (typeof DeviceMotionEvent === 'undefined') return 'This device has no motion sensors. Touch controls are on.';
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      try {
        if (await DeviceMotionEvent.requestPermission() !== 'granted') return 'Motion permission was declined.';
      } catch { return 'Motion permission could not be requested.'; }
    }
    removeEventListener('devicemotion', this._onMotion);
    addEventListener('devicemotion', this._onMotion);
    this.lastMotion = 0;
    await new Promise(r => setTimeout(r, 700));
    if (!this.lastMotion) return 'No sensor data arrived. Check Chrome site settings → Motion sensors, or use touch controls.';
    this.motionActive = true;
    return null;
  }

  disableMotion() { removeEventListener('devicemotion', this._onMotion); this.motionActive = false; this.gravity = null; }

  onMotion(e) {
    const ag = e.accelerationIncludingGravity;
    if (!ag || ag.x === null) return;
    const t = performance.now();
    const dt = this.lastMotion ? Math.min(0.1, (t - this.lastMotion) / 1000) : 0.016;
    this.lastMotion = t;
    const s = this.ios ? -1 : 1;
    const lin = e.acceleration && e.acceleration.x !== null ? e.acceleration : null;

    let raw;
    if (lin) raw = toScreen({ x: s * (ag.x - lin.x), y: s * (ag.y - lin.y), z: s * (ag.z - lin.z) }, this.angle);
    else raw = toScreen({ x: s * ag.x, y: s * ag.y, z: s * ag.z }, this.angle);
    // Without a linear-acceleration sensor, smooth gravity much harder.
    const tau = lin ? 0.02 + this.settings.smoothing * 0.14 : 0.35;
    const k = 1 - Math.exp(-dt / tau);
    if (!this.gravity) this.gravity = { ...raw };
    else for (const a of ['x', 'y', 'z']) this.gravity[a] += (raw[a] - this.gravity[a]) * k;

    const g = this.gravity, len = Math.hypot(g.x, g.y, g.z) || 1;
    const total = toScreen({ x: s * ag.x, y: s * ag.y, z: s * ag.z }, this.angle);
    const aUp = (total.x * g.x + total.y * g.y + total.z * g.z) / len - 9.81;
    const r = e.rotationRate;
    const spin = r ? Math.hypot(r.alpha || 0, r.beta || 0, r.gamma || 0) : 0;

    this.flick.sensitivity = this.settings.flickSens;
    const strength = this.flick.sample(aUp, spin, t);
    // Freeze steering while the phone is mid-flick so the gesture doesn't turn the marble.
    if (this.flick.armed) this.holdUntil = t + 260;
    if (strength !== null) { this.holdUntil = t + 260; this.onJump(strength, 'flick'); }
    this.onMotionSample?.(aUp, strength);
  }

  calibrate(samples) {
    const list = samples && samples.length ? samples : [this.gravity];
    if (!list[0]) return false;
    const sum = list.reduce((a, g) => ({ x: a.x + g.x, y: a.y + g.y, z: a.z + g.z }), { x: 0, y: 0, z: 0 });
    const n = tiltAngles(sum);
    this.settings.neutral = { pitch: n.pitch, roll: n.roll };
    return true;
  }

  /** Raw lean relative to neutral, in degrees. */
  lean() {
    if (!this.gravity) return { x: 0, y: 0 };
    const a = tiltAngles(this.gravity), n = this.settings.neutral;
    let dp = n.pitch - a.pitch;
    if (dp > 180) dp -= 360; if (dp < -180) dp += 360;
    return { x: a.roll - n.roll, y: dp };
  }

  /** @returns {x: right, y: forward} each in -1..1 */
  read() {
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (this.stick) { x += this.stick.x; y += this.stick.y; }

    if (this.motionActive && this.settings.controls !== 'touch' && !this.stick) {
      if (performance.now() < this.holdUntil) { x += this.held.x; y += this.held.y; }
      else {
        const lean = this.lean();
        const full = 22 / this.settings.tiltSens;
        const curve = v => {
          const m = Math.max(0, Math.abs(v) - 2) / Math.max(4, full - 2);
          return Math.sign(v) * Math.pow(Math.min(1, m), 1.25);
        };
        this.held.x = curve(lean.x); this.held.y = curve(lean.y);
        x += this.held.x; y += this.held.y;
      }
    }
    this.tilt.x = clamp(x, -1, 1); this.tilt.y = clamp(y, -1, 1);
    return this.tilt;
  }

  /** Floating joystick on the left of the screen, camera drag on the right. */
  bindTouch(el, knobEl) {
    let stickId = null, lookId = null, ox = 0, oy = 0, lx = 0;
    el.addEventListener('pointerdown', e => {
      if (e.clientX < innerWidth * 0.5 && stickId === null && this.settings.touchStick) {
        stickId = e.pointerId; ox = e.clientX; oy = e.clientY;
        this.stick = { x: 0, y: 0 };
        knobEl.style.display = 'block'; knobEl.style.left = ox + 'px'; knobEl.style.top = oy + 'px';
        knobEl.firstElementChild.style.transform = '';
      } else if (lookId === null) { lookId = e.pointerId; lx = e.clientX; }
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerId === stickId) {
        let dx = e.clientX - ox, dy = e.clientY - oy;
        const d = Math.hypot(dx, dy), max = 56;
        if (d > max) { dx *= max / d; dy *= max / d; }
        this.stick = { x: dx / max, y: -dy / max };
        knobEl.firstElementChild.style.transform = `translate(${dx}px,${dy}px)`;
      } else if (e.pointerId === lookId) { this.lookDelta += (e.clientX - lx) * 0.006; lx = e.clientX; }
    });
    const end = e => {
      if (e.pointerId === stickId) { stickId = null; this.stick = null; knobEl.style.display = 'none'; }
      if (e.pointerId === lookId) lookId = null;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }
}
