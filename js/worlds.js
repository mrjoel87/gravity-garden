// The four worlds. -Z is "north" (the way you face at the start).
import { Kit } from './kit.js';
import { props, scatter } from './scenery.js';

export const THEMES = {
  sky: {
    name: 'Sky Garden', blurb: 'Floating meadows and waterfalls', cost: 0, gravity: 1,
    skyTop: 0x2f86e8, skyMid: 0xbfe8ff, skyLow: 0x8fc6ee, sunDir: [0.45, 0.62, 0.35], sunColor: 0xfff0c8, clouds: 0xffffff,
    fog: [0xc6e8ff, 60, 230], sunLight: 2.5, hemi: [0xcfe9ff, 0x7fa06a, 1.15], exposure: 1.0, bloom: 0.22,
    tex: 'grass', surface: 'grass', top: 0x7bcf55, edge: 0x5fae3f, rock: 0x9a7b66, wobble: 0.07, square: 1,
    pathTex: 'stone', pathSurface: 'stone', path: 0xe9ddc4, pathSide: 0xc9a57a,
    bridgeTex: 'wood', bridgeSurface: 'wood', bridge: 0xc08a56, post: 0x8a5a36, rope: 0xe8d4a8,
    accent: 0x55e0ff, accent2: 0xffb13d, crystal: [0x4fd8ff, 0x8f7bff, 0xff7ac0, 0x6dffa8], circuit: 0xffd98a,
  },
  neon: {
    name: 'Neon Drift', blurb: 'Synthwave speedways at sunset', cost: 2500, gravity: 1,
    skyTop: 0x160a3a, skyMid: 0xd0407f, skyLow: 0x1a0630, sunDir: [0, 0.1, -1], sunColor: 0xff6aa8, synth: 1, stars: 0.7,
    fog: [0x4a1660, 55, 210], sunLight: 1.5, hemi: [0xa884ff, 0x2a0f50, 1.5], exposure: 1.05, bloom: 0.65,
    tex: 'grid', surface: 'neon', top: 0x2a2060, edge: 0x1c1448, rock: 0x231348, wobble: 0, square: 0.55, rim: 0x39f3ff,
    pathTex: 'grid', pathSurface: 'neon', path: 0x33246e, pathSide: 0xff3fd0,
    bridgeTex: 'grid', bridgeSurface: 'neon', bridge: 0x46308c, post: 0xff3fd0, rope: 0x39f3ff,
    accent: 0x39f3ff, accent2: 0xff3fd0, crystal: [0x39f3ff, 0xff3fd0, 0xffe14d, 0x9dff5a], circuit: 0x39f3ff,
  },
  zen: {
    name: 'Zen Garden', blurb: 'Blossom, bamboo and still water', cost: 9000, gravity: 1,
    skyTop: 0x7ba7d6, skyMid: 0xffdfd0, skyLow: 0xb9a8c8, sunDir: [-0.5, 0.4, 0.3], sunColor: 0xffd0a0, clouds: 0xffe9ea,
    fog: [0xf6d9d6, 50, 200], sunLight: 2.1, hemi: [0xffe6e0, 0x8a7a90, 1.15], exposure: 1.0, bloom: 0.25,
    tex: 'grass', surface: 'grass', top: 0x8db46a, edge: 0x72945a, rock: 0x77707a, wobble: 0.09, square: 0.92,
    pathTex: 'stone', pathSurface: 'stone', path: 0xc9c3bd, pathSide: 0x8d8590,
    bridgeTex: 'wood', bridgeSurface: 'wood', bridge: 0xc4513c, post: 0x8c2f24, rope: 0x3a2b30,
    accent: 0xffa8c8, accent2: 0xffd27a, crystal: [0xff9ac4, 0xffd27a, 0x8ce8d0, 0xc3a0ff], circuit: 0xffc9d8,
  },
  space: {
    name: 'Deep Space', blurb: 'Low gravity among the nebulae', cost: 30000, gravity: 0.48,
    skyTop: 0x02030f, skyMid: 0x0b0a28, skyLow: 0x050314, sunDir: [-0.4, 0.55, 0.5], sunColor: 0xbcd4ff, stars: 1.2, nebula: 0.55,
    fog: [0x0a0824, 90, 320], sunLight: 2.0, hemi: [0x8fa8ff, 0x30184a, 1.2], exposure: 1.05, bloom: 0.55,
    tex: 'panel', surface: 'metal', top: 0x9aa6cf, edge: 0x5a6494, rock: 0x3d3560, wobble: 0.02, square: 0.8, rim: 0x8f7bff,
    pathTex: 'panel', pathSurface: 'metal', path: 0x8590c0, pathSide: 0x6fe0ff,
    bridgeTex: 'panel', bridgeSurface: 'metal', bridge: 0x7d87b8, post: 0x6fe0ff, rope: 0x8f7bff,
    accent: 0x6fe0ff, accent2: 0xc08fff, crystal: [0x6fe0ff, 0xc08fff, 0xfff08a, 0xff8ab0], circuit: 0x8f7bff,
  },
};

