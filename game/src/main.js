// Skyline Runner — Archipelago Air Rally.
// One Kestrel K-2, one island (Ternwater), three sorties. Keyboard and
// mouse, offline static files, procedural everything: terrain, town,
// aircraft, instruments and sound are all drawn or synthesised in code.
import { makeCamera, drawSky, drawTerrain, drawRunway, drawTownAndNature, drawRing, drawDropZone, project, VIEW } from './render.js';
import { drawAircraft, drawCockpitFrame, drawShadow } from './plane.js';
import { drawCompassTape, drawTapes, drawInstrumentPanel, drawMinimap, drawObjective, drawTargetArrow } from './hud.js';
import { drawTitle, drawPause, drawDebrief } from './screens.js';
import { MISSIONS, makeRings, DROP_ZONES, startPose, gradeLanding, gradeSortie } from './missions.js';
import { WORLD, terrainHeight, isOverRunway, runwayLocal } from './world.js';
import { startAudio, updateAudio, chimeGate, thump, fanfare, stallHorn } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

function fitCanvas() {
  const scale = Math.min(innerWidth / VIEW.w, innerHeight / VIEW.h);
  canvas.style.width = `${Math.floor(VIEW.w * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.h * scale)}px`;
}
addEventListener('resize', fitCanvas);
fitCanvas();

// ---------------------------------------------------------------- state
const plane = {
  x: 0, y: 300, z: 0, heading: 0, pitch: 0, roll: 0,
  speed: 60, throttle: 0.65, vy: 0, gLoad: 1, gear: 0, gearDown: false,
};
const game = {
  screen: 'title', mission: 'rally', selected: 0,
  score: 0, timeLeft: 150, elapsed: 0, fuel: 1, damage: 0,
  rings: null, nextRing: 0, zones: null, crates: 0, flaps: false,
  objectiveTitle: '', objectiveText: '', banner: '', bannerSub: '', bannerUntil: 0,
  warning: '', crashed: false, landed: false, landingGrade: null,
  summaryLabel: '', summaryValue: '', camera: 'chase', sunset: 0,
  cratesInAir: [], particles: [], shake: 0, stallWarned: 0,
};
const best = JSON.parse(localStorage.getItem('skyline-best') || '{}');
let time = 0;
let titleLayout = null;

function banner(main, sub = '', hold = 2.4) {
  game.banner = main; game.bannerSub = sub; game.bannerUntil = time + hold;
}

function startMission(id) {
  const pose = startPose(id);
  Object.assign(plane, {
    x: pose.x, y: pose.y, z: pose.z, heading: pose.heading,
    speed: pose.speed, throttle: pose.throttle,
    pitch: 0, roll: 0, vy: 0, gLoad: 1,
    gear: id === 'landing' ? 0 : 0, gearDown: false,
  });
  const def = MISSIONS.find((m) => m.id === id);
  Object.assign(game, {
    screen: 'fly', mission: id, score: 0, timeLeft: def.time, elapsed: 0,
    fuel: 1, damage: 0, flaps: false, crashed: false, landed: false,
    landingGrade: null, sunset: id === 'landing' ? 1 : 0,
    cratesInAir: [], particles: [], warning: '',
    rings: id === 'rally' ? makeRings() : null, nextRing: 0,
    zones: id === 'cargo' ? DROP_ZONES.map((z) => ({ ...z, done: false })) : null,
    crates: id === 'cargo' ? 6 : 0,
  });
  if (id === 'rally') {
    game.objectiveTitle = 'RING RALLY — 12 GATES';
    game.objectiveText = 'Fly through the gold ring. Centred gates score big and add time.';
    banner('RING RALLY', 'Gold ring is next — good hunting, pilot');
  } else if (id === 'cargo') {
    game.objectiveTitle = 'CARGO DROPS — 4 OUTPOSTS';
    game.objectiveText = 'SPACE drops a crate. Lead the orange zone; parachutes drift.';
    banner('CARGO DROPS', '6 crates aboard, 4 outposts waiting');
  } else {
    game.objectiveTitle = 'DUSK LANDING — RUNWAY 02';
    game.objectiveText = 'Gear G · flaps F · two red + two white PAPI = on glidepath.';
    banner('DUSK LANDING', 'Runway 02 ahead — bring her home gentle');
  }
  startAudio();
}

