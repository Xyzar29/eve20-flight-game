// Flight instruments: heading tape, airspeed and altitude tapes, a lit
// six-pack gauge panel, throttle/fuel/damage bars and the island minimap.
// Everything a screenshot needs to prove "instruments lit, HUD live".
import { VIEW } from './render.js';
import { WORLD, terrainHeight, compassName } from './world.js';

const INK = '#eaf6ff';
const DIM = 'rgba(190,220,240,0.75)';
const AMBER = '#ffc233';
const PANEL = 'rgba(10,26,40,0.72)';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = 'rgba(120,200,245,0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill(); ctx.stroke();
}
function label(ctx, text, x, y, size = 13, colour = DIM, align = 'center', weight = 700) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui,sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

export function drawCompassTape(ctx, headingDeg) {
  const cx = VIEW.w / 2, y = 18, w = 520;
  panel(ctx, cx - w / 2, y, w, 44, 10);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx - w / 2, y, w, 44, 10); ctx.clip();
  const pxPerDeg = 3.4;
  for (let d = -90; d <= 90; d += 5) {
    const deg = Math.round((headingDeg + d) / 5) * 5;
    const off = ((deg - headingDeg + 540) % 360) - 180;
    const x = cx + off * pxPerDeg;
    const norm = ((deg % 360) + 360) % 360;
    const major = norm % 30 === 0;
    ctx.strokeStyle = major ? INK : DIM;
    ctx.lineWidth = major ? 2.4 : 1.4;
    ctx.beginPath(); ctx.moveTo(x, y + 30); ctx.lineTo(x, y + (major ? 16 : 23)); ctx.stroke();
    if (major) {
      const name = norm % 90 === 0 ? compassName(norm) : String(norm / 10).padStart(2, '0');
      label(ctx, name, x, y + 15, norm % 90 === 0 ? 17 : 13, norm === 0 ? AMBER : INK);
    }
  }
  ctx.restore();
  // Lubber line + digital readout.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(cx - 9, y + 44); ctx.lineTo(cx + 9, y + 44); ctx.lineTo(cx, y + 58);
  ctx.closePath(); ctx.fill();
  panel(ctx, cx - 52, y + 58, 104, 30, 8);
  const hdg = String(Math.round(((headingDeg % 360) + 360) % 360)).padStart(3, '0');
  label(ctx, `HDG ${hdg}°`, cx, y + 79, 17, INK);
}

function drawTape(ctx, x, cy, value, step, fmt, title, colour) {
  const h = 330, w = 86;
  panel(ctx, x, cy - h / 2, w, h, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, cy - h / 2, w, h, 12); ctx.clip();
  const pxPerUnit = h / (step * 6);
  const base = Math.round(value / step) * step;
  for (let i = -4; i <= 4; i++) {
    const v = base + i * step;
    if (v < 0) continue;
    const y = cy - (v - value) * pxPerUnit;
    ctx.strokeStyle = DIM; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + w - 18, y); ctx.lineTo(x + w - 6, y); ctx.stroke();
    label(ctx, fmt(v), x + w - 24, y + 5, 15, INK, 'right');
  }
  ctx.restore();
  // Current-value window with pointer.
  ctx.fillStyle = 'rgba(6,18,30,0.92)';
  ctx.strokeStyle = colour; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x + 4, cy - 21, w - 8, 42, 8); ctx.fill(); ctx.stroke();
  label(ctx, fmt(Math.round(value)), x + w / 2, cy + 8, 24, '#ffffff');
  label(ctx, title, x + w / 2, cy - h / 2 - 10, 14, colour);
}

export function drawTapes(ctx, plane) {
  const knots = plane.speed * 1.944;
  const feet = plane.y * 3.281;
  drawTape(ctx, 26, 330, knots, 20, (v) => String(v), 'AIRSPEED KT', '#57d7ff');
  drawTape(ctx, VIEW.w - 112, 330, feet, 200, (v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v), 'ALTITUDE FT', '#8dff9a');
  // Vertical speed + AGL under the altitude tape.
  const vs = Math.round(plane.vy * 196.85);
  const agl = Math.max(0, Math.round((plane.y - Math.max(terrainHeight(plane.x, plane.z), 0)) * 3.281));
  panel(ctx, VIEW.w - 112, 512, 86, 64, 10);
  label(ctx, 'V/S FPM', VIEW.w - 69, 532, 11, DIM);
  label(ctx, `${vs > 0 ? '+' : ''}${vs}`, VIEW.w - 69, 556, 19, vs < -900 ? '#ff7a6a' : INK);
  panel(ctx, 26, 512, 86, 64, 10);
  label(ctx, 'AGL FT', 69, 532, 11, DIM);
  label(ctx, String(agl), 69, 556, 19, agl < 300 ? AMBER : INK);
}