function sky(k) {
  const home = k.island(0, 0, 0, 16);
  k.checkpoint('home', 0, 0, 5);
  props.grass(k, home, 190); props.flowers(k, home, 14); props.rocks(k, home, 7);
  for (const [x, z, s] of [[-11, -7, 1.2], [-13, 1, 0.9], [11, 9, 1.1], [7, 12, 0.85], [-9, 10, 1]]) props.tree(k, x, 0, z, s);
  k.crystalRing(0, 0.7, -1, 5, 10);
  k.crystalLine([0, 0.7, -9], [0, 0.7, -41], 14);
  props.waterfall(k, 15.5, 0, 3, 4, 16, Math.PI / 2);
  props.butterflies(k, 0, 0, 0, 9);

  // North: bridge to the meadow
  k.bridge([0, 0, -14.6], [0, 0, -30]);
  const meadow = k.island(0, 0, -44, 15);
  k.checkpoint('meadow', 0, 0, -38);
  k.mound(-5, 0, -47, 5, 1.3); k.mound(6, 0, -51, 4, 0.9);
  props.grass(k, meadow, 170); props.flowers(k, meadow, 18);
  for (const [x, z] of [[-11, -51], [10, -36], [9, -55], [-9, -35]]) props.tree(k, x, 0, z, 1.1, 0x7fcf48);
  k.crystal(-5, 2.1, -47, 1); k.crystalRing(-5, 1.2, -47, 3, 6); k.crystalLine([4, 0.7, -50], [9, 0.7, -45], 4);

  // East: slope up to the terrace
  const slope = k.track([[13, 0.02, -44], [16.5, 0.3, -44], [21, 2.4, -44], [25.5, 3.0, -44]], { width: 5 });
  k.crystalsOn(slope, 5);
  const terrace = k.island(36, 3, -44, 12);
  k.checkpoint('terrace', 33, 3, -44);
  props.grass(k, terrace, 90); props.flowers(k, terrace, 9);
  props.pine(k, 43, 3, -38, 1.2); props.pine(k, 44, 3, -48, 0.9); props.pine(k, 30, 3, -35, 1);
  k.crystalRing(36, 3.7, -44, 4, 8);

  // Stepping stones to the orchard (the first jumps)
  for (const [x, y, z, r] of [[36, 3.2, -60.2, 3], [36, 3.7, -69.4, 2.8], [36, 4.2, -78.6, 3]]) {
    k.island(x, y, z, r, { wobble: 0.03 });
    k.crystal(x, y + 0.75, z);
  }
  k.crystal(36, 4.6, -55.8); k.crystal(36, 4.9, -64.9); k.crystal(36, 5.4, -74); k.crystal(36, 5.6, -83);
  const orchard = k.island(36, 4.5, -93.5, 11);
  k.checkpoint('orchard', 36, 4.5, -90);
  props.grass(k, orchard, 90); props.flowers(k, orchard, 10);
  for (const [x, z] of [[31, -100], [38, -101], [43, -96], [42, -88], [29, -86]]) props.tree(k, x, 4.5, z, 1.05, 0xff9fc0);
  k.crystalRing(36, 5.2, -94, 4.5, 8);
  k.island(54, 5.1, -93.5, 3.6, { wobble: 0.04 });
  k.secret('sky-orchard', 54, 5.1, -93.5, 'Orchard Hideaway');
  k.crystalLine([48, 5.9, -93.5], [50, 6.1, -93.5], 2);

  // Banked sweep down to the windmill
  const sweep = k.track([[26.5, 4.5, -95], [21, 4.0, -102], [15, 2.9, -106], [9.5, 2.02, -103]], { width: 4.4 });
  k.crystalsOn(sweep, 6);
  const mill = k.island(0, 2, -100, 12);
  k.checkpoint('windmill', 4, 2, -99);
  props.grass(k, mill, 100); props.flowers(k, mill, 12);
  props.windmill(k, -4, 2, -104);
  props.waterfall(k, -11.6, 2, -101, 3.5, 18, -Math.PI / 2);
  k.crystalRing(1, 2.7, -97, 4, 7);
  k.mover([0, 0, -61.5], [0, 2, -85.4], 2.7, 16);
  k.crystalLine([0, 1.6, -66], [0, 2.8, -81], 5);

  // West: moving platform to the falls
  k.mover([-18.6, 0.0, 0], [-23.6, 0.6, 0], 2.7, 8);
  const falls = k.island(-36, 0.6, 0, 10);
  k.checkpoint('falls', -32, 0.6, 2);
  props.grass(k, falls, 90); props.flowers(k, falls, 8); props.rocks(k, falls, 9);
  props.waterfall(k, -46, 0.6, 0, 5, 20, -Math.PI / 2);
  props.waterfall(k, -36, 0.6, 10.2, 3, 14, 0);
  props.pine(k, -41, 0.6, 6, 1.3); props.pine(k, -42, 0.6, -4, 1);
  k.crystalRing(-36, 1.3, 0, 4, 8);
  // launch pad up to the sanctuary
  k.launchPad([-36, 0.6, -6.5], [-36, 12, -34], 4.5);
  k.crystal(-36, 10, -12, 1); k.crystal(-36, 15, -20); k.crystal(-36, 16, -24);
  const sanct = k.island(-36, 12, -39, 10);
  k.checkpoint('sanctuary', -36, 12, -36);
  props.grass(k, sanct, 70, 0x8fe06a); props.flowers(k, sanct, 12);
  props.crystalCluster(k, -42, 12, -42, 0x8f7bff, 1.2); props.crystalCluster(k, -30, 12, -43, 0x4fd8ff);
  k.crystalRing(-36, 12.7, -39, 4, 8);
  k.island(-52, 12.8, -39, 3.2, { wobble: 0.04 });
  k.secret('sky-sanctuary', -52, 12.8, -39, 'Sanctuary Ledge');
  // breeze lift: float up to a tiny cloud garden
  k.gravityZone(-41, 12, -34, 2.6, 12, 0.25, 14);
  k.island(-47, 20.5, -30, 4, { wobble: 0.04, top: 0xa6e88a });
  k.secret('sky-breeze', -47.5, 20.5, -30, 'Breeze Garden');
  k.crystalLine([-41, 14, -34], [-41, 21, -34], 5);
  // long banked ribbon back down to the meadow
  const ribbon = k.track([[-36, 12.02, -47.5], [-35, 11, -56], [-28, 8, -62], [-20, 4.5, -60], [-16, 2, -52], [-11.5, 0.03, -47]], { width: 4.6 });
  k.crystalsOn(ribbon, 10);

  // Hidden grotto under the south edge of home
  k.island(0, -5, 23, 4.5, { wobble: 0.05 });
  props.crystalCluster(k, -2.5, -5, 24, 0xff7ac0, 0.8);
  k.secret('sky-grotto', 1.5, -5, 24, 'South Grotto');
  k.launchPad([-1.5, -5, 21.5], [0, 0, 10], 3);

  // Shortcut: rune on the sanctuary opens a bridge from the falls back home
  k.switchRune('sc_sky', -31, 12, -41, 'Falls bridge');
  k.bridge([-15.6, 0, 6], [-26.8, 0.6, 5], { req: 'sc_sky' });

  k.course('sky-steps', 'Stepping Stones', [[36, 3, -51], [36, 3.2, -60.2], [36, 3.7, -69.4], [36, 4.2, -78.6], [36, 4.5, -90]], 120);
  k.course('sky-ribbon', 'Ribbon Run', [[-36, 12, -46], [-33, 10, -59], [-20, 4.5, -60], [-16, 2, -52], [-6, 0, -45]], 160);

  // ---- purchasable: Crystal Ridge ----
  if (k.has('sky_ridge')) {
    k.bridge([14.6, 0, 6], [30, 0, 10], { req: 'sky_ridge' });
    const ridge = k.island(40, 0, 13, 11);
    k.checkpoint('ridge', 36, 0, 12);
    props.grass(k, ridge, 80);
    for (const [x, z] of [[46, 9], [44, 20], [35, 21]]) props.crystalCluster(k, x, 0, z, 0x6dffa8, 1.1);
    k.crystalRing(40, 0.7, 13, 5, 10);
    const run = k.track([[50.5, 0.02, 13], [60, 0, 11], [66, 0.5, -2], [60, 1.5, -15], [48, 2.4, -18], [42, 3.0, -26], [39, 3.02, -33.2]], { width: 4.6 });
    k.crystalsOn(run, 16);
    k.boost(55, 0, 12, 1, -0.2, 19);
    k.course('sky-ridge', 'Ridge Circuit', [[50, 0, 13], [66, 0.5, -2], [60, 1.5, -15], [48, 2.4, -18], [39, 3, -34]], 260);
  }
  // ---- purchasable: Cloud Summit (magnetic climb) ----
  if (k.has('sky_summit')) {
    k.track([[0, 2.02, -111], [0, 2.02, -116], [0, 2.6, -121], [0, 5, -124.5], [0, 8.6, -126], [0, 11, -129], [0, 11.5, -134]],
      { width: 4.4, surface: 'magnet', color: 0x9fb6ff, side: 0x6f7fe0, bank: 0 });
    const summit = k.island(0, 11.5, -144, 11);
    k.checkpoint('summit', 0, 11.5, -140);
    props.grass(k, summit, 80, 0xa6f090); props.flowers(k, summit, 16);
    props.tree(k, -6, 11.5, -148, 1.6, 0xffd34d); props.tree(k, 7, 11.5, -147, 1.2, 0xffb13d);
    k.crystalRing(0, 12.2, -144, 5, 12); k.crystal(0, 13, -144, 1);
    k.bouncePad(5, 11.5, -140);
    k.crystalLine([5, 14, -140], [5, 16, -140], 3);
    k.launchPad([-8, 11.5, -142], [0, 2, -96], 7);
  }
  // decorations
  if (k.has('deco_balloons')) { props.balloon(k, 22, 8, -18, 0xff6f6f); props.balloon(k, -24, 15, -82, 0x55c4ff); props.balloon(k, 58, 14, -66, 0xffc94d); }
  if (k.has('deco_lanterns')) for (const [x, z] of [[-3, -13], [3, -13], [-3, -31], [3, -31], [8, 8], [-8, -4]]) props.lantern(k, x, 0, z);
  if (k.has('deco_blossom')) for (const [x, z] of [[-6, 13], [13, -2], [4, -14]]) props.tree(k, x, 0, z, 1.25, 0xffa6cc);

  k.genSpots = [[-7, 0, -6], [-9, 0, -2], [-10, 0, 3], [-6, 0, 2], [7, 0, -8], [10, 0, -4], [11, 0, 1], [7, 0, 3], [-5, 0, -10], [5, 0, -11]];
  k.mineSpots = [[-11, 0, 6], [12, 0, 5], [-12, 0, -10], [11, 0, -10], [0, 0, 13]];
  k.circuitAt = [-22, 1, 30];
  k.spawnYaw = 0;
}