// ---------------------------------------------------------------- input
const keys = new Set();
const mouse = { x: VIEW.w / 2, y: VIEW.h / 2, active: false };
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  startAudio();
  if (game.screen === 'title') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') game.selected = (game.selected + 2) % 3;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') game.selected = (game.selected + 1) % 3;
    if (e.code === 'Enter' || e.code === 'Space') startMission(MISSIONS[game.selected].id);
    if (e.code === 'Digit1') startMission('rally');
    if (e.code === 'Digit2') startMission('cargo');
    if (e.code === 'Digit3') startMission('landing');
  } else if (game.screen === 'fly') {
    if (e.code === 'KeyP' || e.code === 'Escape') game.screen = 'pause';
    if (e.code === 'KeyC') game.camera = game.camera === 'chase' ? 'cockpit' : 'chase';
    if (e.code === 'KeyG') { plane.gearDown = !plane.gearDown; banner(plane.gearDown ? 'GEAR DOWN' : 'GEAR UP', '', 1.2); }
    if (e.code === 'KeyF') { game.flaps = !game.flaps; banner(game.flaps ? 'FLAPS DOWN' : 'FLAPS UP', '', 1.2); }
    if (e.code === 'Space') dropCrate();
    if (e.code === 'KeyR') startMission(game.mission);
  } else if (game.screen === 'pause') {
    if (e.code === 'KeyP' || e.code === 'Enter') game.screen = 'fly';
    if (e.code === 'Escape') toTitle();
  } else if (game.screen === 'debrief') {
    if (e.code === 'Enter') startMission(game.mission);
    if (e.code === 'Escape') toTitle();
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - rect.left) / rect.width * VIEW.w;
  mouse.y = (e.clientY - rect.top) / rect.height * VIEW.h;
  mouse.active = true;
});
canvas.addEventListener('click', (e) => {
  startAudio();
  if (game.screen !== 'title' || !titleLayout) return;
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) / rect.width * VIEW.w;
  const my = (e.clientY - rect.top) / rect.height * VIEW.h;
  const { x0, cardW, cardH, gap, y } = titleLayout;
  for (let i = 0; i < 3; i++) {
    const x = x0 + i * (cardW + gap);
    if (mx >= x && mx <= x + cardW && my >= y && my <= y + cardH) {
      game.selected = i;
      startMission(MISSIONS[i].id);
    }
  }
});
function toTitle() {
  game.screen = 'title';
  game.sunset = 0;
  Object.assign(plane, { x: -1050, y: 395, z: -2050, heading: 0.92, speed: 62, throttle: 0.66, pitch: 0.02, roll: 0.3, gear: 0, gearDown: false });
}
toTitle();

// ---------------------------------------------------------------- cargo
function dropCrate() {
  if (game.mission !== 'cargo' || game.crates <= 0 || game.landed) return;
  game.crates--;
  game.cratesInAir.push({
    x: plane.x, y: plane.y - 4, z: plane.z,
    vx: Math.sin(plane.heading) * plane.speed * 0.92,
    vz: Math.cos(plane.heading) * plane.speed * 0.92,
    vy: plane.vy, chute: 0,
  });
  banner('CRATE AWAY', `${game.crates} left aboard`, 1.4);
}
function updateCrates(dt) {
  for (const c of game.cratesInAir) {
    c.chute = Math.min(1, c.chute + dt * 1.4);
    const drag = c.chute > 0.6 ? 0.55 : 0.06;
    c.vx *= Math.exp(-drag * dt * 2.2);
    c.vz *= Math.exp(-drag * dt * 2.2);
    c.vy = Math.max(c.vy - 9.8 * dt * (1 - c.chute * 0.82), c.chute > 0.6 ? -6.5 : -40);
    c.x += (c.vx + 3.2 * c.chute) * dt; // prevailing westerly drift
    c.z += c.vz * dt;
    c.y += c.vy * dt;
    const ground = Math.max(terrainHeight(c.x, c.z), 0);
    if (c.y <= ground + 2) {
      c.landed = true;
      const zone = game.zones.find((z) => !z.done
        && Math.hypot(c.x - z.x, c.z - z.z) <= z.radius);
      if (zone) {
        zone.done = true;
        const acc = 1 - Math.hypot(c.x - zone.x, c.z - zone.z) / zone.radius;
        const pts = Math.round(400 + acc * 600);
        game.score += pts;
        banner(`DELIVERED — ${zone.name.toUpperCase()}`, `+${pts} · ${game.zones.filter((z) => z.done).length}/4 outposts supplied`);
        chimeGate(acc > 0.7);
        burst(c.x, ground + 8, c.z, '#8dff9a', 26);
        if (game.zones.every((z) => z.done)) finishSortie(false);
      } else {
        banner('CRATE LOST', ground <= 1 ? 'It splashed into the sea. Lead less, drop earlier.' : 'Missed the zone — watch the drift.');
        burst(c.x, ground + 6, c.z, '#ffb03a', 16);
        if (game.crates === 0 && !game.cratesInAir.some((k) => !k.landed)) {
          setTimeout(() => { if (game.screen === 'fly') finishSortie(false); }, 1600);
        }
      }
    }
  }
  game.cratesInAir = game.cratesInAir.filter((c) => !c.landed);
}