function gauge(ctx, cx, cy, r, title, frac, text, colour, redFrom = null) {
  ctx.fillStyle = '#0b1c2c';
  ctx.strokeStyle = 'rgba(150,210,245,0.7)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
  if (redFrom !== null) {
    ctx.strokeStyle = '#ff5a4e'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy, r - 7, a0 + (a1 - a0) * redFrom, a1); ctx.stroke();
  }
  ctx.strokeStyle = colour; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, r - 7, a0, a0 + (a1 - a0) * Math.max(0, Math.min(1, frac))); ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = a0 + (a1 - a0) * (i / 10);
    ctx.strokeStyle = i % 5 === 0 ? INK : DIM;
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 15), cy + Math.sin(a) * (r - 15));
    ctx.lineTo(cx + Math.cos(a) * (r - 21), cy + Math.sin(a) * (r - 21));
    ctx.stroke();
  }
  const na = a0 + (a1 - a0) * Math.max(0, Math.min(1, frac));
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * 8, cy - Math.sin(na) * 8);
  ctx.lineTo(cx + Math.cos(na) * (r - 18), cy + Math.sin(na) * (r - 18));
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
  label(ctx, text, cx, cy + r * 0.66, 15, '#ffffff');
  label(ctx, title, cx, cy + r + 17, 11.5, DIM);
}

function attitudeBall(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll);
  const pitchPx = plane.pitch * r * 1.5;
  const sky = ctx.createLinearGradient(0, -r, 0, r);
  sky.addColorStop(0, '#3f9be0'); sky.addColorStop(0.5, '#9fd4f2');
  sky.addColorStop(0.52, '#8a6a48'); sky.addColorStop(1, '#5d4630');
  ctx.fillStyle = sky;
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 3.2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r * 1.6, pitchPx - 1.6, r * 3.2, 3.2);
  ctx.restore();
  ctx.strokeStyle = 'rgba(150,210,245,0.7)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.18, cy);
  ctx.lineTo(cx, cy + 7); ctx.lineTo(cx + r * 0.18, cy); ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
  label(ctx, 'ATTITUDE', cx, cy + r + 17, 11.5, DIM);
}

export function drawInstrumentPanel(ctx, plane, game) {
  const w = 640, h = 146, x = VIEW.w / 2 - w / 2, y = VIEW.h - h - 10;
  panel(ctx, x, y, w, h, 16);
  const cy = y + 54, r = 42;
  gauge(ctx, x + 66, cy, r, 'AIRSPEED', plane.speed * 1.944 / 220,
    String(Math.round(plane.speed * 1.944)), '#57d7ff', 0.86);
  attitudeBall(ctx, x + 172, cy, r, plane);
  gauge(ctx, x + 278, cy, r, 'ALTIMETER', (plane.y * 3.281 % 1000) / 1000,
    String(Math.round(plane.y * 3.281)), '#8dff9a');
  gauge(ctx, x + 384, cy, r, 'RPM x100', 0.18 + plane.throttle * 0.78,
    String(Math.round(6 + plane.throttle * 19)), AMBER, 0.92);
  // Throttle, fuel and hull bars.
  const bx = x + 448, bw = 168;
  const bar = (yy, title, frac, colour, text) => {
    label(ctx, title, bx, yy + 4, 12, DIM, 'left');
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.roundRect(bx + 62, yy - 8, bw - 62, 15, 7); ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.roundRect(bx + 62, yy - 8, Math.max(6, (bw - 62) * Math.max(0, Math.min(1, frac))), 15, 7); ctx.fill();
    label(ctx, text, bx + bw - 5, yy + 4, 12, '#0b1c2c', 'right', 900);
  };
  bar(y + 30, 'THR', plane.throttle, '#57d7ff', `${Math.round(plane.throttle * 100)}%`);
  bar(y + 58, 'FUEL', game.fuel, game.fuel < 0.22 ? '#ff5a4e' : '#8dff9a', `${Math.round(game.fuel * 100)}%`);
  bar(y + 86, 'HULL', 1 - game.damage, game.damage > 0.55 ? '#ff5a4e' : AMBER, `${Math.round((1 - game.damage) * 100)}%`);
  label(ctx, `GEAR ${plane.gear > 0.5 ? 'DOWN' : 'UP'} · FLAPS ${game.flaps ? 'DOWN' : 'UP'} · G ${plane.gLoad.toFixed(1)}`,
    x + w / 2, y + h - 8, 12.5, DIM);
}