function neon(k) {
  const home = k.island(0, 0, 0, 14);
  k.checkpoint('home', 0, 0, 5);
  k.crystalRing(0, 0.7, -1, 5, 10);
  props.arch(k, 0, 0, -13, 0, 0xff3fd0, 3.4);
  const straight = k.track([[0, 0.02, -13], [0, 0, -30], [0, 0, -46], [0, 0.02, -58]], { width: 6, bank: 0 });
  k.boost(0, 0, -19, 0, -1, 22); k.boost(0, 0, -44, 0, -1, 24);
  for (let z = -24; z >= -52; z -= 5) props.arch(k, 0, 0, z, 0, z % 10 ? 0x39f3ff : 0xff3fd0, 3.6);
  k.crystalsOn(straight, 12);
  k.island(0, 0, -68, 11);
  k.checkpoint('hub', 0, 0, -65);
  k.crystalRing(0, 0.7, -68, 5, 8);
  // great banked loop
  const loop = k.track([[10, 0.02, -68], [24, 0, -70], [38, 1, -60], [42, 2, -44], [34, 2.5, -30], [22, 2, -18], [16, 0.5, -6], [12.6, 0.02, 0]], { width: 5.5, bank: 1.4 });
  k.boost(20, 0, -69.4, 1, -0.1, 24);
  k.crystalsOn(loop, 22);
  k.course('neon-loop', 'Sunset Loop', [[12, 0, -68], [38, 1, -60], [34, 2.5, -30], [16, 0.5, -6]], 500);
  // jump gauntlet west
  for (const [x, y, z] of [[-18, 0.6, -68], [-28, 1.4, -68], [-38, 2.2, -68]]) { k.island(x, y, z, 3.2, { sides: 8 }); k.crystal(x, y + 0.75, z); k.crystal(x + 5, y + 2.2, z); }
  k.island(-52, 3, -68, 9);
  k.checkpoint('west', -49, 3, -68);
  k.crystalRing(-52, 3.7, -68, 4, 8);
  k.island(-66, 3.6, -68, 3, { sides: 6 }); k.secret('neon-ledge', -66, 3.6, -68, 'Afterglow Ledge');
  const drop = k.track([[-52, 3.02, -60], [-52, 2.4, -46], [-42, 1.6, -30], [-24, 0.6, -14], [-13, 0.02, -5]], { width: 5, bank: 1.3 });
  k.boost(-52, 3, -61.5, 0, 1, 20);
  k.crystalsOn(drop, 14);
  k.course('neon-hop', 'Hologram Hop', [[-10, 0, -68], [-18, 0.6, -68], [-28, 1.4, -68], [-38, 2.2, -68], [-48, 3, -68]], 600);
  // sky deck
  k.launchPad([0, 0, -76], [0, 10, -102], 4);
  k.island(0, 10, -108, 10, { sides: 8 });
  k.checkpoint('deck', 0, 10, -104);
  k.crystalRing(0, 10.7, -108, 5, 12); k.crystal(0, 11.5, -108, 1);
  props.crystalCluster(k, 6, 10, -112, 0xff3fd0, 1.3); props.crystalCluster(k, -6, 10, -112, 0x39f3ff, 1.3);
  k.mover([12, 10, -108], [26, 7, -108], 2.6, 9);
  k.island(33, 7, -108, 4, { sides: 6 }); k.secret('neon-deck', 34, 7, -108, 'Skyline Cache');
  k.launchPad([-7, 10, -106], [0, 0, -66], 4);
  k.mover([-16, 0, 6], [-24, 3, 14], 2.6, 8);
  k.island(-32, 3, 18, 6, { sides: 6 }); k.secret('neon-rooftop', -33, 3, 19, 'Rooftop Mix');
  if (k.has('neon_arena')) {
    k.bridge([8, 0, 9], [22, 0, 20]);
    k.island(32, 0, 28, 13);
    k.checkpoint('arena', 27, 0, 25);
    for (const [x, z, dx, dz] of [[32, 20, 1, 0], [40, 28, 0, 1], [32, 36, -1, 0], [24, 28, 0, -1]]) k.boost(x, 0, z, dx, dz, 20);
    k.crystalRing(32, 0.7, 28, 8, 20); k.bouncePad(32, 0, 28, 2); k.crystalLine([32, 4, 28], [32, 7, 28], 4);
  }
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996, d = 95 + (i * 17) % 60, h = 14 + (i * 23) % 46;
    const x = Math.cos(a) * d, z = -45 + Math.sin(a) * d;
    k.place('tower', () => [new k.THREE.BoxGeometry(7, 1, 7), k.std(0x1d0f40, { emissive: 0x160a38 }), false], x, -60 + h / 2, z, 1, a, null, h);
    k.place('towercap' + (i % 2), () => [new k.THREE.BoxGeometry(7.2, 0.3, 7.2), new k.THREE.MeshBasicMaterial({ color: i % 2 ? 0x39f3ff : 0xff3fd0, toneMapped: false }), false], x, -60 + h, z, 1, a);
  }
  if (k.has('deco_neonrings')) for (let i = 0; i < 6; i++) props.arch(k, -30 + i * 13, 12 + i % 3 * 3, -40 - i % 2 * 30, i, i % 2 ? 0x39f3ff : 0xffe14d, 5);
  k.genSpots = [[-6, 0, -5], [-8, 0, 0], [-7, 0, 5], [-4, 0, 9], [6, 0, -5], [8, 0, 0], [7, 0, 5], [4, 0, 9]];
  k.mineSpots = [[-10, 0, -8], [10, 0, -8], [0, 0, 11]];
  k.circuitAt = [-26, 1, 40];
}