// ---------------------------------------------------------------- effects
function burst(x, y, z, colour, n, speed = 26) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.sin(i * 37) * 0.4;
    game.particles.push({
      x, y, z,
      vx: Math.cos(a) * speed * (0.4 + (i % 5) / 6),
      vy: Math.sin(i * 53) * speed * 0.5 + 8,
      vz: Math.sin(a) * speed * (0.4 + (i % 7) / 8),
      life: 1.1, maxLife: 1.1, colour, size: 3.2,
    });
  }
}
function updateParticles(dt) {
  for (const p of game.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy -= 6 * dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}
function drawParticles(ctx2, cam) {
  for (const p of game.particles) {
    const s = project(cam, p.x, p.y, p.z);
    if (!s) continue;
    ctx2.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx2.fillStyle = p.colour;
    ctx2.beginPath();
    ctx2.arc(s.x, s.y, Math.max(1.4, p.size * s.scale), 0, Math.PI * 2);
    ctx2.fill();
  }
  ctx2.globalAlpha = 1;
}
function drawCrates(ctx2, cam) {
  for (const c of game.cratesInAir) {
    const p = project(cam, c.x, c.y, c.z);
    if (!p) continue;
    const s = Math.max(3, 9 * p.scale);
    if (c.chute > 0.3) {
      ctx2.fillStyle = '#ff8a3d';
      ctx2.beginPath();
      ctx2.ellipse(p.x, p.y - s * 2.1, s * 2.0 * c.chute, s * 0.85, 0, Math.PI, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx2.lineWidth = 1.4;
      for (const off of [-1.7, -0.6, 0.6, 1.7]) {
        ctx2.beginPath();
        ctx2.moveTo(p.x + off * s * c.chute, p.y - s * 2.0);
        ctx2.lineTo(p.x, p.y - s * 0.4);
        ctx2.stroke();
      }
    }
    ctx2.fillStyle = '#a9743f';
    ctx2.fillRect(p.x - s * 0.75, p.y - s * 0.75, s * 1.5, s * 1.5);
    ctx2.strokeStyle = '#6e4a24'; ctx2.lineWidth = 2;
    ctx2.strokeRect(p.x - s * 0.75, p.y - s * 0.75, s * 1.5, s * 1.5);
    ctx2.beginPath();
    ctx2.moveTo(p.x - s * 0.75, p.y - s * 0.75); ctx2.lineTo(p.x + s * 0.75, p.y + s * 0.75);
    ctx2.moveTo(p.x + s * 0.75, p.y - s * 0.75); ctx2.lineTo(p.x - s * 0.75, p.y + s * 0.75);
    ctx2.stroke();
  }
}

// ---------------------------------------------------------------- flight
function finishSortie(crashed) {
  if (game.screen !== 'fly') return;
  game.crashed = crashed;
  game.screen = 'debrief';
  if (game.mission === 'rally') {
    game.summaryLabel = 'Gates cleared';
    game.summaryValue = `${game.rings.filter((r) => r.done).length} / 12`;
  } else if (game.mission === 'cargo') {
    game.summaryLabel = 'Outposts supplied';
    game.summaryValue = `${game.zones.filter((z) => z.done).length} / 4`;
  } else {
    game.summaryLabel = 'Touchdown';
    game.summaryValue = crashed ? '—' : 'Runway 02, Port Sable';
  }
  if (!crashed && game.score > (best[game.mission] || 0)) {
    best[game.mission] = game.score;
    localStorage.setItem('skyline-best', JSON.stringify(best));
  }
  if (!crashed) fanfare();
}

function touchdown() {
  const onRunway = isOverRunway(plane.x, plane.z, 6);
  const sink = -plane.vy;
  if (!onRunway) {
    game.damage = 1;
    burst(plane.x, plane.y + 4, plane.z, '#ff8a3d', 60, 40);
    burst(plane.x, plane.y + 8, plane.z, '#5a5a5a', 34, 22);
    thump(true);
    banner('DOWN IN THE ROUGH', 'Ternwater keeps another souvenir');
    finishSortie(true);
    return;
  }
  if (!plane.gearDown || plane.gear < 0.8) {
    game.damage = Math.min(1, game.damage + 0.55);
    thump(true);
    banner('BELLY LANDING!', 'The prop is shorter now. Gear is G, pilot.');
    game.landed = true;
    plane.y = WORLD.runway.elevation + 2.2;
    return;
  }
  if (sink > 7.5 || Math.abs(plane.roll) > 0.5) {
    game.damage = 1;
    burst(plane.x, plane.y + 4, plane.z, '#ff8a3d', 55, 38);
    thump(true);
    banner('GEAR COLLAPSED', `Sink rate ${sink.toFixed(1)} m/s was too much`);
    finishSortie(true);
    return;
  }
  thump(sink > 3.5);
  game.landed = true;
  plane.y = WORLD.runway.elevation + 3;
  if (sink > 3.5) game.damage = Math.min(0.9, game.damage + 0.25);
  let headingError = Math.abs(((plane.heading - WORLD.runway.heading) * 180 / Math.PI + 540) % 360 - 180);
  if (headingError > 90) headingError = 180 - headingError;
  const graded = gradeLanding({
    sinkRate: sink, headingErrorDeg: headingError,
    centrelineM: runwayLocal(plane.x, plane.z).across,
    speedKt: plane.speed * 1.944,
  });
  game.landingGrade = graded.grade;
  game.score += graded.score;
  banner(sink < 1.6 ? 'GREASED IT ON' : 'TOUCHDOWN', `${graded.grade} · +${graded.score}`);
  burst(plane.x, plane.y + 2, plane.z, '#ffffff', 22, 16);
}

function updateFlight(dt) {
  game.elapsed += dt;
  game.timeLeft -= dt;
  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    banner('TIME', game.mission === 'landing' ? 'Darkness wins this one' : 'The clock beats you home');
    finishSortie(game.mission === 'landing' && !game.landed);
    return;
  }
  // Controls: keyboard and mouse blend, keyboard wins when both speak.
  let rollInput = 0, pitchInput = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) rollInput -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) rollInput += 1;
  if (keys.has('ArrowUp')) pitchInput += 1;
  if (keys.has('ArrowDown')) pitchInput -= 1;
  if (rollInput === 0 && mouse.active) {
    rollInput = Math.max(-1, Math.min(1, (mouse.x - VIEW.w / 2) / 340));
    if (Math.abs(rollInput) < 0.08) rollInput = 0;
  }
  if (pitchInput === 0 && mouse.active) {
    pitchInput = Math.max(-1, Math.min(1, (VIEW.h * 0.46 - mouse.y) / 300));
    if (Math.abs(pitchInput) < 0.08) pitchInput = 0;
  }
  if (keys.has('KeyW') || keys.has('ShiftLeft') && false) plane.throttle += dt * 0.55;
  if (keys.has('KeyS')) plane.throttle -= dt * 0.55;
  if (keys.has('Equal')) plane.throttle += dt * 0.55;
  if (keys.has('Minus')) plane.throttle -= dt * 0.55;
  plane.throttle = Math.max(0, Math.min(1, plane.throttle));
  const boost = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && game.fuel > 0.02;

  const targetRoll = game.landed ? 0 : rollInput * 1.02;
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 3.4);
  const targetPitch = game.landed ? 0 : pitchInput * 0.40;
  const prevPitch = plane.pitch;
  plane.pitch += (targetPitch - plane.pitch) * Math.min(1, dt * 2.6);
  plane.gLoad = Math.max(0.2, 1 / Math.max(0.35, Math.cos(plane.roll))
    + (plane.pitch - prevPitch) / Math.max(dt, 0.001) * 0.55);

  const stalled = plane.speed < (game.flaps ? 21 : 26) && !game.landed;
  if (stalled) plane.pitch -= dt * 0.55;
  game.warning = '';
  if (stalled && plane.y - terrainHeight(plane.x, plane.z) > 25) {
    game.warning = '⚠ STALL — NOSE DOWN, POWER UP';
    if (time - game.stallWarned > 0.55) { stallHorn(true); game.stallWarned = time; }
  }

  const engineOut = game.fuel <= 0;
  const targetSpeed = game.landed ? 0
    : 16 + (engineOut ? 0 : plane.throttle * 66) + (boost ? 17 : 0)
      - Math.sin(plane.pitch) * 46 - (game.flaps ? 7 : 0) - (plane.gear > 0.5 ? 5 : 0);
  plane.speed += (Math.max(9, targetSpeed) - plane.speed) * Math.min(1, dt * 0.42);
  if (game.landed) plane.speed = Math.max(0, plane.speed - dt * 9);

  plane.heading += Math.sin(plane.roll) * 0.62 * (58 / Math.max(26, plane.speed)) * dt
    * (game.landed ? 0.25 : 1);
  const sink = stalled ? 7.5 : (game.flaps ? 0.6 : 1.5);
  plane.vy = game.landed ? 0 : Math.sin(plane.pitch) * plane.speed - sink;
  const groundSpeed = Math.cos(plane.pitch) * plane.speed;
  const prev = { x: plane.x, y: plane.y, z: plane.z };
  plane.x += Math.sin(plane.heading) * groundSpeed * dt;
  plane.z += Math.cos(plane.heading) * groundSpeed * dt;
  plane.y += plane.vy * dt;
  plane.y = Math.min(plane.y, 2400);
  plane.gear += ((plane.gearDown ? 1 : 0) - plane.gear) * Math.min(1, dt * 1.8);

  game.fuel = Math.max(0, game.fuel - dt * (0.0011 + plane.throttle * 0.0028 + (boost ? 0.009 : 0)));
  if (engineOut && !game.landed) game.warning = '⚠ FUEL EMPTY — GLIDE TO RUNWAY 02';
  else if (game.fuel < 0.18 && !game.landed) game.warning = game.warning || 'LOW FUEL';

  const groundH = Math.max(terrainHeight(plane.x, plane.z), 0);
  const agl = plane.y - groundH;
  if (!game.warning && agl < 55 && plane.vy < -7 && !isOverRunway(plane.x, plane.z, 260)) {
    game.warning = '⚠ TERRAIN — PULL UP';
  }
  if (plane.gLoad > 4.6) {
    game.damage = Math.min(1, game.damage + dt * 0.05);
    game.warning = '⚠ OVERSTRESS — EASE OFF';
  }
  game.shake = stalled ? 2.6 : boost ? 1.1 : plane.speed > 88 ? 0.8 : 0;

  // Wingtip vapour + exhaust smoke when hurt.
  if (plane.gLoad > 1.75 || plane.speed > 84) {
    for (const side of [-1, 1]) {
      game.particles.push({
        x: plane.x + Math.cos(plane.heading) * side * 15,
        y: plane.y + 1, z: plane.z - Math.sin(plane.heading) * side * 15,
        vx: 0, vy: -0.4, vz: 0, life: 0.85, maxLife: 0.85,
        colour: 'rgba(255,255,255,0.85)', size: 2.6,
      });
    }
  }
  if (game.damage > 0.45 && Math.random() < 0.6) {
    game.particles.push({
      x: plane.x, y: plane.y + 2, z: plane.z, vx: 0, vy: 3, vz: 0,
      life: 1.4, maxLife: 1.4, colour: 'rgba(70,70,70,0.8)', size: 4.2,
    });
  }

  // Ground contact.
  const gearClearance = plane.gear > 0.8 ? 3 : 2.2;
  if (!game.landed && plane.y <= groundH + gearClearance) {
    plane.y = groundH + gearClearance;
    touchdown();
    if (game.screen !== 'fly') return;
  }
  if (game.landed) {
    plane.y = WORLD.runway.elevation + gearClearance;
    if (plane.speed < 3.5) {
      game.score += Math.round(game.fuel * 200) + Math.round((1 - game.damage) * 200);
      finishSortie(false);
      return;
    }
  }

  // Ring gates: crossing the ring plane inside its radius.
  if (game.rings && game.nextRing < game.rings.length) {
    const ring = game.rings[game.nextRing];
    const axis = { x: Math.sin(ring.heading), z: Math.cos(ring.heading) };
    const before = (prev.x - ring.x) * axis.x + (prev.z - ring.z) * axis.z;
    const after = (plane.x - ring.x) * axis.x + (plane.z - ring.z) * axis.z;
    if (before < 0 && after >= 0) {
      const off = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z);
      if (off <= ring.radius) {
        ring.done = true;
        const accuracy = 1 - off / ring.radius;
        const pts = Math.round(300 + accuracy * 700);
        game.score += pts;
        game.timeLeft += 9;
        game.nextRing++;
        chimeGate(accuracy > 0.72);
        burst(ring.x, ring.y, ring.z, '#ffc233', 34, 30);
        if (game.nextRing >= game.rings.length) {
          game.score += Math.round(game.timeLeft) * 12;
          banner('COURSE COMPLETE!', `Time bonus banked · ${game.score} points`);
          finishSortie(false);
          return;
        }
        banner(accuracy > 0.72 ? 'DEAD CENTRE!' : 'GATE CLEAR',
          `+${pts} · +9s · ${game.nextRing}/12 gates`);
        game.objectiveText = `Gate ${game.nextRing + 1} of 12 — follow the gold arrow and light pillar.`;
      } else if (off < ring.radius * 2.4) {
        banner('MISSED THE GATE', 'Loop back — the gold ring is still waiting', 1.8);
      }
    }
  }
  updateCrates(dt);
  updateParticles(dt);
  updateAudio(plane, true);
}

