// HUD, menus, calibration and the offline summary.
import * as eco from './economy.js';
import { THEMES, EXPANSIONS } from './worlds.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const gem = '<i class="gem"></i>';
const { format } = eco;

export class UI {
  constructor(game) {
    this.g = game;
    this.screen = null;
    this.hudTimer = 0;
    this.shown = -1;
    this.gainSum = 0; this.gainT = 0;
    this.toasts = [];
    $('boot').remove();

    $('pauseBtn').onclick = () => this.open('menu');
    $('jumpBtn').addEventListener('pointerdown', e => { e.preventDefault(); this.g.input.onJump(0.55, 'button'); });
    this.g.input.bindTouch($('view'), $('stick'));
    addEventListener('keydown', e => {
      if (e.code === 'Escape') { if (!this.screen) this.open('menu'); else if (this.screen === 'menu') this.play(); else this.open('menu'); }
    });
    // show what's waiting, then the title menu
    const off = this.g.offline;
    eco.earn(this.g.save, off.amount);
    this.g.persist();
    this.unlockSnapshot();
    this.open('title');
    if (off.away > 90 && off.amount > 0) this.showOffline(off);
  }

  get save() { return this.g.save; }
  get settings() { return this.g.save.settings; }

  world(name) { $('worldName').textContent = name; }

  // ---------- per frame ----------
  tick(dt) {
    $('fade').style.opacity = this.g.fade;
    this.hudTimer -= dt;
    if (this.gainT > 0 && (this.gainT -= dt) <= 0) { $('gain').classList.remove('on'); this.gainSum = 0; }
    if (this.screen === 'calibrate') this.calibrationTick();
    if (this.hudTimer > 0) return;
    this.hudTimer = 0.15;
    const c = Math.floor(this.save.crystals);
    if (c !== this.shown) {
      this.shown = c;
      document.querySelectorAll('.balance').forEach(e => { e.textContent = format(c); });
    }
    $('rate').textContent = `+${format(eco.incomePerMinute(this.save))}/min`;
    this.checkUnlocks();
  }

  gain(n) {
    this.gainSum += n; this.gainT = 1.1;
    const e = $('gain'); e.textContent = '+' + format(this.gainSum); e.classList.add('on');
  }

  toast(title, sub = '') {
    const t = el('div', 'toast', `<b>${title}</b><span>${sub}</span>`);
    $('toasts').append(t);
    setTimeout(() => t.classList.add('out'), 2800);
    setTimeout(() => t.remove(), 3400);
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  }

  cosmeticGroups() {
    return [['skin', 'Marbles', eco.SKINS], ['trail', 'Rolling trails', eco.TRAILS], ['jump', 'Jump particles', eco.JUMPFX], ['land', 'Landing effects', eco.LANDFX], ['collect', 'Collection effects', eco.COLLECTFX]];
  }
  unlockSnapshot() {
    for (const [k, , list] of this.cosmeticGroups()) for (const it of list) if (eco.unlocked(this.save, it)) this.save.unlockedSeen[k + it.id] = 1;
  }
  checkUnlocks() {
    for (const [k, , list] of this.cosmeticGroups()) for (const it of list) {
      if (!this.save.unlockedSeen[k + it.id] && eco.unlocked(this.save, it)) {
        this.save.unlockedSeen[k + it.id] = 1;
        this.toast('Unlocked · ' + it.name, 'Marble Collection');
        this.g.audio.upgrade();
      }
    }
  }

  // ---------- screens ----------
  play() {
    this.screen = null;
    $('overlay').className = 'hidden';
    $('overlay').innerHTML = '';
    this.g.paused = false;
    this.g.input.onMotionSample = null;
    $('hud').classList.remove('hidden');
    $('jumpBtn').style.display = this.settings.jumpButton ? '' : 'none';
    this.g.input.flick.reset();
    this.g.input.holdUntil = 0;
    this.g.persist();
  }

  open(name, arg) {
    const scroll = this.screen === name ? $('overlay').querySelector('.panel-body')?.scrollTop : 0;
    this.screen = name;
    this.g.paused = true;
    this.g.input.onMotionSample = null;
    this.g.input.stick = null; $('stick').style.display = 'none';
    $('hud').classList.add('hidden');
    const o = $('overlay');
    o.className = name === 'title' ? 'title' : 'dim';
    o.innerHTML = '';
    this['screen_' + name](o, arg);
    const body = o.querySelector('.panel-body');
    if (body && scroll) body.scrollTop = scroll;
  }