function zen(k) {
  const stone = { surface: 'stone', tex: 'sand', top: 0xe4d8bf, edge: 0x9b9288 };
  const petals = (x, y, z, s) => props.tree(k, x, y, z, s, 0xffb7cf);
  const home = k.island(0, 0, 0, 15);
  k.checkpoint('home', 0, 0, 5);
  props.grass(k, home, 90, 0x86b060);
  petals(-10, 0, -6, 1.5); petals(10, 0, 6, 1.3); petals(-9, 0, 9, 1);
  props.bamboo(k, 11, 0, -7); props.bamboo(k, -12, 0, 2);
  props.pond(k, 7, 0, -2, 3);
  props.torii(k, 0, 0, -12);
  k.crystalRing(0, 0.7, 0, 5, 10);
  k.bridge([0, 0, -14], [0, 1, -30]);
  k.crystalLine([0, 0.8, -16], [0, 1.7, -28], 6);
  const court = k.island(0, 1, -43, 14, stone);
  k.checkpoint('court', 0, 1, -36);
  props.lantern(k, -6, 1, -35); props.lantern(k, 6, 1, -35); props.lantern(k, -6, 1, -51); props.lantern(k, 6, 1, -51);
  for (const [x, z] of [[-8, -43], [-6, -46], [8, -40]]) props.rocks(k, { x, y: 1, z, outline: court.outline.map(() => ({ x: x + 1.5, z: z + 1.5 })) }, 3, 0x6f6a72);
  k.crystalRing(0, 1.7, -43, 6, 12);
  // lily pad hops
  for (const [x, y, z] of [[18, 1.2, -43], [25, 1.4, -48], [32, 1.6, -43], [39, 1.8, -48]]) {
    k.island(x, y, z, 3.1, { wobble: 0.02 }); props.pond(k, x, y, z, 1.5); k.crystal(x, y + 0.8, z);
  }
  k.island(52, 2, -46, 9);
  k.checkpoint('tea', 49, 2, -46);
  petals(56, 2, -50, 1.4); props.bamboo(k, 57, 2, -41); props.lantern(k, 48, 2, -52);
  k.crystalRing(52, 2.7, -46, 4, 8);
  k.course('zen-lily', 'Lily Path', [[10, 1, -43], [18, 1.2, -43], [25, 1.4, -48], [32, 1.6, -43], [39, 1.8, -48], [47, 2, -46]], 1200);
  k.island(52, 2.6, -63, 3.4); k.secret('zen-moon', 52, 2.6, -63, 'Moon Viewing Stone');
  const path = k.track([[52, 2.02, -37.5], [50, 1.8, -24], [40, 1.2, -14], [28, 0.6, -10], [20, 0.2, -2], [13.8, 0.02, 0]], { width: 3.8 });
  k.crystalsOn(path, 14);
  // west water terraces
  k.track([[-13, 1.02, -43], [-20, 1.6, -43], [-27, 3.5, -40], [-32, 4, -36]], { width: 4, surface: 'wood', tex: 'wood', color: 0xc4513c });
  k.island(-38, 4, -30, 9);
  k.checkpoint('falls', -35, 4, -32);
  props.pond(k, -41, 4, -28, 3.5); props.waterfall(k, -46.6, 4, -30, 3, 18, -Math.PI / 2);
  petals(-36, 4, -24, 1.2); props.bamboo(k, -33, 4, -25);
  k.crystalRing(-38, 4.7, -30, 5, 9);
  k.mover([-38, 4, -18], [-38, 8, -6], 2.5, 10);
  k.island(-38, 8, 4, 7);
  k.checkpoint('shrine', -38, 8, 1);
  props.torii(k, -38, 8, 2); props.lantern(k, -42, 8, 6); props.lantern(k, -34, 8, 6);
  k.crystal(-38, 9.2, 6, 1); k.crystalRing(-38, 8.7, 4, 3.5, 6);
  k.island(-52, 8.6, 6, 3); k.secret('zen-shrine', -52, 8.6, 6, 'Hidden Shrine');
  const home2 = k.track([[-31.5, 8.02, 4], [-24, 6, 8], [-18, 2.5, 8], [-13.6, 0.02, 5]], { width: 3.6 });
  k.crystalsOn(home2, 6);
  k.course('zen-terrace', 'Terrace Steps', [[-13, 1, -43], [-27, 3.5, -40], [-38, 4, -26], [-38, 8, 0]], 1400);
  k.island(0, -4, 22, 4); k.secret('zen-roots', 0, -4, 23, 'Root Garden');
  k.launchPad([0, -4, 20], [0, 0, 10], 3);
  if (k.has('zen_pagoda')) {
    k.bridge([0, 1, -56.5], [0, 2, -72]);
    k.island(0, 2, -84, 13, stone);
    k.checkpoint('pagoda', 0, 2, -75);
    for (let i = 0; i < 4; i++) {
      k.mesh(new k.THREE.BoxGeometry(5 - i, 1.6, 5 - i), k.std(0xf1e6d2), 0, 2.8 + i * 2.3, -88);
      k.mesh(new k.THREE.ConeGeometry(5.2 - i * 0.9, 1, 4).rotateY(Math.PI / 4), k.std(0x3f6a70), 0, 4 + i * 2.3, -88);
    }
    petals(-9, 2, -88, 1.7); petals(9, 2, -88, 1.7);
    k.crystalRing(0, 2.7, -84, 9, 18);
  }
  if (k.has('deco_koi')) for (let i = 0; i < 5; i++) props.butterflies(k, -20 + i * 14, 1 + i % 2, -20 - i * 5, 5);
  props.butterflies(k, 0, 0, 0, 10);
  k.genSpots = [[-6, 0, -4], [-7, 0, 1], [-5, 0, 6], [5, 0, 3], [8, 0, 2], [-2, 0, 10], [3, 0, 10], [4, 0, -8]];
  k.mineSpots = [[-11, 0, -9], [11, 0, 1], [-4, 0, -10]];
  k.circuitAt = [24, 1, 26];
}