function updateAttract(dt) {
  // Menu autopilot: a lazy circuit over the harbour and river mouth.
  plane.heading += dt * 0.055;
  plane.roll += ((0.34 + Math.sin(time * 0.24) * 0.16) - plane.roll) * dt;
  plane.pitch = 0.02 + Math.sin(time * 0.4) * 0.03;
  plane.speed = 62;
  plane.x += Math.sin(plane.heading) * plane.speed * dt;
  plane.z += Math.cos(plane.heading) * plane.speed * dt;
  plane.y += ((430 + Math.sin(time * 0.3) * 46) - plane.y) * dt * 0.5;
  plane.vy = Math.sin(time * 0.3) * 4;
  plane.gLoad = 1.12;
  updateParticles(dt);
}

// ---------------------------------------------------------------- draw
function currentTarget() {
  if (game.mission === 'rally' && game.rings && game.nextRing < game.rings.length) {
    return game.rings[game.nextRing];
  }
  if (game.mission === 'cargo' && game.zones) {
    return game.zones.find((z) => !z.done) || null;
  }
  if (game.mission === 'landing') return WORLD.runway;
  return null;
}

function draw() {
  const cam = makeCamera(plane, game.screen === 'fly' ? game.camera : 'chase');
  drawSky(ctx, cam, time, game.sunset);
  drawTerrain(ctx, cam, plane, time, game.sunset);
  drawRunway(ctx, cam, time);
  drawTownAndNature(ctx, cam, plane, time);
  if (game.zones) {
    for (const z of game.zones) if (!z.done) drawDropZone(ctx, cam, z, time);
  }
  if (game.rings) {
    // Far rings first so the gold gate paints over its neighbours.
    const order = game.rings.map((r, i) => ({ r, i }))
      .sort((a, b) => Math.hypot(b.r.x - plane.x, b.r.z - plane.z)
        - Math.hypot(a.r.x - plane.x, a.r.z - plane.z));
    for (const { r, i } of order) {
      drawRing(ctx, cam, r, r.done ? 'done' : i === game.nextRing ? 'next' : 'waiting', time);
    }
  }
  drawCrates(ctx, cam);
  drawParticles(ctx, cam);
  drawShadow(ctx, cam, plane);

  if (game.screen === 'title') {
    ctx.save(); ctx.translate(0, -118);
    drawAircraft(ctx, plane, time);
    ctx.restore();
    titleLayout = drawTitle(ctx, game.selected, time, best);
    return;
  }
  if (game.camera === 'cockpit') drawCockpitFrame(ctx, plane, time);
  else drawAircraft(ctx, plane, time, game.shake);

  drawCompassTape(ctx, plane.heading * 180 / Math.PI);
  drawTapes(ctx, plane);
  drawObjective(ctx, game, time);
  drawTargetArrow(ctx, plane, currentTarget());
  drawMinimap(ctx, plane, game);
  drawInstrumentPanel(ctx, plane, game);
  if (game.screen === 'pause') drawPause(ctx);
  if (game.screen === 'debrief') drawDebrief(ctx, game, gradeSortie(game.mission, game));
}