  button(label, cls, fn) {
    const b = el('button', cls, label);
    b.onclick = () => { this.g.audio.start(); this.g.audio.click(); fn(b); };
    return b;
  }

  panel(o, title, back = 'menu') {
    const p = el('div', 'panel');
    const head = el('header');
    head.append(this.button('‹', 'round', () => this.open(back)), el('h2', '', title), el('div', 'pill', `${gem}<span class="balance">${format(this.save.crystals)}</span>`));
    const body = el('div', 'panel-body');
    p.append(head, body); o.append(p);
    return body;
  }

  async begin() {
    this.g.audio.start();
    this.g.audio.setWorld(this.save.world);
    // fullscreen + landscape lock stops the screen rotating mid-flick
    if (matchMedia('(pointer: coarse)').matches) {
      try { await document.documentElement.requestFullscreen(); await screen.orientation.lock('landscape'); } catch { /* optional */ }
      try { this.wake = await navigator.wakeLock?.request('screen'); } catch { /* optional */ }
      if (this.settings.controls === 'motion' && !this.g.input.motionActive) {
        const err = await this.g.input.enableMotion();
        if (err) this.toast('Using touch controls', err);
        else if (!this.settings.calibrated) return this.open('calibrate', 'play');
      }
    }
    this.play();
  }

  screen_title(o) {
    const wrap = el('div', 'hero', `<h1>Gravity Garden</h1><p>A little world in your hands</p>`);
    const col = el('div', 'menu');
    col.append(
      this.button('Continue', 'primary', () => this.begin()),
      this.button('Worlds', '', () => this.open('worlds')),
      this.button('Marble Collection', '', () => this.open('collection')),
      this.button('Upgrades', '', () => this.open('upgrades')),
      this.button('Settings', '', () => this.open('settings')),
    );
    if (matchMedia('(pointer: coarse)').matches && !this.g.input.motionActive)
      col.append(this.button('📱 Activate motion controls', 'ghost', async b => {
        this.settings.controls = 'motion';
        const err = await this.g.input.enableMotion();
        if (err) this.toast('Motion unavailable', err);
        else { b.remove(); this.open('calibrate', 'title'); }
      }));
    if (this.installPrompt) col.append(this.button('Install app', 'ghost', async b => { this.installPrompt.prompt(); this.installPrompt = null; b.remove(); }));
    o.append(wrap, col);
  }

  screen_menu(o) {
    const col = el('div', 'menu card');
    col.append(el('h2', '', 'Paused'),
      this.button('Continue', 'primary', () => this.begin()),
      this.button('Worlds', '', () => this.open('worlds')),
      this.button('Marble Collection', '', () => this.open('collection')),
      this.button('Upgrades', '', () => this.open('upgrades')),
      this.button('Settings', '', () => this.open('settings')),
      this.button('Return to checkpoint', 'ghost', () => { this.g.respawn(); this.play(); }),
    );
    o.append(col);
  }

  row(body, title, sub, cost, action, done = 'Owned') {
    const r = el('div', 'row', `<div><b>${title}</b><span>${sub}</span></div>`);
    const b = this.button(cost === null ? done : `${gem}${format(cost)}`, 'buy', () => {
      if (eco.spend(this.save, cost)) { action(); this.g.audio.upgrade(); this.g.haptic(20); this.g.persist(); this.shown = -1; this.open(this.screen, this.tab); }
    });
    b.disabled = cost === null || this.save.crystals < cost;
    if (cost !== null) b.dataset.cost = cost;
    r.append(b); body.append(r);
  }

