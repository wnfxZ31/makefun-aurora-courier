// Aurora Courier — Night Mail Run
// A complete arcade flight game in one static page: fly a red ski-plane through
// eight glowing mail gates over a moonlit arctic valley — frozen lake, pine
// forest, a lamplit village, wind turbines and drifting balloons under the
// aurora — then land gently on the ice strip at Lumen Field.
// No libraries, no network: a small software 3D renderer on a 2D canvas,
// a full instrument panel, and a synthesised WebAudio soundscape.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let W = 1440, H = 810, DPR = 1;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize); resize();

// ---------- small math helpers ----------
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
function angNorm(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rng = mulberry(20261220);

// ---------- the valley ----------
// World units are metres. x east, z south, y up. Heading 0 = north (-z).
const LAKE = { x: 420, z: 240, rx: 1250, rz: 880 };          // frozen lake, east of the village
const VILLAGE = { x: -780, z: 420 };
const RUNWAY = { x: 420, z: 240, len: 620, wid: 46, hdg: 0 }; // ice strip on the lake, heading north

function ridge(x, z) {
  // Layered sine ridges: cheap, smooth, deterministic mountains.
  return Math.sin(x * 0.0016 + z * 0.0009) * 150
       + Math.sin(x * 0.0042 - z * 0.0028 + 1.7) * 82
       + Math.sin((x + z) * 0.0091 + 4.2) * 34
       + Math.sin(x * 0.021 - z * 0.016) * 11;
}
function smoothstep(a, b, v) { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

function groundHeight(x, z) {
  const side = smoothstep(950, 2400, Math.abs(x + 120));            // valley walls east & west
  const ends = smoothstep(2100, 3300, Math.abs(z - 100));           // and far north / south
  let h = 26 + ridge(x, z) * (0.22 + side * 1.5 + ends) + side * side * 620 + ends * ends * 480;
  h += Math.max(0, Math.sin(x * 0.00045 + 2.1)) * Math.max(0, Math.sin(z * 0.0005)) * 260 * side;
  // Frozen lake: flatten to ice level inside the ellipse.
  const ld = ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2;
  if (ld < 1.35) h = lerp(3, h, smoothstep(0.82, 1.35, ld));
  // Village bench and the mail-field clearing stay gentle.
  const vd = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  if (vd < 620) h = lerp(34, h, smoothstep(300, 620, vd));
  return h;
}
function isIce(x, z) {
  return ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2 < 0.86;
}

// Mail gates: a tour of the valley, each a glowing ring between two pylons.
const GATES = [
  { x: 420,   z: -520,  y: 215, name: 'Lake Gate' },
  { x: -260,  z: -980,  y: 300, name: 'Pine Pass' },
  { x: -1080, z: -420,  y: 360, name: 'Village Lights' },
  { x: -760,  z: 430,   y: 240, name: 'Clock Tower' },
  { x: -60,   z: 1120,  y: 310, name: 'Turbine Ridge' },
  { x: 900,   z: 1080,  y: 265, name: 'Balloon Drift' },
  { x: 1420,  z: 160,   y: 330, name: 'Aurora Shelf' },
  { x: 760,   z: -760,  y: 245, name: 'Homeward' },
];
const GATE_R = 46;

// Aurora shards: optional pickups strung between the gates.
const shards = [];
for (let i = 0; i < GATES.length; i++) {
  const a = GATES[i], b = GATES[(i + 1) % GATES.length];
  for (const t of [0.34, 0.58, 0.82]) {
    shards.push({
      x: lerp(a.x, b.x, t) + (rng() - 0.5) * 160,
      z: lerp(a.z, b.z, t) + (rng() - 0.5) * 160,
      y: lerp(a.y, b.y, t) + 26 + rng() * 50, taken: false, spin: rng() * TAU,
    });
  }
}

// Scenery, placed once with the seeded rng.
const pines = [], chalets = [], balloons = [], turbines = [], lamps = [], clouds = [], stars = [];
for (let i = 0; i < 2600 && pines.length < 1500; i++) {
  const x = (rng() - 0.5) * 5200, z = (rng() - 0.5) * 5200 + 100;
  const h = groundHeight(x, z);
  if (isIce(x, z) || h > 430 || Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 300) continue;
  pines.push({ x, z, h, s: 0.75 + rng() * 0.9, tone: rng() });
}
for (let i = 0; i < 110; i++) {
  const a = rng() * TAU, r = 60 + Math.pow(rng(), 0.7) * 430;
  const x = VILLAGE.x + Math.cos(a) * r, z = VILLAGE.z + Math.sin(a) * r * 0.8;
  chalets.push({ x, z, h: groundHeight(x, z), w: 16 + rng() * 14, d: 14 + rng() * 10,
                 ht: 10 + rng() * 8, rot: Math.round(rng() * 3) * Math.PI / 2 + (rng() - 0.5) * 0.3,
                 roof: rng(), lit: 0.55 + rng() * 0.45 });
}
for (let i = 0; i < 46; i++) {
  const a = i / 46 * TAU, r = 120 + (i % 5) * 85;
  const x = VILLAGE.x + Math.cos(a) * r, z = VILLAGE.z + Math.sin(a) * r * 0.8;
  lamps.push({ x, z, h: groundHeight(x, z) });
}
const BALLOON_COLOURS = [['#e2483d', '#f6e7c8'], ['#2e7fc2', '#f2f7fb'], ['#7a4fc9', '#ffd9ec'],
                         ['#1f9d7a', '#fff3c4'], ['#e8871e', '#fdeeda'], ['#c22e6d', '#ffe3ee']];
for (let i = 0; i < 6; i++) {
  balloons.push({ x: -900 + rng() * 2400, z: -1100 + rng() * 2400, y: 330 + rng() * 190,
                  r: 30 + rng() * 14, c: BALLOON_COLOURS[i], drift: rng() * TAU, bob: rng() * TAU });
}
for (let i = 0; i < 5; i++) {
  const x = -320 + i * 210, z = 1330 + Math.sin(i * 1.9) * 130;
  turbines.push({ x, z, h: groundHeight(x, z), phase: rng() * TAU });
}
for (let i = 0; i < 26; i++) {
  clouds.push({ x: (rng() - 0.5) * 5600, z: (rng() - 0.5) * 5600, y: 560 + rng() * 320,
                s: 190 + rng() * 330, a: 0.05 + rng() * 0.09 });
}
for (let i = 0; i < 340; i++) stars.push({ a: rng() * TAU, e: Math.pow(rng(), 1.6) * 1.25 + 0.05, s: 0.6 + rng() * 1.7, tw: rng() * TAU });

// ---------- game state ----------
const plane = {};
let mode = 'menu';            // menu | flying | paused | done | crashed
let camMode = 0;              // 0 chase, 1 cockpit, 2 orbit
let gateIdx = 0, gateBest = Infinity, score = 0, shardsGot = 0, elapsed = 0, msg = '', msgT = 0, msgSub = '';
let wind = 5.1, gust = 1.3, buffet = 0, result = null, simT = 0, menuT = 0;
const keys = {};
let mouseDrag = null;

function resetFlight() {
  // Start on final for the first gate, northbound over the ice.
  Object.assign(plane, {
    x: RUNWAY.x, z: RUNWAY.z + 980, y: 240, hdg: 0, pitch: 0.02, roll: 0,
    speed: 62, throttle: 0.72, flaps: false, brakes: false, vy: 0, prop: 0,
    onGround: false, stall: false,
  });
  gateIdx = 0; gateBest = Infinity; score = 0; shardsGot = 0; elapsed = 0; result = null;
  for (const s of shards) s.taken = false;
  say('Night mail run', 'Thread the eight glowing gates, then land on the ice at Lumen Field.');
}
function say(main, sub) { msg = main; msgSub = sub || ''; msgT = 3.4; }

// ---------- input ----------
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys[k] = true; keys[e.key] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  ensureAudio();
  if (mode === 'menu' && (k === 'enter' || k === ' ')) startRun();
  else if ((mode === 'done' || mode === 'crashed') && (k === 'enter' || k === 'r')) startRun();
  else if (k === 'p' && (mode === 'flying' || mode === 'paused')) mode = mode === 'flying' ? 'paused' : 'flying';
  else if (k === 'c') { camMode = (camMode + 1) % 3; say(['Chase camera', 'Cockpit camera', 'Orbit camera'][camMode], ''); }
  else if (k === 'f' && mode === 'flying') { plane.flaps = !plane.flaps; say(plane.flaps ? 'Flaps down' : 'Flaps up', plane.flaps ? 'Slower stall, more drag.' : ''); }
  else if (k === 'm') { muted = !muted; say(muted ? 'Sound off' : 'Sound on', ''); }
  else if (k === 'r' && mode === 'flying') startRun();
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; keys[e.key] = false; });
canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  if (mode === 'menu') { startRun(); return; }
  if (mode === 'done' || mode === 'crashed') { startRun(); return; }
  mouseDrag = { x: e.clientX, y: e.clientY };
});
window.addEventListener('pointermove', (e) => {
  if (!mouseDrag || mode !== 'flying') return;
  plane.roll = clamp(plane.roll + (e.clientX - mouseDrag.x) * 0.0035, -1.15, 1.15);
  plane.pitch = clamp(plane.pitch - (e.clientY - mouseDrag.y) * 0.0028, -0.62, 0.62);
  mouseDrag = { x: e.clientX, y: e.clientY };
});
window.addEventListener('pointerup', () => { mouseDrag = null; });

function startRun() { resetFlight(); mode = 'flying'; ensureAudio(); }

// ---------- audio: engine, wind, chimes, an aurora pad ----------
let AC = null, engOsc = null, engGain = null, windGain = null, windFilter = null, muted = false;
function ensureAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    const master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination);
    engOsc = AC.createOscillator(); engOsc.type = 'sawtooth'; engOsc.frequency.value = 62;
    const engFilter = AC.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 420;
    engGain = AC.createGain(); engGain.gain.value = 0;
    engOsc.connect(engFilter).connect(engGain).connect(master); engOsc.start();
    const len = AC.sampleRate * 2, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
    const noise = AC.createBufferSource(); noise.buffer = buf; noise.loop = true;
    windFilter = AC.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    windGain = AC.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(master); noise.start();
    // Slow aurora pad: two detuned triangles through a gentle lowpass.
    for (const f of [196, 294, 392]) {
      const o = AC.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const g = AC.createGain(); g.gain.value = 0.012;
      const lfo = AC.createOscillator(); lfo.frequency.value = 0.05 + f / 9000;
      const lg = AC.createGain(); lg.gain.value = 0.008;
      lfo.connect(lg).connect(g.gain); o.connect(g).connect(master); o.start(); lfo.start();
    }
  } catch (_) { AC = null; }
}
function chime(notes, vol = 0.16) {
  if (!AC || muted) return;
  notes.forEach((f, i) => {
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + i * 0.09;
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + 0.75);
  });
}
function thud(vol = 0.3) {
  if (!AC || muted) return;
  const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
  o.type = 'sine'; o.frequency.setValueAtTime(88, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.35);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t + 0.45);
}