function space(k) {
  k.island(0, 0, 0, 13, { sides: 8 });
  k.checkpoint('home', 0, 0, 5);
  k.crystalRing(0, 0.7, -1, 5, 10);
  props.crystalCluster(k, -9, 0, -5, 0x6fe0ff, 1.3); props.crystalCluster(k, 9, 0, 6, 0xc08fff, 1.2);
  // long low-gravity jumps
  for (const [x, y, z, r] of [[0, 1, -25, 4.5], [8, 3, -43, 4], [0, 4.5, -59, 4.6]]) { k.island(x, y, z, r, { sides: 6 }); k.crystal(x, y + 0.8, z); }
  k.crystalLine([0, 3.5, -15], [0, 3.5, -19], 2, 1); k.crystal(4, 6, -34); k.crystal(3, 8.5, -52);
  k.island(0, 6, -85, 11, { sides: 10 });
  k.checkpoint('station', 0, 6, -80);
  k.crystalRing(0, 6.7, -85, 5, 12);
  k.course('space-leap', 'Great Leaps', [[0, 0, -11], [0, 1, -25], [8, 3, -43], [0, 4.5, -59], [0, 6, -78]], 3000);
  k.gravityZone(14, 6, -85, 4, 20, 0.12, 6, 0xc08fff);
  k.crystalLine([14, 9, -85], [14, 24, -85], 7);
  k.island(24, 22, -85, 6, { sides: 6 });
  k.checkpoint('spire', 22, 22, -85);
  k.crystalRing(24, 22.7, -85, 3, 8); k.secret('space-spire', 27, 22, -85, 'Starlight Spire');
  const slide = k.track([[24, 22.02, -79.5], [26, 20, -66], [40, 15, -55], [42, 10, -38], [30, 6, -26], [20, 2, -10], [12.4, 0.02, -2]], { width: 5, bank: 1.4 });
  k.crystalsOn(slide, 24);
  k.course('space-comet', 'Comet Slide', [[24, 22, -78], [40, 15, -55], [42, 10, -38], [20, 2, -10]], 3500);
  k.launchPad([-8, 6, -87], [-44, 10, -70], 6);
  k.island(-46, 10, -68, 8, { sides: 8 });
  k.checkpoint('outpost', -43, 10, -68);
  k.crystalRing(-46, 10.7, -68, 4, 10);
  k.mover([-46, 10, -56], [-46, 6, -36], 3, 11);
  k.island(-46, 6, -24, 7, { sides: 6 });
  k.checkpoint('relay', -43, 6, -24);
  k.bouncePad(-48, 6, -22); k.crystalLine([-48, 10, -22], [-48, 16, -22], 5);
  k.launchPad([-41, 6, -21], [-6, 0, 2], 7);
  k.island(-62, 12, -76, 3.5, { sides: 5 }); k.secret('space-far', -62, 12, -76, 'The Far Rock');
  k.island(0, 9, 30, 4, { sides: 5 }); k.secret('space-echo', 0, 9, 31, 'Echo Fragment');
  k.gravityZone(0, 0, 14, 2.5, 13, 0.15, 7);
  if (k.has('space_ring')) {
    k.track([[0, 6.02, -95], [0, 7, -108], [14, 9, -122], [0, 11, -136], [-14, 9, -122], [-3, 7, -108], [-3, 6.02, -95]], { width: 4.6, surface: 'magnet', color: 0x6f86d8, bank: 1.6 });
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; k.crystal(Math.cos(a) * 12, 9.6 + Math.sin(a) * 1.5, -121 + Math.sin(a) * 13); }
  }
  props.planet(k, 110, 30, -190, 45, '#5a3f9e', '#ff9ad0', true);
  props.planet(k, -160, 60, -90, 24, '#2f7fa8', '#b8f0ff');
  props.planet(k, -60, -90, 120, 40, '#a85a3f', '#ffd08a');
  for (let i = 0; i < 70; i++) {
    const a = i * 2.39996, d = 55 + (i * 19) % 70;
    k.place('asteroid', () => [new k.THREE.DodecahedronGeometry(1.4, 0), k.std(0x5a5078, { flatShading: true }), false], Math.cos(a) * d, -30 + (i * 13) % 55, -50 + Math.sin(a) * d, 0.4 + (i % 7) * 0.3, i);
  }
  if (k.has('deco_beacons')) for (const [x, y, z] of [[-10, 0, -8], [10, 0, -8], [-8, 6, -92], [8, 6, -92]]) props.lantern(k, x, y, z, 0x6fe0ff);
  k.genSpots = [[-6, 0, -5], [-8, 0, 0], [-6, 0, 5], [6, 0, -5], [8, 0, 0], [5, 0, 7], [-3, 0, 9]];
  k.mineSpots = [[-9, 0, 6], [9, 0, -6], [0, 0, -10]];
  k.circuitAt = [-30, 1, 22];
}