  screen_upgrades(o, tab) {
    this.tab = tab || this.tab || 'marble';
    const body = this.panel(o, 'Upgrades');
    const tabs = el('div', 'tabs');
    for (const [id, label] of [['marble', 'Marble'], ['income', 'Generators'], ['world', 'Islands & décor']])
      tabs.append(this.button(label, this.tab === id ? 'on' : '', () => this.open('upgrades', id)));
    body.append(tabs);
    const s = this.save, w = s.world, name = THEMES[w].name;
    const up = id => {
      const u = eco.UPGRADES[id];
      this.row(body, `${u.name} <em>${eco.level(s, id)}/${u.max}</em>`, u.desc, eco.upgradeCost(s, id), () => { s.upgrades[id] = eco.level(s, id) + 1; }, 'Max');
    };
    if (this.tab === 'marble') ['accel', 'speed', 'jump', 'grip', 'magnet', 'value'].forEach(up);
    else if (this.tab === 'income') {
      body.append(el('p', 'note', `Placed in ${name}. Every world keeps earning, even while the game is closed (up to ${eco.offlineCapHours(s)} hours).`));
      const g = eco.gen(s, w);
      for (const [id, d] of Object.entries(eco.GENERATORS))
        this.row(body, `${d.name} <em>×${g[id]}</em>`, `${d.desc} · about ${format(d.perMin)}+/min each`, eco.generatorCost(s, w, id), () => { g[id]++; this.g.buildIdle(); }, 'Max');
      this.row(body, `Marble Circuit <em>level ${g.circuit}/${eco.CIRCUIT.maxLevel}</em>`, g.circuit ? `Faster marbles, more stations · ${format(eco.circuitRate(s, w))}/min` : 'Build an automatic marble run beside your island', eco.circuitCost(s, w),
        () => { g.circuit++; if (!g.marbles) g.marbles = 1; this.g.buildIdle(); }, 'Max');
      if (g.circuit) this.row(body, `Circuit marbles <em>${g.marbles}/${eco.CIRCUIT.maxMarbles}</em>`, 'Add another automatic marble', eco.marbleCost(s, w), () => { g.marbles++; this.g.buildIdle(); }, 'Max');
      up('passive'); up('offline');
    } else {
      body.append(el('p', 'note', `New places and decorations for ${name}. Visit another world to expand it.`));
      for (const x of EXPANSIONS[w])
        this.row(body, x.name, x.desc, s.owned[x.id] ? null : x.cost, () => {
          s.owned[x.id] = true;
          this.g.loadWorld(w, true);
          this.toast(x.name + (x.deco ? ' placed' : ' has risen'), x.desc);
        });
    }
  }

  screen_worlds(o) {
    const body = this.panel(o, 'Worlds', 'menu');
    const grid = el('div', 'grid worlds');
    body.append(grid);
    for (const [id, t] of Object.entries(THEMES)) {
      const owned = this.save.worlds[id], here = this.save.world === id;
      const hex = c => '#' + c.toString(16).padStart(6, '0');
      const card = this.button(
        `<div class="swatch" style="background:linear-gradient(160deg,${hex(t.skyTop)},${hex(t.skyMid)} 62%,${hex(t.top)} 63%)"></div><b>${t.name}</b><span>${t.blurb}</span><em>${here ? 'You are here' : owned ? 'Travel' : gem + format(t.cost)}</em>`,
        'tile' + (here ? ' on' : ''), () => {
          if (!owned) {
            if (!eco.spend(this.save, t.cost)) return this.toast('Not enough crystals yet', `${t.name} costs ${format(t.cost)}`);
            this.save.worlds[id] = true; this.g.audio.secret(); this.toast(t.name + ' unlocked');
          }
          if (id !== this.save.world) this.g.travel(id);
          this.shown = -1;
          this.begin();
        });
      grid.append(card);
    }
  }

  screen_collection(o) {
    const body = this.panel(o, 'Marble Collection');
    const sw = { blue: '#1c7be8,#9fe0ff', clear: '#f4fcff,#b5d6e6', stripes: '#e4572e,#2e86ab', chrome: '#fff,#69707c', ocean: '#7ff0d8,#0a5f86', pearl: '#fff,#f0c8dc', obsidian: '#43305f,#06050a', gold: '#ffef9a,#b87a10', lava: '#ffb300,#5a0f02', galaxy: '#aa3cdc,#0a0628' };
    for (const [kind, label, list] of this.cosmeticGroups()) {
      body.append(el('h3', '', label));
      const grid = el('div', 'grid');
      body.append(grid);
      for (const it of list) {
        const open = eco.unlocked(this.save, it), on = this.save.cosmetics[kind] === it.id;
        const status = on ? 'Equipped' : open ? 'Tap to equip' : `${eco.NEED_TEXT[it.need[0]](it.need[1])} · ${format(Math.min(eco.progress(this.save, it.need[0]), it.need[1]))}/${format(it.need[1])}`;
        const ball = kind === 'skin' ? `<div class="ball" style="--c:${sw[it.id]}"></div>` : '';
        const b = this.button(`${ball}<b>${it.name}</b><span>${status}</span>`, 'tile' + (on ? ' on' : '') + (open ? '' : ' locked'), () => {
          if (!open) return;
          this.save.cosmetics[kind] = it.id;
          if (kind === 'skin') this.g.view.setSkin(it.id);
          this.g.persist(); this.open('collection');
        });
        grid.append(b);
      }
    }
  }