// ---------- flight model ----------
function step(dt) {
  simT += dt;
  if (msgT > 0) msgT -= dt;
  for (const b of balloons) {
    b.drift += dt * 0.012; b.bob += dt * 0.5;
    b.x += Math.sin(b.drift) * dt * 3.2; b.z += Math.cos(b.drift * 0.8) * dt * 2.4;
  }
  if (mode === 'menu') { menuT += dt; return; }
  if (mode !== 'flying') return;
  elapsed += dt;

  const pitchIn = (keys['arrowdown'] ? 1 : 0) - (keys['arrowup'] ? 1 : 0);
  const rollIn = (keys['arrowright'] || keys['d'] ? 1 : 0) - (keys['arrowleft'] || keys['a'] ? 1 : 0);
  if (pitchIn) plane.pitch = clamp(plane.pitch + pitchIn * dt * 0.85, -0.62, 0.62);
  else plane.pitch = lerp(plane.pitch, 0.01, dt * 0.55);
  if (rollIn) plane.roll = clamp(plane.roll + rollIn * dt * 1.9, -1.15, 1.15);
  else plane.roll = lerp(plane.roll, 0, dt * 1.5);
  if (keys['w']) plane.throttle = clamp(plane.throttle + dt * 0.55, 0, 1);
  if (keys['s']) plane.throttle = clamp(plane.throttle - dt * 0.55, 0, 1);
  plane.brakes = !!keys['b'];
  const rudder = (keys['e'] ? 1 : 0) - (keys['q'] ? 1 : 0);

  // Arctic crosswind with slow gusts.
  wind = 4.5 + Math.sin(simT * 0.11) * 2.4;                 // m/s, from the west
  gust = Math.max(0, Math.sin(simT * 0.53) * Math.sin(simT * 0.071)) * 3.4;

  const stallSpeed = plane.flaps ? 26 : 32;
  plane.stall = plane.speed < stallSpeed && !plane.onGround;
  if (plane.stall) { plane.pitch = lerp(plane.pitch, -0.34, dt * 1.6); buffet = Math.min(1, buffet + dt * 3); }
  else buffet = Math.max(0, buffet - dt * 2.5);

  const thrust = plane.throttle * 15.5;
  const drag = 0.00155 * plane.speed * plane.speed + (plane.flaps ? 1.5 : 0) + (plane.brakes ? 2.6 : 0);
  plane.speed = clamp(plane.speed + (thrust - drag - Math.sin(plane.pitch) * 9.8) * dt, 8, 118);
  plane.hdg = angNorm(plane.hdg + (Math.tan(plane.roll) * 9.8 / Math.max(plane.speed, 24) + rudder * 0.16) * dt);
  plane.prop += dt * (6 + plane.throttle * 46);

  const fx = Math.sin(plane.hdg), fz = -Math.cos(plane.hdg);
  const climb = Math.sin(plane.pitch) * plane.speed - (plane.stall ? 7.5 : 0);
  plane.vy = lerp(plane.vy, climb, dt * 2.2);
  plane.x += (fx * Math.cos(plane.pitch) * plane.speed + wind + gust) * dt;
  plane.z += (fz * Math.cos(plane.pitch) * plane.speed) * dt;
  plane.y += plane.vy * dt;
  plane.x = clamp(plane.x, -3400, 3400); plane.z = clamp(plane.z, -3400, 3400);
  plane.y = Math.min(plane.y, 1250);

  // Gates, in order. Score by how close to the ring centre you pass.
  if (gateIdx < GATES.length) {
    const g = GATES[gateIdx];
    const d = Math.hypot(plane.x - g.x, plane.y - g.y, plane.z - g.z);
    if (d < GATE_R + 6) gateBest = Math.min(gateBest, d);
    if (gateBest < GATE_R + 6 && d >= GATE_R + 6) {
      const centred = 1 - clamp(gateBest / (GATE_R + 6), 0, 1);
      gateBest = Infinity;
      const pts = 400 + Math.round(centred * 600);
      score += pts; gateIdx++;
      chime([660, 880, 1320]);
      if (gateIdx < GATES.length) say(`Gate ${gateIdx} of 8 — ${g.name}`, `+${pts} · next: ${GATES[gateIdx].name}, follow the teal beacon.`);
      else say('All mail delivered!', `+${pts} · now land on the lit ice strip at Lumen Field, heading north.`);
    }
  }
  for (const s of shards) {
    if (!s.taken && Math.hypot(plane.x - s.x, plane.y - s.y, plane.z - s.z) < 30) {
      s.taken = true; shardsGot++; score += 150; chime([1560, 2090], 0.1);
      say('Aurora shard', '+150');
    }
  }

  // Ground contact: a gentle touchdown on the ice strip finishes the run.
  const gh = groundHeight(plane.x, plane.z);
  if (plane.y <= gh + 3.2) {
    const onStrip = Math.abs(plane.x - RUNWAY.x) < RUNWAY.wid / 2 + 14
      && Math.abs(plane.z - RUNWAY.z) < RUNWAY.len / 2
      && Math.abs(angNorm(plane.hdg)) < 0.42;
    const gentle = plane.vy > -8 && plane.speed < 62 && Math.abs(plane.roll) < 0.4;
    if (gateIdx >= GATES.length && onStrip && gentle) {
      plane.y = gh + 3.2; plane.onGround = true;
      const sinkBonus = Math.round(clamp((8 + plane.vy) / 8, 0, 1) * 800);
      const timeBonus = Math.max(0, Math.round(2400 - elapsed * 6));
      score += 1000 + sinkBonus + timeBonus;
      const stars = score >= 9500 ? 3 : score >= 7200 ? 2 : 1;
      result = { stars, sinkBonus, timeBonus };
      mode = 'done'; thud(0.22); chime([523, 659, 784, 1046], 0.18);
    } else if (onStrip && gentle && plane.speed < 40) {
      plane.y = gh + 3.2; plane.onGround = true; plane.speed = Math.max(0, plane.speed - dt * 9);
      if (plane.throttle > 0.55) { plane.onGround = false; plane.y += 2; }  // touch and go
    } else {
      mode = 'crashed'; thud(0.45);
      result = { reason: gateIdx < GATES.length ? 'The mail is still aboard — the gates come first.'
        : !onStrip ? 'That was not the lit ice strip at Lumen Field.'
        : 'Too fast or sinking too hard for the skis.' };
    }
  } else plane.onGround = false;

  if (AC && engGain) {
    const on = muted ? 0 : 1;
    engOsc.frequency.value = 48 + plane.throttle * 74 + plane.speed * 0.16;
    engGain.gain.value = on * (0.028 + plane.throttle * 0.05);
    windGain.gain.value = on * clamp(plane.speed / 900, 0.01, 0.11);
    windFilter.frequency.value = 420 + plane.speed * 9;
  }
}

// ---------- renderer ----------
let cam = { x: 0, y: 300, z: 900, hdg: 0, pitch: 0, roll: 0 };
let basis = null, focal = 900;
const MOON = { a: -0.72, e: 0.62 };   // azimuth / elevation of the moon

function updateCamera() {
  if (mode === 'menu') {
    const a = menuT * 0.045 + 2.4;
    cam = { x: Math.cos(a) * 980 + 120, y: 390 + Math.sin(menuT * 0.13) * 40, z: Math.sin(a) * 980 + 160,
            hdg: angNorm(Math.atan2(-(cam.x - 60), (cam.z - 60)) + Math.PI), pitch: -0.10, roll: 0.05 };
    // Look at the lake and village: derive heading from the view direction.
    const dx = 40 - cam.x, dz = 160 - cam.z;
    cam.hdg = Math.atan2(dx, -dz);
    return;
  }
  const fx = Math.sin(plane.hdg), fz = -Math.cos(plane.hdg);
  if (camMode === 1) {
    cam = { x: plane.x + fx * 4, y: plane.y + 3.4, z: plane.z + fz * 4,
            hdg: plane.hdg, pitch: plane.pitch, roll: plane.roll };
  } else if (camMode === 2) {
    const a = simT * 0.22;
    cam = { x: plane.x + Math.cos(a) * 85, y: plane.y + 26, z: plane.z + Math.sin(a) * 85,
            hdg: Math.atan2(plane.x - (plane.x + Math.cos(a) * 85), -(plane.z - (plane.z + Math.sin(a) * 85))),
            pitch: -0.16, roll: 0 };
  } else {
    const back = 34 + plane.speed * 0.10;
    cam = { x: plane.x - fx * back, y: plane.y + 9 - plane.pitch * 16, z: plane.z - fz * back,
            hdg: plane.hdg, pitch: plane.pitch * 0.62 - 0.075, roll: plane.roll * 0.52 };
  }
  if (buffet > 0) { cam.y += (Math.random() - 0.5) * buffet * 1.6; cam.roll += (Math.random() - 0.5) * buffet * 0.03; }
}
function makeBasis() {
  const ch = Math.cos(cam.hdg), sh = Math.sin(cam.hdg);
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
  // forward, right, up (before roll), then roll right/up around forward.
  const f = { x: sh * cp, y: sp, z: -ch * cp };
  let r = { x: ch, y: 0, z: sh };
  let u = { x: -sh * sp, y: cp, z: ch * sp };
  const r2 = { x: r.x * cr + u.x * sr, y: r.y * cr + u.y * sr, z: r.z * cr + u.z * sr };
  const u2 = { x: u.x * cr - r.x * sr, y: u.y * cr - r.y * sr, z: u.z * cr - r.z * sr };
  basis = { f, r: r2, u: u2 };
  focal = H * 1.12;
}
function project(x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const cz = dx * basis.f.x + dy * basis.f.y + dz * basis.f.z;
  if (cz < 2.2) return null;
  const cx = dx * basis.r.x + dy * basis.r.y + dz * basis.r.z;
  const cy = dx * basis.u.x + dy * basis.u.y + dz * basis.u.z;
  return { x: W / 2 + (cx / cz) * focal, y: H / 2 - (cy / cz) * focal, z: cz, s: focal / cz };
}

