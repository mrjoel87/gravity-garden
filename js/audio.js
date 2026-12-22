// All audio is synthesised live with WebAudio, so the soundtrack is original and needs no files.
const midi = n => 440 * Math.pow(2, (n - 69) / 12);

const SONGS = {
  sky:   { bpm: 66, pad: 'triangle', cut: 1500, chords: [[50, 57, 61, 66], [55, 59, 62, 66], [47, 54, 57, 62], [45, 52, 59, 61]], scale: [74, 76, 78, 81, 83, 86], density: 0.34, beat: false, wind: 0.05 },
  neon:  { bpm: 96, pad: 'sawtooth', cut: 900, chords: [[45, 52, 57, 60], [41, 48, 53, 57], [48, 55, 60, 64], [43, 50, 55, 59]], scale: [69, 72, 74, 76, 79, 81], density: 0.55, beat: true, wind: 0.012 },
  zen:   { bpm: 56, pad: 'sine', cut: 2000, chords: [[50, 57, 62, 64], [48, 55, 60, 62], [45, 52, 57, 62], [46, 53, 58, 65]], scale: [69, 70, 74, 76, 77, 81], density: 0.22, beat: false, wind: 0.035 },
  space: { bpm: 50, pad: 'sawtooth', cut: 650, chords: [[40, 47, 55, 62], [36, 43, 52, 59], [45, 52, 60, 67], [38, 45, 54, 61]], scale: [71, 74, 76, 79, 83, 86], density: 0.2, beat: false, wind: 0.008 },
};

export class Audio {
  constructor(settings) { this.settings = settings; this.ctx = null; this.world = 'sky'; this.step = 0; this.combo = 0; this.lastChime = 0; }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createDynamicsCompressor(); this.master.connect(c.destination);
    this.musicBus = c.createGain(); this.sfxBus = c.createGain();
    this.musicBus.connect(this.master); this.sfxBus.connect(this.master);