const BUILDERS = { sky, neon, zen, space };

/** Purchasable expansions and decorations, per world. */
export const EXPANSIONS = {
  sky: [
    { id: 'sky_ridge', name: 'Crystal Ridge', desc: 'New island and the Ridge Circuit course', cost: 350 },
    { id: 'sky_summit', name: 'Cloud Summit', desc: 'Magnetic climb north of the windmill', cost: 1800 },
    { id: 'deco_lanterns', name: 'Garden Lanterns', desc: 'Warm lights along the paths', cost: 150, deco: true },
    { id: 'deco_balloons', name: 'Hot Air Balloons', desc: 'Drifting overhead', cost: 600, deco: true },
    { id: 'deco_blossom', name: 'Blossom Trees', desc: 'Pink blooms at home', cost: 900, deco: true },
  ],
  neon: [
    { id: 'neon_arena', name: 'Boost Arena', desc: 'A new playground of speed pads', cost: 6000 },
    { id: 'deco_neonrings', name: 'Sky Halos', desc: 'Giant neon arches', cost: 2500, deco: true },
  ],
  zen: [
    { id: 'zen_pagoda', name: 'Pagoda Isle', desc: 'A new island north of the courtyard', cost: 16000 },
    { id: 'deco_koi', name: 'Butterfly Grove', desc: 'Flutters everywhere', cost: 4000, deco: true },
  ],
  space: [
    { id: 'space_ring', name: 'Magnet Halo', desc: 'A magnetic ring course', cost: 50000 },
    { id: 'deco_beacons', name: 'Star Beacons', desc: 'Guiding lights', cost: 10000, deco: true },
  ],
};

export function buildWorld(id, save, THREE) {
  const theme = THEMES[id];
  const kit = new Kit(theme, save, id.length * 1013);
  kit.THREE = THREE;
  kit.id = id;
  BUILDERS[id](kit);
  kit.killY = kit.minY - 14;
  return kit;
}

export { scatter };