// Triangle queue, painter-sorted far to near each frame.
let tris = [];
function tri(a, b, c, fill) {
  const pa = project(a[0], a[1], a[2]), pb = project(b[0], b[1], b[2]), pc = project(c[0], c[1], c[2]);
  if (!pa || !pb || !pc) return;
  if ((pa.x < -80 && pb.x < -80 && pc.x < -80) || (pa.x > W + 80 && pb.x > W + 80 && pc.x > W + 80)
   || (pa.y < -80 && pb.y < -80 && pc.y < -80) || (pa.y > H + 80 && pb.y > H + 80 && pc.y > H + 80)) return;
  tris.push({ pa, pb, pc, fill, d: (pa.z + pb.z + pc.z) / 3 });
}
function quad(a, b, c, d, fill) { tri(a, b, c, fill); tri(a, c, d, fill); }
function flushTris() {
  tris.sort((p, q) => q.d - p.d);
  for (const t of tris) {
    ctx.fillStyle = t.fill;
    ctx.beginPath(); ctx.moveTo(t.pa.x, t.pa.y); ctx.lineTo(t.pb.x, t.pb.y); ctx.lineTo(t.pc.x, t.pc.y);
    ctx.closePath(); ctx.fill();
  }
  tris = [];
}
const FOG = [26, 42, 78];
function shade(rgb, light, dist) {
  const fog = clamp((dist - 550) / 2600, 0, 0.88);
  const r = Math.round(lerp(rgb[0] * light, FOG[0], fog));
  const g = Math.round(lerp(rgb[1] * light, FOG[1], fog));
  const b = Math.round(lerp(rgb[2] * light, FOG[2], fog));
  return `rgb(${r},${g},${b})`;
}
const MOON_DIR = (() => {
  const ce = Math.cos(MOON.e);
  return { x: Math.sin(MOON.a) * ce, y: Math.sin(MOON.e), z: -Math.cos(MOON.a) * ce };
})();