// ---------------------------------------------------------------- shots
// Deterministic poses for screenshots: ?shot=cover|cargo|landing|menu
function setupShot(name) {
  time = 14.2;
  if (name === 'menu') { toTitle(); plane.roll = 0.36; return; }
  if (name === 'cover') {
    startMission('rally');
    const ring = game.rings[1];
    game.rings[0].done = true;
    game.nextRing = 1;
    game.score = 8450;
    game.timeLeft = 96;
    game.fuel = 0.78;
    const back = 430;
    plane.x = ring.x - Math.sin(ring.heading) * back - Math.cos(ring.heading) * 95;
    plane.z = ring.z - Math.cos(ring.heading) * back + Math.sin(ring.heading) * 95;
    plane.y = ring.y + 14;
    plane.heading = ring.heading + 0.20;
    plane.roll = -0.38; plane.pitch = 0.03; plane.speed = 71; plane.throttle = 0.82;
    plane.vy = 2.1; plane.gLoad = 1.35;
    game.objectiveText = 'Gate 2 of 12 — follow the gold arrow and light pillar.';
    banner('DEAD CENTRE!', '+964 · +9s · 1/12 gates', 99);
    return;
  }
  if (name === 'cargo') {
    startMission('cargo');
    game.score = 5210; game.timeLeft = 132; game.fuel = 0.66; game.crates = 4;
    plane.x = -160; plane.z = -3220; plane.y = 360;
    plane.heading = 0.62; plane.roll = 0.30; plane.pitch = 0.01;
    plane.speed = 57; plane.throttle = 0.6; plane.vy = 0.4; plane.gLoad = 1.18;
    game.cratesInAir.push({
      x: 210, y: 235, z: -2780, vx: 9, vz: 26, vy: -6.5, chute: 1,
    });
    banner('CRATE AWAY', '4 left aboard', 99);
    return;
  }
  if (name === 'landing') {
    startMission('landing');
    const r = WORLD.runway;
    const back = 1020;
    plane.x = r.x - Math.sin(r.heading) * back + 26;
    plane.z = r.z - Math.cos(r.heading) * back;
    plane.y = 158;
    plane.heading = r.heading + 0.02;
    plane.roll = 0.07; plane.pitch = -0.055;
    plane.speed = 39; plane.throttle = 0.34; plane.vy = -3.1; plane.gLoad = 1.0;
    plane.gear = 1; plane.gearDown = true; game.flaps = true;
    game.score = 0; game.timeLeft = 168; game.fuel = 0.41;
    banner('ON GLIDEPATH', 'Two red, two white — hold her there', 99);
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (SHOT) {
    draw();
    requestAnimationFrame(frame);
    return;
  }
  time += dt;
  if (game.screen === 'title') updateAttract(dt);
  else if (game.screen === 'fly') updateFlight(dt);
  draw();
  requestAnimationFrame(frame);
}
if (SHOT) setupShot(SHOT);
requestAnimationFrame(frame);