    // a soft generated reverb gives everything space
    const len = c.sampleRate * 2.8, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.reverb = c.createConvolver(); this.reverb.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.45; this.reverb.connect(wet); wet.connect(this.musicBus);
    this.sfxVerb = c.createGain(); this.sfxVerb.gain.value = 0.3; this.sfxVerb.connect(this.reverb);

    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const nd = this.noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.86 + w * 0.14; nd[i] = b * 2.6 + w * 0.18; }

    this.roll = this.loop('bandpass', 300, 0.9, this.sfxBus);
    this.rumble = this.loop('lowpass', 120, 0.5, this.sfxBus);
    this.wind = this.loop('lowpass', 500, 0.4, this.musicBus);
    this.water = this.loop('highpass', 1800, 0.4, this.sfxBus);
    this.apply();
    this.next = c.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 100);
  }

  loop(type, freq, q, bus) {
    const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise; src.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(bus); src.start(0, Math.random());
    return { f, g };
  }

  apply() {
    if (!this.ctx) return;
    this.musicBus.gain.value = this.settings.music * 0.7;
    this.sfxBus.gain.value = this.settings.sfx;
  }
  setWorld(w) { this.world = w; this.step = 0; }
  suspend() { this.ctx?.suspend(); }
  resume() { this.ctx?.resume(); }

  tone(freq, when, dur, gain, type, bus, verb = true, attack = 0.005, cut = 0) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    let head = o;
    if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; o.connect(f); head = f; }
    head.connect(g); g.connect(bus);
    if (verb) g.connect(bus === this.musicBus ? this.reverb : this.sfxVerb);
    o.start(when); o.stop(when + dur + 0.05);
    return o;
  }

  burst(freq, dur, gain, type = 'lowpass') {
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxBus); s.start(t, Math.random()); s.stop(t + dur);
  }

  schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const song = SONGS[this.world], beat = 60 / song.bpm / 2;      // eighth notes
    if (this.next < c.currentTime - 1) this.next = c.currentTime;
    while (this.next < c.currentTime + 0.35) {
      const i = this.step % 16, chord = song.chords[Math.floor(this.step / 16) % song.chords.length], t = this.next;
      if (this.settings.music > 0) {
        if (i === 0) {
          for (const n of chord) for (const det of [-5, 5]) {
            const o = this.tone(midi(n), t, beat * 18, 0.028, song.pad, this.musicBus, true, beat * 4, song.cut);
            o.detune.value = det;
          }
          this.tone(midi(chord[0] - 12), t, beat * 14, 0.11, 'sine', this.musicBus, false, 0.3);
        }
        if (Math.random() < song.density) {
          const n = song.scale[(Math.random() * song.scale.length) | 0];
          this.tone(midi(n), t, 2.2, 0.035, 'sine', this.musicBus);
          this.tone(midi(n) * 2.01, t, 0.8, 0.01, 'sine', this.musicBus);
        }
        if (song.beat) {
          if (i % 4 === 0) { const o = this.tone(110, t, 0.22, 0.16, 'sine', this.musicBus, false); o.frequency.exponentialRampToValueAtTime(40, t + 0.18); }
          this.tone(midi(chord[(i % 3) + 1] + 12), t, beat * 0.9, 0.016, 'square', this.musicBus, true, 0.004, 2400);
        }
      }
      this.next += beat; this.step++;
    }
  }

  /** Continuous sounds, called each frame. */
  update(speed, grounded, surface, waterNear) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = Math.min(1, speed / 14);
    const tone = { grass: [520, 0.5], wood: [260, 1.5], stone: [760, 0.8], glass: [1900, 2.2], metal: [1300, 3.5] }[surface] || [500, 1];
    this.roll.f.frequency.setTargetAtTime(tone[0] * (0.55 + s), t, 0.05);
    this.roll.f.Q.setTargetAtTime(tone[1], t, 0.05);
    this.roll.g.gain.setTargetAtTime(grounded ? Math.pow(s, 1.2) * 0.32 : 0, t, 0.05);
    this.rumble.g.gain.setTargetAtTime(grounded ? s * 0.5 : 0, t, 0.08);
    this.rumble.f.frequency.setTargetAtTime(70 + s * 140, t, 0.1);
    const gust = 1 + Math.sin(t * 0.23) * 0.5 + (grounded ? 0 : s * 2);
    this.wind.g.gain.setTargetAtTime(SONGS[this.world].wind * gust * 3, t, 0.4);
    this.water.g.gain.setTargetAtTime(waterNear * 0.16, t, 0.3);
  }

  crystal(big) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.combo = t - this.lastChime < 1.2 ? Math.min(this.combo + 1, 10) : 0;
    this.lastChime = t;
    const base = midi([74, 76, 78, 81, 83, 86, 88, 90, 93, 95, 98][this.combo]);
    for (const [m, g, d] of [[1, 0.16, 0.7], [2.76, 0.06, 0.35], [5.4, 0.025, 0.18]]) this.tone(base * m, t, d, g, 'sine', this.sfxBus);
    if (big) [0, 4, 7, 12].forEach((n, i) => this.tone(midi(81 + n), t + i * 0.09, 1.4, 0.12, 'sine', this.sfxBus));
  }
  jump(strength = 0.5) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.tone(220 + strength * 80, t, 0.28, 0.16, 'sine', this.sfxBus);
    o.frequency.exponentialRampToValueAtTime(520 + strength * 320, t + 0.2);
    this.burst(1800, 0.16, 0.08, 'highpass');
  }
  impact(speed, surface) {
    if (!this.ctx) return;
    const v = Math.min(1, (speed - 3) / 14), t = this.ctx.currentTime;
    this.burst(surface === 'glass' || surface === 'metal' ? 1600 : 420, 0.14 + v * 0.12, 0.18 + v * 0.4);
    const o = this.tone(surface === 'wood' ? 170 : surface === 'metal' ? 430 : 110, t, 0.2, 0.12 + v * 0.25, 'sine', this.sfxBus);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.18);
  }
  chord(notes, step = 0.08) {
    if (!this.ctx) return;
    notes.forEach((n, i) => this.tone(midi(n), this.ctx.currentTime + i * step, 1.1, 0.12, 'triangle', this.sfxBus));
  }
  upgrade() { this.chord([69, 73, 76, 81, 85]); }
  checkpoint() { this.chord([76, 83], 0.12); }
  secret() { this.chord([74, 78, 81, 85, 90, 93], 0.11); }
  whoosh() { if (this.ctx) { this.burst(900, 0.7, 0.3, 'bandpass'); this.tone(180, this.ctx.currentTime, 0.5, 0.08, 'triangle', this.sfxBus).frequency.exponentialRampToValueAtTime(700, this.ctx.currentTime + 0.4); } }
  click() { if (this.ctx) this.tone(660, this.ctx.currentTime, 0.09, 0.08, 'sine', this.sfxBus, false); }
}