function drawSky() {
  const horizonY = H / 2 + Math.tan(-cam.pitch) * focal * 0.92;
  const g = ctx.createLinearGradient(0, 0, 0, Math.max(H, horizonY + 200));
  g.addColorStop(0, '#050a24'); g.addColorStop(0.42, '#0d1d47');
  g.addColorStop(0.72, '#1c3a6e'); g.addColorStop(0.92, '#3d6a8f'); g.addColorStop(1, '#7fa3b8');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // Stars (fixed on the celestial sphere, twinkling).
  for (const s of stars) {
    const rel = angNorm(s.a - cam.hdg);
    if (Math.abs(rel) > 1.25) continue;
    const x = W / 2 + Math.tan(rel) * focal;
    const y = horizonY - Math.tan(s.e - cam.pitch) * focal * 0.8;
    if (y < -4 || y > horizonY) continue;
    const tw = 0.55 + 0.45 * Math.sin(simT * 2.2 + s.tw);
    ctx.fillStyle = `rgba(235,242,255,${(0.35 + 0.6 * tw) * clamp(1 - s.e, 0.25, 1)})`;
    ctx.beginPath(); ctx.arc(x, y, s.s, 0, TAU); ctx.fill();
  }
  // Moon with a halo.
  const mRel = angNorm(MOON.a - cam.hdg);
  if (Math.abs(mRel) < 1.3) {
    const mx = W / 2 + Math.tan(mRel) * focal;
    const my = horizonY - Math.tan(MOON.e - cam.pitch) * focal * 0.8;
    const halo = ctx.createRadialGradient(mx, my, 8, mx, my, 150);
    halo.addColorStop(0, 'rgba(220,232,255,0.55)'); halo.addColorStop(1, 'rgba(220,232,255,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(mx, my, 150, 0, TAU); ctx.fill();
    ctx.fillStyle = '#eef3ff'; ctx.beginPath(); ctx.arc(mx, my, 27, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(178,196,228,0.5)';
    for (const [ox, oy, r] of [[-8, -4, 6], [7, 8, 4.5], [10, -10, 3.5], [-3, 12, 3]]) {
      ctx.beginPath(); ctx.arc(mx + ox, my + oy, r, 0, TAU); ctx.fill();
    }
  }
  // Aurora: three flowing ribbons with vertical light rays.
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const ribbons = [
    { base: 0.30, amp: 0.034, col: '64,255,170', a: 0.095, ph: 0 },
    { base: 0.40, amp: 0.042, col: '46,220,200', a: 0.075, ph: 2.1 },
    { base: 0.52, amp: 0.030, col: '150,110,255', a: 0.055, ph: 4.4 },
  ];
  for (const rb of ribbons) {
    for (let pass = 0; pass < 3; pass++) {
      ctx.beginPath();
      const lift = pass * H * 0.045;
      for (let x = -40; x <= W + 40; x += 13) {
        const u = x / W;
        const wave = Math.sin(u * 5.2 + simT * 0.16 + rb.ph) * rb.amp
                   + Math.sin(u * 11.7 - simT * 0.09 + rb.ph * 2) * rb.amp * 0.45;
        const y = horizonY - (rb.base + wave) * H - lift + cam.pitch * H * 0.35;
        if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (let x = W + 40; x >= -40; x -= 13) {
        const u = x / W;
        const wave = Math.sin(u * 5.2 + simT * 0.16 + rb.ph) * rb.amp
                   + Math.sin(u * 11.7 - simT * 0.09 + rb.ph * 2) * rb.amp * 0.45;
        const rays = 0.90 + 0.10 * Math.sin(u * 64 + simT * 0.7 + rb.ph);
        const y = horizonY - (rb.base + wave) * H - lift + cam.pitch * H * 0.35 + H * 0.13 * rays;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      const fade = ctx.createLinearGradient(0, horizonY - H * 0.75, 0, horizonY - H * 0.1);
      fade.addColorStop(0, `rgba(${rb.col},0)`);
      fade.addColorStop(0.55, `rgba(${rb.col},${rb.a * (1 - pass * 0.28)})`);
      fade.addColorStop(1, `rgba(${rb.col},0)`);
      ctx.fillStyle = fade; ctx.fill();
    }
  }
  ctx.restore();
}

function terrainColour(x, z, h, slope) {
  if (isIce(x, z)) return [138, 178, 206];
  if (h > 400 || slope > 0.85) return h > 560 ? [198, 214, 234] : [122, 140, 170];
  if (h > 250) return [168, 188, 214];
  if (h > 120) return [116, 146, 176];
  return [84, 118, 148];
}
function drawTerrain() {
  const step = 72, R = 2850;
  const cx = Math.round(cam.x / step) * step, cz = Math.round(cam.z / step) * step;
  for (let gz = cz - R; gz < cz + R; gz += step) {
    for (let gx = cx - R; gx < cx + R; gx += step) {
      const dx = gx - cam.x, dz = gz - cam.z;
      if (dx * dx + dz * dz > R * R) continue;
      // Skip cells entirely behind the camera.
      if (dx * basis.f.x + dz * basis.f.z < -260) continue;
      const h00 = groundHeight(gx, gz), h10 = groundHeight(gx + step, gz);
      const h01 = groundHeight(gx, gz + step), h11 = groundHeight(gx + step, gz + step);
      const mx = gx + step / 2, mz = gz + step / 2, mh = (h00 + h10 + h01 + h11) / 4;
      const nx = (h00 + h01 - h10 - h11) / (2 * step), nz = (h00 + h10 - h01 - h11) / (2 * step);
      const inv = 1 / Math.hypot(nx, 1, nz);
      const light = 0.46 + 0.56 * Math.max(0, (-nx * MOON_DIR.x + MOON_DIR.y - nz * MOON_DIR.z) * inv);
      const slope = Math.hypot(nx, nz);
      const dist = Math.hypot(mx - cam.x, mz - cam.z);
      const fill = shade(terrainColour(mx, mz, mh, slope), light, dist);
      quad([gx, h00, gz], [gx + step, h10, gz], [gx + step, h11, gz + step], [gx, h01, gz + step], fill);
    }
  }
}

// ---------- scenery objects (queued as triangles) ----------
function box(x, y, z, w, h, d, rot, cols) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const P = (lx, ly, lz) => [x + lx * c - lz * s, y + ly, z + lx * s + lz * c];
  const hw = w / 2, hd = d / 2;
  quad(P(-hw, 0, hd), P(hw, 0, hd), P(hw, h, hd), P(-hw, h, hd), cols[0]);        // south
  quad(P(hw, 0, -hd), P(-hw, 0, -hd), P(-hw, h, -hd), P(hw, h, -hd), cols[1]);    // north
  quad(P(hw, 0, hd), P(hw, 0, -hd), P(hw, h, -hd), P(hw, h, hd), cols[2]);        // east
  quad(P(-hw, 0, -hd), P(-hw, 0, hd), P(-hw, h, hd), P(-hw, h, -hd), cols[3]);    // west
  return P;
}
function drawObjects() {
  const near = (x, z, r) => Math.hypot(x - cam.x, z - cam.z) < r
    && (x - cam.x) * basis.f.x + (z - cam.z) * basis.f.z > -300;

  // Pine forest: two stacked cones and a trunk, snow-dusted tips.
  for (const p of pines) {
    if (!near(p.x, p.z, 2100)) continue;
    const dist = Math.hypot(p.x - cam.x, p.z - cam.z);
    const green = shade([26 + p.tone * 22, 74 + p.tone * 34, 66 + p.tone * 26], 0.85, dist);
    const snow = shade([210, 226, 240], 0.95, dist);
    const h1 = 17 * p.s, r1 = 6.4 * p.s;
    for (let i = 0; i < 5; i++) {
      const a1 = i / 5 * TAU + p.tone * 3, a2 = (i + 1) / 5 * TAU + p.tone * 3;
      tri([p.x + Math.cos(a1) * r1, p.h + 2, p.z + Math.sin(a1) * r1],
          [p.x + Math.cos(a2) * r1, p.h + 2, p.z + Math.sin(a2) * r1],
          [p.x, p.h + h1, p.z], green);
      tri([p.x + Math.cos(a1) * r1 * 0.58, p.h + h1 * 0.52, p.z + Math.sin(a1) * r1 * 0.58],
          [p.x + Math.cos(a2) * r1 * 0.58, p.h + h1 * 0.52, p.z + Math.sin(a2) * r1 * 0.58],
          [p.x, p.h + h1 * 1.34, p.z], i % 2 ? green : snow);
    }
  }

  // Chalets with snow roofs; lit windows are added in the glow pass.
  for (const c of chalets) {
    if (!near(c.x, c.z, 2300)) continue;
    const dist = Math.hypot(c.x - cam.x, c.z - cam.z);
    const wall = shade([104, 78, 62], 0.8, dist), wallD = shade([82, 60, 48], 0.8, dist);
    const roofC = c.roof > 0.5 ? shade([150, 52, 48], 0.85, dist) : shade([70, 84, 110], 0.85, dist);
    const snowC = shade([232, 240, 250], 1.0, dist);
    const P = box(c.x, c.h - 1, c.z, c.w, c.ht, c.d, c.rot, [wall, wallD, wallD, wall]);
    const rh = c.ht * 0.62, ov = 2.6;
    quad(P(-c.w / 2 - ov, c.ht, c.d / 2 + ov), P(c.w / 2 + ov, c.ht, c.d / 2 + ov), P(c.w / 2 + ov, c.ht + rh, 0), P(-c.w / 2 - ov, c.ht + rh, 0), roofC);
    quad(P(c.w / 2 + ov, c.ht, -c.d / 2 - ov), P(-c.w / 2 - ov, c.ht, -c.d / 2 - ov), P(-c.w / 2 - ov, c.ht + rh, 0), P(c.w / 2 + ov, c.ht + rh, 0), roofC);
    quad(P(-c.w / 2 - ov, c.ht + rh, -1.6), P(c.w / 2 + ov, c.ht + rh, -1.6), P(c.w / 2 + ov, c.ht + rh, 1.6), P(-c.w / 2 - ov, c.ht + rh, 1.6), snowC);
    tri(P(-c.w / 2, c.ht, c.d / 2), P(-c.w / 2, c.ht, -c.d / 2), P(-c.w / 2, c.ht + rh, 0), wallD);
    tri(P(c.w / 2, c.ht, -c.d / 2), P(c.w / 2, c.ht, c.d / 2), P(c.w / 2, c.ht + rh, 0), wall);
  }

  // Clock tower at the village heart.
  if (near(VILLAGE.x, VILLAGE.z, 2600)) {
    const bx = VILLAGE.x + 30, bz = VILLAGE.z - 20, bh = groundHeight(bx, bz);
    const dist = Math.hypot(bx - cam.x, bz - cam.z);
    const stone = shade([150, 142, 138], 0.85, dist), stoneD = shade([112, 104, 104], 0.85, dist);
    const P = box(bx, bh, bz, 20, 74, 20, 0.2, [stone, stoneD, stoneD, stone]);
    const spire = shade([44, 96, 104], 0.9, dist);
    for (let i = 0; i < 4; i++) {
      const a1 = i * Math.PI / 2 + 0.2 + Math.PI / 4, a2 = (i + 1) * Math.PI / 2 + 0.2 + Math.PI / 4;
      tri([bx + Math.cos(a1) * 15, bh + 74, bz + Math.sin(a1) * 15],
          [bx + Math.cos(a2) * 15, bh + 74, bz + Math.sin(a2) * 15],
          [bx, bh + 112, bz], spire);
    }
    void P;
  }

  // Wind turbines on the south ridge, blades turning.
  for (const t of turbines) {
    if (!near(t.x, t.z, 2800)) continue;
    const dist = Math.hypot(t.x - cam.x, t.z - cam.z);
    const white = shade([224, 232, 242], 0.95, dist), grey = shade([168, 180, 198], 0.9, dist);
    const topY = t.h + 86;
    quad([t.x - 2.2, t.h, t.z], [t.x + 2.2, t.h, t.z], [t.x + 1.1, topY, t.z], [t.x - 1.1, topY, t.z], white);
    quad([t.x, t.h, t.z - 2.2], [t.x, t.h, t.z + 2.2], [t.x, topY, t.z + 1.1], [t.x, topY, t.z - 1.1], grey);
    const face = Math.atan2(cam.x - t.x, cam.z - t.z);
    const rx = Math.cos(face), rz = -Math.sin(face);
    for (let i = 0; i < 3; i++) {
      const a = simT * 0.9 + t.phase + i * TAU / 3;
      const bx = Math.cos(a) * 34, by = Math.sin(a) * 34;
      tri([t.x, topY, t.z],
          [t.x + rx * (bx - 2.4), topY + by, t.z + rz * (bx - 2.4)],
          [t.x + rx * (bx + 2.4), topY + by, t.z + rz * (bx + 2.4)], white);
    }
  }

  // Balloons: striped envelopes as lathe segments, basket below.
  for (const b of balloons) {
    const by = b.y + Math.sin(b.bob) * 7;
    if (!near(b.x, b.z, 3200)) continue;
    const dist = Math.hypot(b.x - cam.x, b.z - cam.z);
    const seg = 10;
    for (let i = 0; i < seg; i++) {
      const a1 = i / seg * TAU, a2 = (i + 1) / seg * TAU;
      const col = shade(hexRgb(i % 2 ? b.c[0] : b.c[1]), 0.92, dist);
      for (let j = 0; j < 4; j++) {
        const e1 = -0.95 + j * 0.62, e2 = e1 + 0.62;
        const P = (a, e) => [b.x + Math.cos(a) * Math.cos(e) * b.r, by + Math.sin(e) * b.r * 1.12,
                             b.z + Math.sin(a) * Math.cos(e) * b.r];
        quad(P(a1, e1), P(a2, e1), P(a2, e2), P(a1, e2), col);
      }
    }
    const basket = shade([112, 80, 52], 0.85, dist);
    box(b.x, by - b.r * 1.12 - 13, b.z, 9, 8, 9, b.drift, [basket, basket, basket, basket]);
  }

  // Mail gates: twin pylons with pennants (rings glow in the overlay pass).
  GATES.forEach((g, i) => {
    if (!near(g.x, g.z, 3400)) return;
    const dist = Math.hypot(g.x - cam.x, g.z - cam.z);
    const done = i < gateIdx, next = i === gateIdx;
    const pole = shade(next ? [255, 190, 80] : done ? [70, 140, 125] : [120, 140, 175], 0.9, dist);
    for (const side of [-1, 1]) {
      const px = g.x + side * (GATE_R + 9);
      const gh = groundHeight(px, g.z);
      quad([px - 1.6, gh, g.z], [px + 1.6, gh, g.z], [px + 1.1, g.y + GATE_R * 0.18, g.z], [px - 1.1, g.y + GATE_R * 0.18, g.z], pole);
      tri([px, g.y + GATE_R * 0.18, g.z], [px + side * 17, g.y + GATE_R * 0.18 - 5, g.z],
          [px, g.y + GATE_R * 0.18 - 11, g.z], shade([226, 72, 61], 0.95, dist));
    }
  });
}
function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

// ---------- the ski-plane ----------
function planePoint(lx, ly, lz) {
  // Local: x right, y up, z backward (nose at -z). Apply roll, pitch, heading.
  const cr = Math.cos(plane.roll), sr = Math.sin(plane.roll);
  let x = lx * cr - ly * sr, y = lx * sr + ly * cr, z = lz;
  const cp = Math.cos(plane.pitch), sp = Math.sin(plane.pitch);
  const y2 = y * cp - z * sp, z2 = y * sp + z * cp; y = y2; z = z2;
  const ch = Math.cos(plane.hdg), sh = Math.sin(plane.hdg);
  return [plane.x + x * ch - z * sh, plane.y + y, plane.z + x * sh + z * ch];
}
function drawPlane() {
  if (mode === 'menu' || camMode === 1) return;
  const red = '#d63a2f', redD = '#a82a22', cream = '#f6ecd9', creamD = '#d9c9a8';
  const glass = '#9fd4e8', dark = '#2c3444';
  const Q = (a, b, c, d, f) => quad(planePoint(...a), planePoint(...b), planePoint(...c), planePoint(...d), f);
  const T = (a, b, c, f) => tri(planePoint(...a), planePoint(...b), planePoint(...c), f);
  // Fuselage: tapered sections nose -> tail.
  const secs = [
    { z: -7.6, w: 1.15, t: 1.05, b: -1.0 }, { z: -4.6, w: 1.75, t: 1.75, b: -1.45 },
    { z: -0.6, w: 1.95, t: 2.15, b: -1.55 }, { z: 3.4, w: 1.55, t: 1.8, b: -1.2 },
    { z: 7.4, w: 0.85, t: 1.25, b: -0.55 }, { z: 10.6, w: 0.34, t: 0.8, b: -0.1 },
  ];
  for (let i = 0; i < secs.length - 1; i++) {
    const A = secs[i], B = secs[i + 1];
    Q([-A.w, A.t, A.z], [A.w, A.t, A.z], [B.w, B.t, B.z], [-B.w, B.t, B.z], i === 1 ? glass : cream);   // top / canopy
    Q([A.w, A.b, A.z], [-A.w, A.b, A.z], [-B.w, B.b, B.z], [B.w, B.b, B.z], redD);                     // belly
    Q([A.w, A.t, A.z], [A.w, A.b, A.z], [B.w, B.b, B.z], [B.w, B.t, B.z], cream);
    Q([-A.w, A.b, A.z], [-A.w, A.t, A.z], [-B.w, B.t, B.z], [-B.w, B.b, B.z], cream);
  }
  for (const s of [-1, 1]) {
    Q([s * 1.78, 0.62, -4.6], [s * 1.98, 0.62, -0.6], [s * 1.98, 0.05, -0.6], [s * 1.78, 0.05, -4.6], red);
    Q([s * 1.98, 0.62, -0.6], [s * 1.58, 0.55, 3.4], [s * 1.58, 0.02, 3.4], [s * 1.98, 0.05, -0.6], red);
    Q([s * 1.58, 0.55, 3.4], [s * 0.88, 0.45, 7.4], [s * 0.88, 0.02, 7.4], [s * 1.58, 0.02, 3.4], red);
  }
  Q([-1.15, 1.05, -7.6], [1.15, 1.05, -7.6], [1.15, -1.0, -7.6], [-1.15, -1.0, -7.6], redD); // cowling face
  // High wing with red tips, struts, tailplane and fin.
  const flapDrop = plane.flaps ? 0.85 : 0;
  Q([-13.6, 2.5, -2.5], [13.6, 2.5, -2.5], [13.6, 2.5 - flapDrop * 0.4, 1.1], [-13.6, 2.5 - flapDrop * 0.4, 1.1], cream);
  Q([-13.6, 2.5, -2.5], [-9.8, 2.5, -2.5], [-9.8, 2.5 - flapDrop * 0.4, 1.1], [-13.6, 2.5 - flapDrop * 0.4, 1.1], red);
  Q([9.8, 2.5, -2.5], [13.6, 2.5, -2.5], [13.6, 2.5 - flapDrop * 0.4, 1.1], [9.8, 2.5 - flapDrop * 0.4, 1.1], red);
  Q([-13.6, 2.18, -2.5], [13.6, 2.18, -2.5], [13.6, 2.18 - flapDrop * 0.4, 1.1], [-13.6, 2.18 - flapDrop * 0.4, 1.1], creamD);
  Q([-2.1, 2.53, -2.5], [2.1, 2.53, -2.5], [2.1, 2.53 - flapDrop * 0.4, 1.1], [-2.1, 2.53 - flapDrop * 0.4, 1.1], red);
  for (const s of [-1, 1]) {
    Q([s * 5.6, 2.53, -2.5], [s * 6.15, 2.53, -2.5], [s * 6.15, 2.53 - flapDrop * 0.4, 1.1], [s * 5.6, 2.53 - flapDrop * 0.4, 1.1], red);
    Q([s * 1.7, -1.1, -1.4], [s * 2.0, -1.1, -1.4], [s * 8.6, 2.3, -1.2], [s * 8.3, 2.3, -1.2], dark);
    Q([s * 1.7, -1.1, 0.8], [s * 2.0, -1.1, 0.8], [s * 8.6, 2.3, 0.4], [s * 8.3, 2.3, 0.4], dark);
  }
  Q([-5.4, 0.95, 9.2], [5.4, 0.95, 9.2], [5.4, 0.95, 11.3], [-5.4, 0.95, 11.3], red);
  T([0, 0.7, 8.2], [0, 0.7, 11.4], [0, 4.6, 11.0], red);
  T([0, 4.6, 11.0], [0, 0.7, 11.4], [0, 3.4, 9.0], cream);
  // Skis and legs.
  for (const s of [-1, 1]) {
    Q([s * 2.5 - 0.42, -3.6, -4.6], [s * 2.5 + 0.42, -3.6, -4.6], [s * 2.5 + 0.42, -3.6, 3.4], [s * 2.5 - 0.42, -3.6, 3.4], redD);
    T([s * 2.5 - 0.42, -3.6, -4.6], [s * 2.5 + 0.42, -3.6, -4.6], [s * 2.5, -2.6, -6.1], red);
    Q([s * 1.6, -1.3, -2.2], [s * 1.9, -1.3, -2.2], [s * 2.6, -3.5, -2.4], [s * 2.3, -3.5, -2.4], dark);
    Q([s * 1.6, -1.3, 1.4], [s * 1.9, -1.3, 1.4], [s * 2.6, -3.5, 1.2], [s * 2.3, -3.5, 1.2], dark);
  }
  T([-0.5, -3.4, 9.8], [0.5, -3.4, 9.8], [0, -2.5, 11.6], redD); // tail ski
}
function drawPropAndLights() {
  if (mode === 'menu') return;
  // Propeller disc + blades, nav lights, exhaust puffs, wingtip trails.
  if (camMode !== 1) {
    const nose = project(...planePoint(0, 0.1, -8.1));
    if (nose) {
      const r = 2.75 * nose.s;
      ctx.fillStyle = 'rgba(210,225,245,0.07)';
      ctx.beginPath(); ctx.ellipse(nose.x, nose.y, r, r * 0.96, plane.roll, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(230,240,255,0.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(nose.x, nose.y, r, r * 0.96, plane.roll, 0, TAU); ctx.stroke();
      for (let i = 0; i < 2; i++) {
        const a = plane.prop + i * Math.PI;
        ctx.strokeStyle = 'rgba(40,44,58,0.55)'; ctx.lineWidth = Math.max(1.6, nose.s * 0.34);
        ctx.beginPath(); ctx.moveTo(nose.x, nose.y);
        ctx.lineTo(nose.x + Math.cos(a + plane.roll) * r * 0.94, nose.y + Math.sin(a + plane.roll) * r * 0.94);
        ctx.stroke();
      }
      ctx.fillStyle = '#d63a2f'; ctx.beginPath(); ctx.arc(nose.x, nose.y, Math.max(2.5, nose.s * 0.7), 0, TAU); ctx.fill();
    }
    const blink = (simT % 1.1) < 0.14;
    const lights = [[-13.6, 2.5, -0.7, '#ff4d4d'], [13.6, 2.5, -0.7, '#3dff7a'], [0, 1.0, 11.4, '#ffffff']];
    if (blink) lights.push([0, 2.6, 2.5, '#ff3333']);
    for (const [lx, ly, lz, col] of lights) {
      const p = project(...planePoint(lx, ly, lz));
      if (!p) continue;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 17);
      g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, 17, 0, TAU); ctx.fill();
    }
    // Wingtip vapour trails in a turn.
    if (Math.abs(plane.roll) > 0.45 && plane.speed > 45) {
      ctx.strokeStyle = 'rgba(235,245,255,0.4)'; ctx.lineWidth = 2.4;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) {
          const back = i * 7;
          const p = project(plane.x - Math.sin(plane.hdg) * back + Math.cos(plane.hdg) * s * 13.2,
                            plane.y + 2.2 + i * 0.5, plane.z + Math.cos(plane.hdg) * back + Math.sin(plane.hdg) * s * 13.2);
          if (!p) break;
          if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
    }
  }
}

// ---------- glow overlay (after the solid pass) ----------
function glowDot(x, y, r, colour, alpha = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, colour); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
}
function drawGlow() {
  // Ice cracks and the runway strip, drawn as flat decals on the lake.
  const crackRng = mulberry(777);
  for (let i = 0; i < 90; i++) {
    const x = LAKE.x + (crackRng() - 0.5) * 1900, z = LAKE.z + (crackRng() - 0.5) * 1300;
    if (!isIce(x, z)) continue;
    const a = crackRng() * TAU, l = 60 + crackRng() * 190;
    const p1 = project(x, 3.6, z), p2 = project(x + Math.cos(a) * l, 3.6, z + Math.sin(a) * l);
    if (!p1 || !p2 || p1.z > 2400) continue;
    ctx.strokeStyle = 'rgba(240,250,255,0.35)'; ctx.lineWidth = Math.max(1, p1.s * 0.5);
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  // Village windows and street lamps.
  for (const c of chalets) {
    const d = Math.hypot(c.x - cam.x, c.z - cam.z);
    if (d > 2100) continue;
    const n = 3 + Math.floor(c.lit * 5);
    for (let i = 0; i < n; i++) {
      const ox = Math.sin(i * 12.9898 + c.x) * c.w * 0.32;
      const oz = Math.cos(i * 7.233 + c.z) * c.d * 0.32;
      const p = project(c.x + ox, c.h + 3.5 + (i % 3) * 4.2, c.z + oz);
      if (!p) continue;
      glowDot(p.x, p.y, clamp(p.s * 2.2, 2.5, 11), 'rgba(255,196,96,0.95)', 0.7);
      ctx.fillStyle = 'rgba(255,226,160,0.95)';
      const s = clamp(p.s * 0.7, 1.1, 4);
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s * 1.25);
    }
  }
  for (const l of lamps) {
    const p = project(l.x, l.h + 9, l.z);
    if (p && p.z < 2200) glowDot(p.x, p.y, clamp(p.s * 4, 5, 22), 'rgba(255,205,110,0.9)', 0.8);
  }
  // Clock face.
  const clock = project(VILLAGE.x + 30, groundHeight(VILLAGE.x + 30, VILLAGE.z - 20) + 62, VILLAGE.z - 20);
  if (clock && clock.z < 2600) {
    glowDot(clock.x, clock.y, clamp(clock.s * 7, 8, 42), 'rgba(255,230,170,0.95)', 0.95);
    ctx.fillStyle = '#fff3d0'; ctx.beginPath(); ctx.arc(clock.x, clock.y, clamp(clock.s * 3.4, 3, 17), 0, TAU); ctx.fill();
  }
  // Turbine tip lights blink red.
  if ((simT % 1.6) < 0.5) for (const t of turbines) {
    const p = project(t.x, t.h + 88, t.z);
    if (p) glowDot(p.x, p.y, 13, 'rgba(255,70,60,0.95)');
  }
  // Balloon burners flicker.
  for (const b of balloons) {
    const p = project(b.x, b.y + Math.sin(b.bob) * 7 - b.r * 1.12 - 4, b.z);
    if (p && p.z < 3000) glowDot(p.x, p.y, clamp(p.s * 5, 6, 30), 'rgba(255,170,70,0.9)', 0.75 + Math.random() * 0.25);
  }
  ctx.restore();

  // Ice runway: strip, centreline, threshold bars, edge lights, approach lights.
  const rw = RUNWAY, y = 4.1;
  const corners = [[rw.x - rw.wid / 2, rw.z - rw.len / 2], [rw.x + rw.wid / 2, rw.z - rw.len / 2],
                   [rw.x + rw.wid / 2, rw.z + rw.len / 2], [rw.x - rw.wid / 2, rw.z + rw.len / 2]]
    .map(([x, z]) => project(x, y, z));
  if (corners.every(Boolean)) {
    ctx.fillStyle = 'rgba(38,58,92,0.88)';
    ctx.beginPath(); corners.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(240,248,255,0.85)'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i <= 16; i++) {
    const z = rw.z - rw.len / 2 + (i / 16) * rw.len;
    for (const side of [-1, 1]) {
      const p = project(rw.x + side * (rw.wid / 2 + 3), y + 1.2, z);
      if (p && p.z < 2800) glowDot(p.x, p.y, clamp(p.s * 2.2, 3, 15), 'rgba(140,230,255,0.95)');
    }
    if (i % 2 === 0) {
      const p = project(rw.x, y + 0.4, z);
      if (p && p.z < 2200) glowDot(p.x, p.y, clamp(p.s * 1.6, 2, 9), 'rgba(255,255,255,0.8)', 0.7);
    }
  }
  for (let i = 1; i <= 5; i++) {  // approach light row south of the threshold
    const p = project(rw.x, y + 1, rw.z + rw.len / 2 + i * 42);
    if (p && p.z < 2800) glowDot(p.x, p.y, clamp(p.s * 2.6, 3, 17), 'rgba(120,255,190,0.95)');
  }
  ctx.restore();

  // Gate rings: next gate gold and pulsing with a light pillar, done teal, ahead pale.
  GATES.forEach((g, i) => {
    const c = project(g.x, g.y, g.z);
    if (!c || c.z > 4200) return;
    const next = i === gateIdx, done = i < gateIdx;
    const pulse = next ? 1 + Math.sin(simT * 4.2) * 0.045 : 1;
    const r = GATE_R * c.s * pulse;
    if (next) {
      const top = project(g.x, g.y + 420, g.z), bot = project(g.x, groundHeight(g.x, g.z), g.z);
      if (top && bot) {
        const grad = ctx.createLinearGradient(0, top.y, 0, bot.y);
        grad.addColorStop(0, 'rgba(255,205,90,0)'); grad.addColorStop(0.6, 'rgba(255,205,90,0.20)');
        grad.addColorStop(1, 'rgba(255,205,90,0.02)');
        ctx.fillStyle = grad;
        ctx.fillRect(c.x - Math.max(3, r * 0.16), top.y, Math.max(6, r * 0.32), bot.y - top.y);
      }
      glowDot(c.x, c.y, r * 1.5, 'rgba(255,196,80,0.55)', 0.8);
    }
    ctx.save();
    ctx.strokeStyle = next ? '#ffd166' : done ? 'rgba(72,230,180,0.5)' : 'rgba(170,200,240,0.55)';
    ctx.lineWidth = clamp(c.s * (next ? 2.6 : 1.7), 1.6, 13);
    ctx.shadowColor = next ? '#ffbe50' : 'transparent'; ctx.shadowBlur = next ? 26 : 0;
    ctx.beginPath(); ctx.arc(c.x, c.y, Math.max(r, 3), 0, TAU); ctx.stroke();
    ctx.strokeStyle = next ? 'rgba(255,246,220,0.95)' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = Math.max(1, ctx.lineWidth * 0.36);
    ctx.beginPath(); ctx.arc(c.x, c.y, Math.max(r, 3), 0, TAU); ctx.stroke();
    // Orbiting sparkles on the next ring.
    if (next) for (let k = 0; k < 8; k++) {
      const a = simT * 1.7 + k * TAU / 8;
      glowDot(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, 11, 'rgba(255,230,160,0.95)');
    }
    ctx.restore();
  });

  // Aurora shards: spinning teal octahedra with a halo.
  for (const s of shards) {
    if (s.taken) continue;
    const p = project(s.x, s.y + Math.sin(simT * 1.6 + s.spin) * 3, s.z);
    if (!p || p.z > 2600) continue;
    const r = clamp(p.s * 4.4, 2.5, 30);
    glowDot(p.x, p.y, r * 2.4, 'rgba(64,255,205,0.75)', 0.85);
    const a = simT * 2.4 + s.spin;
    ctx.fillStyle = '#a8ffe9';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + Math.cos(a) * r * 0.62, p.y);
    ctx.lineTo(p.x, p.y + r); ctx.lineTo(p.x - Math.cos(a) * r * 0.62, p.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(30,180,160,0.8)';
    ctx.beginPath(); ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + Math.cos(a) * r * 0.62, p.y);
    ctx.lineTo(p.x, p.y); ctx.closePath(); ctx.fill();
  }

  // Clouds: soft moonlit billboards.
  for (const cl of clouds) {
    const p = project(cl.x, cl.y, cl.z);
    if (!p || p.z > 5200) continue;
    const r = cl.s * p.s;
    for (const [ox, oy, rr] of [[0, 0, 1], [-0.55, 0.08, 0.66], [0.55, 0.06, 0.72], [0.1, -0.16, 0.6]]) {
      const g = ctx.createRadialGradient(p.x + ox * r, p.y + oy * r * 0.4, 0, p.x + ox * r, p.y + oy * r * 0.4, rr * r);
      g.addColorStop(0, `rgba(196,214,240,${cl.a})`); g.addColorStop(1, 'rgba(196,214,240,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(p.x + ox * r, p.y + oy * r * 0.4, rr * r, rr * r * 0.34, 0, 0, TAU); ctx.fill();
    }
  }

  // Falling snow around the camera.
  if (mode !== 'menu') {
    ctx.fillStyle = 'rgba(240,248,255,0.75)';
    const snowRng = mulberry(4242);
    for (let i = 0; i < 130; i++) {
      const ox = (snowRng() - 0.5) * 260, oz = (snowRng() - 0.5) * 260;
      const fall = ((snowRng() * 160 + simT * (7 + snowRng() * 6)) % 160) - 80;
      const p = project(cam.x + ox + wind * 2, cam.y + fall, cam.z + oz);
      if (!p || p.z > 300) continue;
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 0.16, 0.7, 2.6), 0, TAU); ctx.fill();
    }
  }
}