  slider(body, label, key, min, max, step, fmt, after) {
    const r = el('label', 'row slider', `<div><b>${label}</b><span>${fmt(this.settings[key])}</span></div>`);
    const i = el('input');
    Object.assign(i, { type: 'range', min, max, step, value: this.settings[key] });
    i.oninput = () => { this.settings[key] = +i.value; r.querySelector('span').textContent = fmt(+i.value); after?.(); };
    i.onchange = () => this.g.persist();
    r.append(i); body.append(r);
  }

  toggle(body, label, sub, key, after) {
    const r = el('div', 'row', `<div><b>${label}</b><span>${sub}</span></div>`);
    r.append(this.button(this.settings[key] ? 'On' : 'Off', 'switch' + (this.settings[key] ? ' on' : ''), () => {
      this.settings[key] = !this.settings[key]; after?.(); this.g.persist(); this.open('settings');
    }));
    body.append(r);
  }

  choice(body, label, key, options, after) {
    const r = el('div', 'row', `<div><b>${label}</b></div>`);
    const box = el('div', 'tabs');
    for (const [v, t] of options) box.append(this.button(t, this.settings[key] === v ? 'on' : '', () => { this.settings[key] = v; after?.(); this.g.persist(); this.open('settings'); }));
    r.append(box); body.append(r);
  }