export function drawMinimap(ctx, plane, game) {
  const s = 190, x = VIEW.w - s - 128, y = VIEW.h - s - 162;
  panel(ctx, x, y, s, s, 14);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, s, s, 14); ctx.clip();
  ctx.fillStyle = '#17557f';
  ctx.fillRect(x, y, s, s);
  const scale = s / 11800;
  const mx = (wx) => x + s / 2 + wx * scale;
  const mz = (wz) => y + s / 2 - wz * scale;
  // Island silhouette from the same heightfield (coarse cells).
  for (let gz = -5600; gz <= 5600; gz += 400) {
    for (let gx = -5600; gx <= 5600; gx += 400) {
      const h = terrainHeight(gx, gz);
      if (h <= 0) continue;
      ctx.fillStyle = h > 520 ? '#f2f6f9' : h > 340 ? '#9a8f7c' : h > 190 ? '#6f9a5e' : h > 60 ? '#4d9a58' : '#79b96a';
      ctx.fillRect(mx(gx) - 4, mz(gz) - 4, 8, 8);
    }
  }
  // Runway tick.
  const r = WORLD.runway;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(mx(r.x - Math.sin(r.heading) * 490), mz(r.z - Math.cos(r.heading) * 490));
  ctx.lineTo(mx(r.x + Math.sin(r.heading) * 490), mz(r.z + Math.cos(r.heading) * 490));
  ctx.stroke();
  // Course rings / drop zones.
  if (game.rings) {
    game.rings.forEach((ring, i) => {
      ctx.strokeStyle = ring.done ? '#6ee6a0' : i === game.nextRing ? AMBER : '#57d7ff';
      ctx.lineWidth = i === game.nextRing ? 3.4 : 2.2;
      ctx.beginPath(); ctx.arc(mx(ring.x), mz(ring.z), i === game.nextRing ? 7 : 5, 0, Math.PI * 2); ctx.stroke();
    });
  }
  if (game.zones) {
    for (const z of game.zones) {
      ctx.fillStyle = z.done ? '#6ee6a0' : '#ff8a3d';
      ctx.beginPath(); ctx.arc(mx(z.x), mz(z.z), 6, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Aircraft arrow.
  ctx.save();
  ctx.translate(mx(plane.x), mz(plane.z));
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#12344d'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  label(ctx, 'TERNWATER', x + s / 2, y + 18, 12, INK);
  label(ctx, 'N ↑', x + s - 24, y + 18, 12, AMBER);
}

export function drawObjective(ctx, game, time) {
  const w = 560, x = VIEW.w / 2 - w / 2, y = 100;
  panel(ctx, x, y, w, 52, 12);
  label(ctx, game.objectiveTitle, VIEW.w / 2, y + 23, 16, AMBER);
  label(ctx, game.objectiveText, VIEW.w / 2, y + 43, 15, INK);
  // Score / timer / progress chips, top corners.
  panel(ctx, 24, 18, 210, 74, 12);
  label(ctx, 'SCORE', 129, 40, 12, DIM);
  label(ctx, String(game.score).padStart(6, '0'), 129, 70, 30, '#ffffff');
  panel(ctx, VIEW.w - 234, 18, 210, 74, 12);
  const t = Math.max(0, game.timeLeft);
  const mm = Math.floor(t / 60), ss = Math.floor(t % 60);
  label(ctx, game.mission === 'landing' ? 'DUSK IN' : 'TIME LEFT', VIEW.w - 129, 40, 12, DIM);
  label(ctx, `${mm}:${String(ss).padStart(2, '0')}`, VIEW.w - 129, 70, 30, t < 30 ? '#ff7a6a' : '#ffffff');
  if (game.banner && time < game.bannerUntil) {
    const a = Math.min(1, (game.bannerUntil - time) / 0.5);
    ctx.globalAlpha = a;
    ctx.shadowColor='rgba(6,24,42,0.65)'; ctx.shadowBlur=10;
    label(ctx, game.banner, VIEW.w / 2, 198, 42, '#ffffff');
    if (game.bannerSub) label(ctx, game.bannerSub, VIEW.w / 2, 228, 20, AMBER);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
  if (game.warning) {
    const flash = (time % 0.8) < 0.5;
    if (flash) {
      ctx.fillStyle = 'rgba(160,24,16,0.85)';
      ctx.beginPath(); ctx.roundRect(VIEW.w / 2 - 150, 262, 300, 40, 10); ctx.fill();
      label(ctx, game.warning, VIEW.w / 2, 289, 22, '#ffffff');
    }
  }
}

export function drawTargetArrow(ctx, plane, target) {
  if (!target) return;
  const dx = target.x - plane.x, dz = target.z - plane.z;
  const dist = Math.hypot(dx, dz);
  const bearing = Math.atan2(dx, dz);
  let rel = bearing - plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const cx = VIEW.w / 2, cy = 368;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rel);
  ctx.fillStyle = AMBER;
  ctx.strokeStyle = 'rgba(90,55,0,0.8)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -118); ctx.lineTo(15, -88); ctx.lineTo(5, -88);
  ctx.lineTo(5, -66); ctx.lineTo(-5, -66); ctx.lineTo(-5, -88); ctx.lineTo(-15, -88);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  label(ctx, `${(dist / 1000).toFixed(1)} km`, cx + 52, cy - 96, 16, AMBER);
}