function drawCockpit() {
  if (camMode !== 1 || mode === 'menu') return;
  // Nose and spinning prop ahead, dashboard silhouette below.
  const noseY = H * 0.86;
  const grad = ctx.createLinearGradient(0, noseY - H * 0.2, 0, H);
  grad.addColorStop(0, '#e0483a'); grad.addColorStop(1, '#8e241c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(W * 0.5 - W * 0.040, noseY - H * 0.16);
  ctx.quadraticCurveTo(W * 0.5, noseY - H * 0.23, W * 0.5 + W * 0.040, noseY - H * 0.16);
  ctx.lineTo(W * 0.5 + W * 0.125, H); ctx.lineTo(W * 0.5 - W * 0.125, H);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(246,236,217,0.9)';
  ctx.beginPath(); ctx.ellipse(W * 0.5, noseY - H * 0.175, W * 0.028, H * 0.02, 0, 0, TAU); ctx.fill();
  const pr = H * 0.24;
  ctx.fillStyle = 'rgba(210,225,245,0.10)';
  ctx.beginPath(); ctx.ellipse(W * 0.5, noseY - H * 0.19, pr * 0.62, pr, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(35,40,55,0.8)'; ctx.lineWidth = 7;
  for (let i = 0; i < 2; i++) {
    const a = plane.prop + i * Math.PI;
    ctx.beginPath(); ctx.moveTo(W * 0.5, noseY - H * 0.19);
    ctx.lineTo(W * 0.5 + Math.cos(a) * pr * 0.6, noseY - H * 0.19 + Math.sin(a) * pr);
    ctx.stroke();
  }
  // Windscreen frame and glareshield.
  ctx.strokeStyle = 'rgba(18,24,40,0.92)'; ctx.lineWidth = 16;
  ctx.beginPath(); ctx.moveTo(W * 0.16, H); ctx.lineTo(W * 0.30, H * 0.10);
  ctx.moveTo(W * 0.84, H); ctx.lineTo(W * 0.70, H * 0.10);
  ctx.moveTo(W * 0.30, H * 0.10); ctx.lineTo(W * 0.70, H * 0.10); ctx.stroke();
  ctx.fillStyle = 'rgba(13,19,34,0.96)';
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, H * 0.93);
  ctx.quadraticCurveTo(W * 0.5, H * 0.80, W, H * 0.93);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,205,120,0.16)';
  ctx.fillRect(0, H * 0.905, W, 3);
}