  screen_settings(o) {
    const body = this.panel(o, 'Settings');
    const pct = v => Math.round(v * 100) + '%';
    body.append(el('h3', '', 'Controls'));
    this.choice(body, 'Control style', 'controls', [['motion', 'Motion'], ['touch', 'Touch']], () => { if (this.settings.controls === 'touch') this.g.input.disableMotion(); });
    body.append(this.button('Calibrate motion controls', 'wide', () => this.open('calibrate', 'settings')));
    this.slider(body, 'Tilt sensitivity', 'tiltSens', 0.5, 2, 0.05, pct);
    this.slider(body, 'Flick sensitivity', 'flickSens', 0.5, 2, 0.05, pct);
    this.slider(body, 'Motion smoothing', 'smoothing', 0, 1, 0.05, pct);
    this.toggle(body, 'Jump button', 'Show the on-screen jump button', 'jumpButton');
    this.toggle(body, 'Touch joystick', 'Drag the left half of the screen to roll', 'touchStick');
    this.toggle(body, 'Camera follows', 'Gently turns with the marble (drag right side to look)', 'cameraFollow');
    body.append(el('h3', '', 'Sound & feel'));
    this.slider(body, 'Music', 'music', 0, 1, 0.05, pct, () => this.g.audio.apply());
    this.slider(body, 'Sound effects', 'sfx', 0, 1, 0.05, pct, () => this.g.audio.apply());
    this.toggle(body, 'Vibration', 'Haptic feedback', 'haptics');
    body.append(el('h3', '', 'Graphics'));
    this.choice(body, 'Quality', 'quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], () => this.g.applyQuality());
    body.append(el('p', 'note', 'High adds bloom and sharper shadows. Medium is the best balance for battery.'));
    let armed = false;
    body.append(this.button('Erase all progress', 'wide danger', b => {
      if (!armed) { armed = true; b.textContent = 'Tap again to erase everything. This cannot be undone.'; return; }
      this.g.persist = () => {};
      localStorage.removeItem(eco.SAVE_KEY);
      location.reload();
    }));
  }

  screen_calibrate(o, from = 'menu') {
    this.calFrom = from;
    const back = from === 'settings' ? 'settings' : from === 'title' ? 'title' : 'menu';
    const body = this.panel(o, 'Motion calibration', back);
    const input = this.g.input;
    body.innerHTML = `<div class="cal">
      <div class="level"><i class="cross"></i><div id="bubble"></div></div>
      <div class="calside">
        <p id="calMsg">Hold your phone the way you like to play, then set neutral.</p>
        <div id="calBtns"></div>
        <div class="meter"><div id="meterFill"></div><i id="meterMark"></i></div>
        <p id="flickMsg">Flick test: snap the phone gently upwards.</p>
        <div id="calSens"></div>
      </div></div>`;
    const btns = body.querySelector('#calBtns'), msg = body.querySelector('#calMsg');
    this.meter = 0; this.flickCount = 0;
    const listen = () => {
      input.onMotionSample = (aUp, strength) => {
        this.meter = Math.max(this.meter * 0.9, aUp);
        if (strength !== null) {
          this.flickCount++;
          const h = body.querySelector('#flickMsg');
          h.textContent = `Jump ${this.flickCount} detected · strength ${Math.round(strength * 100)}%`;
          this.g.haptic(20);
          this.g.audio.jump(strength);
        }
      };
    };
    listen();
    btns.append(this.button('Set neutral position', 'primary', async b => {
      if (!input.motionActive) {
        const err = await input.enableMotion();
        if (err) { msg.textContent = err; return; }
        this.settings.controls = 'motion';
      }
      b.disabled = true; msg.textContent = 'Hold still…';
      const samples = [];
      await new Promise(done => {
        const id = setInterval(() => { if (input.gravity) samples.push({ ...input.gravity }); if (samples.length >= 24) { clearInterval(id); done(); } }, 33);
        setTimeout(() => { clearInterval(id); done(); }, 2000);
      });
      b.disabled = false;
      if (samples.length && input.calibrate(samples)) {
        this.settings.calibrated = true; this.g.persist(); this.g.haptic(30); this.g.audio.checkpoint();
        msg.textContent = 'Neutral set. Tilt and watch the bubble, then try a flick.';
      } else msg.textContent = 'No sensor data. Touch controls still work.';
    }));
    if (from === 'play' || from === 'title') btns.append(this.button('Play', 'primary', () => this.play()));
    const sens = body.querySelector('#calSens');
    this.slider(sens, 'Tilt sensitivity', 'tiltSens', 0.5, 2, 0.05, v => Math.round(v * 100) + '%');
    this.slider(sens, 'Flick sensitivity', 'flickSens', 0.5, 2, 0.05, v => Math.round(v * 100) + '%');
  }

  calibrationTick() {
    const b = $('bubble');
    if (!b) return;
    const lean = this.g.input.lean(), full = 22 / this.settings.tiltSens;
    const c = v => Math.max(-1, Math.min(1, v / full));
    b.style.transform = `translate(${c(lean.x) * 62}px, ${-c(lean.y) * 62}px)`;
    this.meter *= 0.95;
    const threshold = 5.5 / this.settings.flickSens;
    $('meterFill').style.width = Math.min(100, Math.max(0, this.meter) / 22 * 100) + '%';
    $('meterMark').style.left = Math.min(100, threshold / 22 * 100) + '%';
  }

  showOffline(off) {
    const m = el('div', 'modal');
    const h = Math.floor(off.away / 3600), min = Math.floor(off.away % 3600 / 60);
    const card = el('div', 'card', `<h2>Welcome back</h2><p>Your garden kept growing for ${h ? h + ' h ' : ''}${min} min.</p>
      <div class="big">${gem}<span id="offAmt">0</span></div>
      <p class="note">${off.capped ? `Offline storage filled after ${eco.offlineCapHours(this.save)} hours. Upgrade it to hold more.` : `Storage holds up to ${eco.offlineCapHours(this.save)} hours.`}</p>`);
    card.append(this.button('Collect', 'primary', () => { m.remove(); this.g.audio.secret(); }));
    m.append(card); document.body.append(m);
    const t0 = performance.now();
    const count = () => {
      const f = Math.min(1, (performance.now() - t0) / 1100);
      const e = card.querySelector('#offAmt');
      e.textContent = format(off.amount * (1 - Math.pow(1 - f, 3)));
      if (f < 1 && m.isConnected) requestAnimationFrame(count);
    };
    count();
  }
}

addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  if (window.game) { window.game.ui.installPrompt = e; if (window.game.ui.screen === 'title') window.game.ui.open('title'); }
});