// ---------- HUD ----------
function panel(x, y, w, h, r = 14) {
  ctx.fillStyle = 'rgba(10,18,38,0.72)';
  ctx.strokeStyle = 'rgba(150,200,240,0.35)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.stroke();
}
function text(str, x, y, size, colour = '#eef4ff', align = 'left', weight = 600, spacing = 0) {
  ctx.fillStyle = colour; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.font = `${weight} ${size}px "Avenir Next","Segoe UI",system-ui,sans-serif`;
  if (spacing) { try { ctx.letterSpacing = spacing + 'px'; } catch (_) {} }
  ctx.fillText(str, x, y);
  if (spacing) { try { ctx.letterSpacing = '0px'; } catch (_) {} }
}
const knots = () => Math.round(plane.speed * 1.944);
const feet = () => Math.max(0, Math.round((plane.y - 3) * 3.281));
const headingDeg = () => Math.round(((plane.hdg * 180 / Math.PI) % 360 + 360) % 360);
function fmtTime(s) {
  const m = Math.floor(s / 60), ss = (s % 60).toFixed(1).padStart(4, '0');
  return `${m}:${ss}`;
}

function gauge(cx, cy, r, label, drawFace) {
  ctx.fillStyle = '#0b152c'; ctx.strokeStyle = 'rgba(255,209,102,0.75)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r - 2, 0, TAU); ctx.clip();
  drawFace(cx, cy, r);
  ctx.restore();
  text(label, cx, cy + r + 13, 10.5, '#ffd166', 'center', 700, 1.6);
}
function needle(cx, cy, r, angle, colour = '#ffd166', len = 0.78) {
  ctx.strokeStyle = colour; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - Math.cos(angle) * r * 0.18, cy - Math.sin(angle) * r * 0.18);
  ctx.lineTo(cx + Math.cos(angle) * r * len, cy + Math.sin(angle) * r * len); ctx.stroke();
  ctx.fillStyle = '#eef4ff'; ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, TAU); ctx.fill();
}

function drawHUD() {
  if (mode === 'menu') return;
  // Mission card, top-left.
  panel(18, 16, 330, 118);
  text('AURORA COURIER · NIGHT MAIL RUN', 36, 38, 11, '#7fe7c8', 'left', 700, 1.8);
  const objective = gateIdx < GATES.length
    ? `Deliver to ${GATES[gateIdx].name} — gate ${gateIdx + 1} of 8`
    : 'Land on the ice at Lumen Field';
  text(objective, 36, 64, 19, '#ffffff', 'left', 700);
  text(gateIdx < GATES.length ? 'Follow the gold ring and its light pillar.' : 'Heading north, flaps down, sink gently onto the skis.',
       36, 88, 12.5, 'rgba(220,235,255,0.85)');
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i < gateIdx ? '#ffd166' : i === gateIdx ? '#fff3d0' : 'rgba(255,255,255,0.18)';
    ctx.strokeStyle = 'rgba(255,209,102,0.7)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(44 + i * 25, 112, 8, 0, TAU); ctx.fill(); ctx.stroke();
  }
  text(`TIME ${fmtTime(elapsed)}`, 258, 112, 12.5, '#cfe6ff', 'left', 700);
  text(`SCORE ${score.toLocaleString('en-US')}`, 36, 150, 15, '#ffd166', 'left', 800);
  text(`✦ ${shardsGot} shards`, 190, 150, 13, '#7fe7c8', 'left', 700);

  // Compass tape, top-centre.
  const cw = 380, cx0 = W / 2 - cw / 2;
  panel(cx0, 16, cw, 58);
  const hd = headingDeg();
  ctx.save(); ctx.beginPath(); ctx.roundRect(cx0 + 8, 20, cw - 16, 50, 10); ctx.clip();
  for (let deg0 = Math.floor((hd - 70) / 5) * 5; deg0 <= hd + 70; deg0 += 5) {
    const d = deg0 - hd;
    const deg = ((deg0 % 360) + 360) % 360;
    const x = W / 2 + d * 2.6;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? '#ffd166' : 'rgba(200,225,255,0.55)'; ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(x, 26); ctx.lineTo(x, major ? 40 : 34); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 30: '03', 60: '06', 90: 'E', 120: '12', 150: '15', 180: 'S', 210: '21', 240: '24', 270: 'W', 300: '30', 330: '33' }[deg];
      text(label, x, 50, label.length === 1 ? 15 : 12, label.length === 1 ? '#ffd166' : '#dbeafe', 'center', 800);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.moveTo(W / 2 - 7, 16); ctx.lineTo(W / 2 + 7, 16); ctx.lineTo(W / 2, 27); ctx.closePath(); ctx.fill();
  const cardinal = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(hd / 45) % 8];
  text(`HDG ${String(hd).padStart(3, '0')}° ${cardinal}`, W / 2, 88, 12.5, '#ffd166', 'center', 700, 1.4);

  drawMinimap();
  text(`WIND W ${Math.round((wind + gust) * 1.944)} kt · ${camMode === 1 ? 'COCKPIT' : camMode === 2 ? 'ORBIT' : 'CHASE'} CAM`, W - 18, 226, 11.5, '#9fd4ff', 'right', 700, 1);
  drawTape(18, H * 0.36, 'AIRSPEED', knots(), 'KNOTS', 10, 20, plane.stall ? '#ff6b5e' : '#7fe7c8');
  drawTape(W - 104, H * 0.36, 'ALTITUDE', feet(), 'FEET', 200, 100, '#9fd4ff');
  drawInstruments();

  // Objective marker projected into the world.
  const target = gateIdx < GATES.length ? GATES[gateIdx] : { x: RUNWAY.x, y: 26, z: RUNWAY.z, name: 'Lumen Field' };
  const tp = project(target.x, target.y, target.z);
  const dist = Math.round(Math.hypot(plane.x - target.x, plane.y - target.y, plane.z - target.z));
  if (tp) {
    const mx = clamp(tp.x, 70, W - 70), my = clamp(tp.y, 120, H - 190);
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(mx, my, 15, 0, TAU); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mx - 24, my); ctx.lineTo(mx - 9, my); ctx.moveTo(mx + 9, my); ctx.lineTo(mx + 24, my);
    ctx.moveTo(mx, my - 24); ctx.lineTo(mx, my - 9); ctx.moveTo(mx, my + 9); ctx.lineTo(mx, my + 24);
    ctx.stroke();
    text(`${target.name} · ${dist} m`, mx, my + 34, 13, '#ffe9b0', 'center', 700);
  }

  if (plane.stall) {
    const flash = (simT % 0.7) < 0.42;
    if (flash) text('⚠ STALL — nose down, add power', W / 2, H * 0.30, 25, '#ff7a6b', 'center', 800);
  }
  if (msgT > 0 && msg) {
    const a = clamp(msgT / 0.6, 0, 1);
    ctx.save(); ctx.globalAlpha = a;
    ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 14;
    text(msg, W / 2, H * 0.20, 40, '#ffe9b0', 'center', 800, 1);
    if (msgSub) text(msgSub.toUpperCase(), W / 2, H * 0.20 + 38, 14, '#e8f4ff', 'center', 700, 2.2);
    ctx.restore();
  }
  if (mode === 'paused') {
    ctx.fillStyle = 'rgba(5,10,26,0.55)'; ctx.fillRect(0, 0, W, H);
    text('PAUSED', W / 2, H / 2 - 24, 54, '#ffffff', 'center', 800, 6);
    text('P to resume · arrows or drag to fly · W/S throttle · F flaps · C camera', W / 2, H / 2 + 30, 16, '#cfe6ff', 'center');
  }
}

function drawTape(x, y, label, value, unit, step, minor, colour) {
  panel(x, y, 86, 216);
  text(label, x + 43, y + 20, 10.5, colour, 'center', 700, 1.4);
  text(String(value), x + 43, y + 50, 30, '#ffffff', 'center', 800);
  text(unit, x + 43, y + 74, 10, 'rgba(210,230,255,0.8)', 'center', 700, 2);
  ctx.save(); ctx.beginPath(); ctx.roundRect(x + 8, y + 88, 70, 118, 8); ctx.clip();
  const base = Math.floor(value / minor) * minor;
  for (let v = base - minor * 6; v <= base + minor * 6; v += minor) {
    if (v < 0) continue;
    const yy = y + 147 - (v - value) * (label === 'AIRSPEED' ? 2.1 : 0.34);
    const major = v % step === 0;
    ctx.strokeStyle = major ? colour : 'rgba(190,220,250,0.5)'; ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(x + 26, yy); ctx.lineTo(x + (major ? 46 : 39), yy); ctx.stroke();
    if (major) text(String(v), x + 50, yy, 10, '#dbeafe', 'left', 700);
  }
  ctx.restore();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.moveTo(x + 8, y + 147); ctx.lineTo(x + 24, y + 139); ctx.lineTo(x + 24, y + 155);
  ctx.closePath(); ctx.fill();
}

function drawMinimap() {
  const s = 168, x = W - s - 18, y = 16, cx = x + s / 2, cy = y + s / 2 + 8, scale = s / 2 / 2700;
  panel(x, y, s, s + 26);
  text('LUMEN VALLEY', cx, y + 17, 10.5, '#ffd166', 'center', 700, 2);
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, s / 2 - 8, 0, TAU); ctx.clip();
  ctx.fillStyle = '#12294d'; ctx.fillRect(x, y, s, s + 26);
  const map = (wx, wz) => [cx + wx * scale, cy + wz * scale];
  // Lake, village, runway.
  ctx.fillStyle = '#7fb6d9';
  ctx.beginPath(); ctx.ellipse(...map(LAKE.x, LAKE.z), LAKE.rx * scale, LAKE.rz * scale, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2c5d50';
  ctx.beginPath(); ctx.ellipse(...map(VILLAGE.x, VILLAGE.z), 520 * scale, 420 * scale, 0, 0, TAU); ctx.fill();
  const [rx, ry] = map(RUNWAY.x, RUNWAY.z);
  ctx.fillStyle = '#e8f4ff'; ctx.fillRect(rx - 2, ry - RUNWAY.len * scale / 2, 4, RUNWAY.len * scale);
  // Route and gates.
  ctx.strokeStyle = 'rgba(127,231,200,0.55)'; ctx.lineWidth = 1.6; ctx.setLineDash([4, 4]);
  ctx.beginPath();
  GATES.forEach((g, i) => { const [gx, gy] = map(g.x, g.z); i ? ctx.lineTo(gx, gy) : ctx.moveTo(gx, gy); });
  ctx.stroke(); ctx.setLineDash([]);
  GATES.forEach((g, i) => {
    const [gx, gy] = map(g.x, g.z);
    ctx.fillStyle = i < gateIdx ? '#ffd166' : i === gateIdx ? '#fff3d0' : 'rgba(170,210,250,0.8)';
    ctx.beginPath(); ctx.arc(gx, gy, i === gateIdx ? 5.5 : 3.6, 0, TAU); ctx.fill();
    if (i === gateIdx) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(gx, gy, 9 + Math.sin(simT * 4) * 1.6, 0, TAU); ctx.stroke(); }
  });
  for (const sh of shards) {
    if (sh.taken) continue;
    const [sx, sy] = map(sh.x, sh.z);
    ctx.fillStyle = 'rgba(127,255,220,0.85)'; ctx.fillRect(sx - 1.4, sy - 1.4, 2.8, 2.8);
  }
  // The plane as a heading arrow.
  const [px, py] = map(plane.x, plane.z);
  ctx.save(); ctx.translate(px, py); ctx.rotate(plane.hdg);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#d63a2f'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.4); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.restore();
  text('N', cx, y + 36, 11, '#ffd166', 'center', 800);
}

function drawInstruments() {
  const w = 640, h = 132, x = W / 2 - w / 2, y = H - h - 16;
  panel(x, y, w, h, 18);
  // Throttle block.
  text('THROTTLE', x + 78, y + 30, 10.5, '#7fe7c8', 'center', 700, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x + 24, y + 46, 108, 13, 6); ctx.fill();
  const tg = ctx.createLinearGradient(x + 24, 0, x + 132, 0);
  tg.addColorStop(0, '#37e0a0'); tg.addColorStop(0.65, '#ffd166'); tg.addColorStop(1, '#ff7a5e');
  ctx.fillStyle = tg;
  ctx.beginPath(); ctx.roundRect(x + 24, y + 46, 108 * plane.throttle, 13, 6); ctx.fill();
  text(`${Math.round(plane.throttle * 100)}%`, x + 78, y + 78, 19, '#ffffff', 'center', 800);
  text(`FLAPS ${plane.flaps ? 'DOWN' : 'UP'} · SKIS`, x + 78, y + 102, 11, plane.flaps ? '#7fe7c8' : 'rgba(210,230,255,0.85)', 'center', 700);
  const vs = Math.round(plane.vy * 197);
  text(`V/S ${vs >= 0 ? '+' : ''}${vs} ft/min`, x + 78, y + 120, 11, vs >= 0 ? '#7fe7c8' : '#ffb59d', 'center', 700);
  if (plane.brakes) text('BRAKES', W / 2, y - 18, 13, '#ff9d8a', 'center', 800, 2);

  const gy = y + 58, r = 42;
  gauge(x + 205, gy, r, 'ATTITUDE', (cx, cy, rr) => {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-plane.roll);
    const off = clamp(plane.pitch, -0.6, 0.6) * rr * 1.15;
    ctx.fillStyle = '#2e6db4'; ctx.fillRect(-rr, -rr + off, rr * 2, rr * 2);
    ctx.fillStyle = '#5d4a33'; ctx.fillRect(-rr, off, rr * 2, rr);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-rr, off); ctx.lineTo(rr, off); ctx.stroke();
    ctx.lineWidth = 1.4;
    for (const p of [-0.3, -0.15, 0.15, 0.3]) {
      const yy = off - p * rr * 1.15, ww = Math.abs(p) > 0.2 ? 13 : 20;
      ctx.beginPath(); ctx.moveTo(-ww, yy); ctx.lineTo(ww, yy); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy); ctx.lineTo(cx - 9, cy); ctx.lineTo(cx - 9, cy + 6);
    ctx.moveTo(cx + 26, cy); ctx.lineTo(cx + 9, cy); ctx.lineTo(cx + 9, cy + 6);
    ctx.stroke();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, TAU); ctx.fill();
  });
  gauge(x + 322, gy, r, 'ALTIMETER', (cx, cy, rr) => {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * TAU / 10;
      text(String(i), cx + Math.cos(a) * rr * 0.74, cy + Math.sin(a) * rr * 0.74, 13, '#e8f4ff', 'center', 700);
    }
    text('×100 FT', cx, cy + rr * 0.42, 8.5, '#9fd4ff', 'center', 700);
    needle(cx, cy, rr, -Math.PI / 2 + (feet() % 1000) / 1000 * TAU);
    needle(cx, cy, rr, -Math.PI / 2 + (feet() % 10000) / 10000 * TAU, '#9fd4ff', 0.52);
  });
  gauge(x + 439, gy, r, 'AIRSPEED', (cx, cy, rr) => {
    for (let v = 0; v <= 200; v += 20) {
      const a = Math.PI * 0.75 + (v / 200) * Math.PI * 1.5;
      ctx.strokeStyle = v < 62 ? '#ff7a6b' : v > 170 ? '#ffd166' : '#37e0a0'; ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rr * 0.86, cy + Math.sin(a) * rr * 0.86);
      ctx.lineTo(cx + Math.cos(a) * rr * 0.97, cy + Math.sin(a) * rr * 0.97);
      ctx.stroke();
      if (v % 40 === 0) text(String(v / 10), cx + Math.cos(a) * rr * 0.66, cy + Math.sin(a) * rr * 0.66, 12, '#e8f4ff', 'center', 700);
    }
    text('×10 KT', cx, cy + rr * 0.44, 8.5, '#9fd4ff', 'center', 700);
    needle(cx, cy, rr, Math.PI * 0.75 + clamp(knots(), 0, 200) / 200 * Math.PI * 1.5);
  });
  gauge(x + 556, gy, r, 'HEADING', (cx, cy, rr) => {
    for (let d = 0; d < 360; d += 30) {
      const a = (d - headingDeg()) * Math.PI / 180 - Math.PI / 2;
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] || String(d / 10).padStart(2, '0');
      text(label, cx + Math.cos(a) * rr * 0.72, cy + Math.sin(a) * rr * 0.72,
           label.length === 1 ? 14 : 10.5, label === 'N' ? '#ffd166' : '#dbeafe', 'center', 800);
    }
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(cx - 6, cy - rr + 3); ctx.lineTo(cx + 6, cy - rr + 3); ctx.lineTo(cx, cy - rr + 14);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, cy - 16); ctx.lineTo(cx, cy + 16);
    ctx.moveTo(cx - 16, cy + 8); ctx.lineTo(cx + 16, cy + 8); ctx.stroke();
  });
}

// ---------- menu and results ----------
function drawMenu() {
  if (mode !== 'menu') return;
  const grad = ctx.createLinearGradient(0, H * 0.34, 0, H);
  grad.addColorStop(0, 'rgba(5,10,26,0)'); grad.addColorStop(1, 'rgba(5,10,26,0.72)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 22;
  text('AURORA COURIER', W / 2, H * 0.16, Math.min(84, W * 0.062), '#ffffff', 'center', 800, 7);
  text('N I G H T   M A I L   R U N', W / 2, H * 0.16 + 62, 21, '#7fe7c8', 'center', 700, 3);
  ctx.restore();
  text('Eight glowing mail gates over a moonlit arctic valley — then land the ski-plane on the ice.',
       W / 2, H * 0.16 + 104, 16.5, 'rgba(232,244,255,0.94)', 'center', 600);
  const bw = 560, bx = W / 2 - bw / 2, by = H * 0.66;
  panel(bx, by, bw, 168, 20);
  const rows = [
    ['↑ ↓ ← →  or drag', 'pitch and roll (A/D also bank)'],
    ['W / S', 'throttle up / down'],
    ['F · B · Q/E', 'flaps · brakes · rudder'],
    ['C · P · R · M', 'camera · pause · restart · sound'],
  ];
  rows.forEach(([k, v], i) => {
    text(k, bx + 36, by + 34 + i * 34, 15.5, '#ffd166', 'left', 800);
    text(v, bx + 218, by + 34 + i * 34, 15.5, '#e8f4ff', 'left', 600);
  });
  const pulse = 0.72 + 0.28 * Math.sin(simT * 3.2);
  ctx.save(); ctx.globalAlpha = pulse;
  text('Press ENTER or click to fly the night mail', W / 2, by + 208, 20, '#ffe9b0', 'center', 800);
  ctx.restore();
}
function drawResult() {
  if (mode !== 'done' && mode !== 'crashed') return;
  ctx.fillStyle = 'rgba(5,10,26,0.52)'; ctx.fillRect(0, 0, W, H);
  const bw = 620, bh = mode === 'done' ? 392 : 320, bx = W / 2 - bw / 2, by = H / 2 - bh / 2;
  panel(bx, by, bw, bh, 24);
  if (mode === 'done') {
    text('MAIL DELIVERED', W / 2, by + 56, 42, '#ffffff', 'center', 800, 4);
    text('A gentle touchdown on the ice at Lumen Field.', W / 2, by + 98, 16, '#cfe6ff', 'center');
    for (let i = 0; i < 3; i++) {
      const filled = i < result.stars;
      text(filled ? '★' : '☆', W / 2 + (i - 1) * 76, by + 152, 58, filled ? '#ffd166' : 'rgba(255,255,255,0.3)', 'center', 800);
    }
    const lines = [
      [`Gates and shards`, `${score - 1000 - result.sinkBonus - result.timeBonus}`],
      [`Touchdown bonus`, `+${result.sinkBonus}`],
      [`Time bonus (${fmtTime(elapsed)})`, `+${result.timeBonus}`],
      [`Aurora shards`, `${shardsGot} of ${shards.length}`],
    ];
    lines.forEach(([k, v], i) => {
      text(k, bx + 90, by + 208 + i * 32, 15.5, '#cfe6ff', 'left', 600);
      text(v, bx + bw - 90, by + 208 + i * 32, 15.5, '#ffffff', 'right', 800);
    });
    text(`SCORE ${score.toLocaleString('en-US')}`, W / 2, by + bh - 42, 27, '#ffd166', 'center', 800, 1);
  } else {
    text('DOWN IN THE SNOW', W / 2, by + 62, 40, '#ffb59d', 'center', 800, 3);
    text(result.reason, W / 2, by + 116, 16.5, '#e8f4ff', 'center');
    text(`Gates cleared: ${gateIdx} of 8 · shards: ${shardsGot} · score: ${score.toLocaleString('en-US')}`,
         W / 2, by + 162, 16, '#cfe6ff', 'center', 700);
    text('Tip: flaps down under 90 kt, sink under 1,200 ft/min, heading north on the strip.',
         W / 2, by + 202, 14.5, 'rgba(210,230,255,0.85)', 'center');
  }
  const pulse = 0.72 + 0.28 * Math.sin(simT * 3.2);
  ctx.save(); ctx.globalAlpha = pulse;
  text('Press ENTER to fly again', W / 2, by + bh + 42, 19, '#ffe9b0', 'center', 800);
  ctx.restore();
}

// ---------- frame ----------
function render() {
  updateCamera(); makeBasis();
  drawSky();
  drawTerrain();
  drawObjects();
  drawPlane();
  flushTris();
  drawGlow();
  drawPropAndLights();
  drawCockpit();
  // Gentle vignette for depth.
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(2,6,18,0.42)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  drawHUD(); drawMenu(); drawResult();
}

let lastT = performance.now();
function frame(now) {
  const dt = clamp((now - lastT) / 1000, 0.001, 0.05);
  lastT = now;
  if (!shot) step(dt);
  render();
  requestAnimationFrame(frame);
}

// ---------- screenshot poses (?shot=menu|play|cockpit|landing) ----------
const shot = new URLSearchParams(location.search).get('shot');
resetFlight();
if (shot === 'menu') {
  mode = 'menu'; menuT = 210.7; simT = 14;
} else if (shot === 'play') {
  mode = 'flying'; gateIdx = 2; score = 2180; shardsGot = 4; elapsed = 74.6; simT = 31;
  Object.assign(plane, { x: -210, z: -90, y: 348, hdg: -1.20, pitch: 0.03, roll: -0.40, speed: 54, throttle: 0.78, vy: 2.0 });
  say('Gate 2 of 8 — Pine Pass', '+860 · next: Village Lights, follow the teal beacon.');
} else if (shot === 'cockpit') {
  mode = 'flying'; camMode = 1; gateIdx = 3; score = 3560; shardsGot = 7; elapsed = 128.2; simT = 47;
  Object.assign(plane, { x: -1120, z: 60, y: 322, hdg: 2.18, pitch: -0.03, roll: 0.12, speed: 50, throttle: 0.64, vy: -1.2 });
  say('Village Lights ahead', 'Clock tower below — gate 4 is over the rooftops.');
} else if (shot === 'landing') {
  mode = 'flying'; gateIdx = 8; score = 7840; shardsGot = 15; elapsed = 236.4; simT = 63;
  Object.assign(plane, { x: RUNWAY.x + 18, z: RUNWAY.z + 640, y: 86, hdg: -0.03, pitch: -0.055, roll: 0.05,
                         speed: 36, throttle: 0.34, flaps: true, vy: -3.2 });
  say('All mail delivered!', 'Land on the lit ice strip at Lumen Field, heading north.');
} else {
  mode = 'menu';
}
if (shot) {
  // Freeze one composed frame for the screenshot, then keep animating gently.
  for (let i = 0; i < 3; i++) render();
}
requestAnimationFrame(frame);

// Small handle for automated play-testing in a headless browser.
window.__auroraCourier = { plane, GATES, shards, startRun, step, get mode() { return mode; },
  get gateIdx() { return gateIdx; }, get score() { return score; } };
