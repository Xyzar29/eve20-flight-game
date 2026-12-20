// Chase-camera renderer: a projected heightfield mesh for Ternwater island,
// with the sea, river, Port Sable, the airfield and the rally rings drawn as
// real geometry in the same projection, so depth always reads correctly.
import { WORLD, terrainHeight, riverDistance, TREES, ROCKS, BOATS, BUILDINGS, TURBINES } from './world.js';

export const VIEW = { w: 1280, h: 720, focal: 900 };
const SUN = { azimuth: 2.35, elevation: 0.62 }; // late-morning sun, south-east

export function makeCamera(plane, mode) {
  const back = mode === 'cockpit' ? 2 : 34;
  const lift = mode === 'cockpit' ? 2.4 : 10.5;
  const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
  const camPitch = plane.pitch * 0.55 - 0.045;
  const pos = {
    x: plane.x - fx * back * Math.cos(plane.pitch),
    y: plane.y + lift - Math.sin(plane.pitch) * back * 0.4,
    z: plane.z - fz * back * Math.cos(plane.pitch),
  };
  const fwd = {
    x: fx * Math.cos(camPitch), y: Math.sin(camPitch), z: fz * Math.cos(camPitch),
  };
  // Right vector, then roll the whole frame a little with the aircraft.
  let right = { x: fz, y: 0, z: -fx };
  let up = cross(fwd, right);
  const roll = plane.roll * (mode === 'cockpit' ? 0.92 : 0.38);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const r2 = {
    x: right.x * cr + up.x * sr, y: right.y * cr + up.y * sr, z: right.z * cr + up.z * sr,
  };
  const u2 = {
    x: up.x * cr - right.x * sr, y: up.y * cr - right.y * sr, z: up.z * cr - right.z * sr,
  };
  right = r2; up = u2;
  return { pos, fwd, right, up, heading: plane.heading };
}
function cross(a, b) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

export function project(cam, x, y, z) {
  const dx = x - cam.pos.x, dy = y - cam.pos.y, dz = z - cam.pos.z;
  const depth = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (depth < 2) return null;
  const rx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  const uy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
  return {
    x: VIEW.w / 2 + (rx / depth) * VIEW.focal,
    y: VIEW.h / 2 - (uy / depth) * VIEW.focal,
    scale: VIEW.focal / depth,
    depth,
  };
}

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function css(c, alpha = 1) {
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;
}
const FOG = [196, 226, 242];

function groundColour(x, z, h, slope, time) {
  let c;
  if (h < 1.2) {
    // Sea and river: teal deepening away from the shore, sun-glitter stripes.
    const glint = Math.sin(x * 0.045 + z * 0.11 + time * 1.6) > 0.93 ? 26 : 0;
    c = h < -8 ? [24, 105, 148] : [38, 140, 168];
    c = [c[0] + glint, c[1] + glint, c[2] + glint * 0.7];
    if (riverDistance(x, z) < 60 && h > -2) c = [52, 150, 178];
  } else if (h < 7) c = [232, 214, 160];                    // sand
  else if (h < 90) c = [96, 168, 84];                      // meadow
  else if (h < 230) c = [70, 140, 76];                     // forest green
  else if (h < 380) c = [104, 128, 84];                    // moor
  else if (h < 520) c = [128, 118, 108];                   // rock
  else c = [238, 244, 250];                                // snow
  if (slope > 0.55 && h > 40 && h < 520) c = mix(c, [122, 106, 92], Math.min(0.75, slope - 0.4));
  // Patchwork fields on the low flat land near the town.
  if (h > 6 && h < 70 && slope < 0.12) {
    const field = Math.floor(x / 340) + Math.floor(z / 340) * 7;
    if ((field & 3) === 0) c = [176, 190, 92];
    else if ((field & 3) === 1) c = [128, 178, 88];
  }
  return c;
}

export function drawSky(ctx, cam, time, sunset = 0) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  if (sunset > 0.5) {
    g.addColorStop(0, '#3d4a8f'); g.addColorStop(0.45, '#c65f7c');
    g.addColorStop(0.72, '#f59a5c'); g.addColorStop(1, '#ffd9a0');
  } else {
    g.addColorStop(0, '#3f8fd2'); g.addColorStop(0.42, '#79bde8');
    g.addColorStop(0.75, '#c4e6f5'); g.addColorStop(1, '#e8f4ec');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Sun disc + glow, placed by its true azimuth relative to the camera.
  const az = sunset > 0.5 ? 4.85 : SUN.azimuth;
  const el = sunset > 0.5 ? 0.10 : SUN.elevation;
  const dir = {
    x: Math.sin(az) * Math.cos(el), y: Math.sin(el), z: Math.cos(az) * Math.cos(el),
  };
  const p = project(cam, cam.pos.x + dir.x * 8000, cam.pos.y + dir.y * 8000, cam.pos.z + dir.z * 8000);
  if (p) {
    const glow = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 260);
    glow.addColorStop(0, sunset > 0.5 ? 'rgba(255,190,110,0.95)' : 'rgba(255,248,214,0.95)');
    glow.addColorStop(0.18, sunset > 0.5 ? 'rgba(255,150,80,0.45)' : 'rgba(255,244,190,0.4)');
    glow.addColorStop(1, 'rgba(255,244,190,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(p.x - 260, p.y - 260, 520, 520);
    ctx.fillStyle = sunset > 0.5 ? '#ffe3b0' : '#fffbe8';
    ctx.beginPath(); ctx.arc(p.x, p.y, 30, 0, Math.PI * 2); ctx.fill();
  }
  drawClouds(ctx, cam, time, sunset);
}

// Puffy billboard clouds drifting slowly over the island.
const CLOUDS = [];
for (let i = 0; i < 46; i++) {
  const a = i * 2.39996, r = 1800 + (i * 613) % 6800;
  CLOUDS.push({
    x: Math.cos(a) * r, z: Math.sin(a) * r,
    y: 780 + (i * 197) % 520, s: 260 + (i * 131) % 420, drift: 2 + (i % 5),
  });
}
function drawClouds(ctx, cam, time, sunset) {
  const puffs = [];
  for (const c of CLOUDS) {
    const x = c.x + ((time * c.drift) % 9000) - 4500;
    const p = project(cam, x, c.y, c.z);
    if (!p || p.x < -500 || p.x > VIEW.w + 500 || p.y < -260 || p.y > VIEW.h) continue;
    puffs.push({ p, s: c.s * p.scale });
  }
  puffs.sort((a, b) => b.p.depth - a.p.depth);
  for (const { p, s } of puffs) {
    const w = Math.min(s, 620);
    ctx.fillStyle = sunset > 0.5 ? 'rgba(255,205,190,0.82)' : 'rgba(255,255,255,0.88)';
    for (const [ox, oy, r] of [[0, 0, 0.30], [-0.34, 0.05, 0.22], [0.34, 0.04, 0.24], [-0.14, -0.10, 0.24], [0.16, -0.09, 0.21]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * w, r * w, r * w * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = sunset > 0.5 ? 'rgba(190,120,150,0.35)' : 'rgba(168,196,222,0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + w * 0.10, w * 0.42, w * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

const ROWS = 52, COLS = 37;
export function drawTerrain(ctx, cam, plane, time, sunset = 0) {
  const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
  const rx = fz, rz = -fx;
  const grid = [];
  for (let i = 0; i < ROWS; i++) {
    const d = 26 * Math.pow(1.135, i); // exponential rows out to ~9.5 km
    const half = d * 1.02 + 60;
    const row = [];
    for (let j = 0; j < COLS; j++) {
      const lat = -half + (2 * half * j) / (COLS - 1);
      const x = plane.x + fx * d + rx * lat;
      const z = plane.z + fz * d + rz * lat;
      const h = Math.max(terrainHeight(x, z), 0);
      row.push({ x, z, h, p: project(cam, x, h, z) });
    }
    grid.push(row);
  }
  const sunDir = { x: Math.sin(SUN.azimuth), z: Math.cos(SUN.azimuth) };
  for (let i = ROWS - 2; i >= 0; i--) {
    const dNear = 26 * Math.pow(1.135, i);
    const fogT = Math.min(0.88, Math.pow(dNear / 9500, 1.4));
    for (let j = 0; j < COLS - 1; j++) {
      const a = grid[i][j], b = grid[i][j + 1], c = grid[i + 1][j + 1], e = grid[i + 1][j];
      if (!a.p || !b.p || !c.p || !e.p) continue;
      const cx = (a.x + c.x) / 2, cz = (a.z + c.z) / 2;
      const ch = (a.h + b.h + c.h + e.h) / 4;
      const cell = Math.max(30, dNear * 0.14);
      const slope = Math.abs(b.h - a.h) / cell + Math.abs(e.h - a.h) / cell;
      let col = groundColour(cx, cz, ch, slope, time);
      // Cheap lambert shading from the height gradient.
      const gx = (b.h - a.h) / cell, gz = (e.h - a.h) / cell;
      const shade = 1 + Math.max(-0.34, Math.min(0.30, -(gx * sunDir.x + gz * sunDir.z) * 0.55));
      col = [col[0] * shade, col[1] * shade, col[2] * shade];
      // Deterministic per-quad tint so fields and forest read as patchwork.
      const tint = 0.92 + ((Math.sin(cx * 0.011 + cz * 0.017) * 43758.5) % 1 + 1) % 1 * 0.16;
      col = [col[0] * tint, col[1] * tint, col[2] * (2 - tint) * 0.98];
      if (sunset > 0.5) col = mix(col, [col[0] * 1.05, col[1] * 0.72, col[2] * 0.62], 0.45);
      col = mix(col, sunset > 0.5 ? [240, 170, 140] : FOG, fogT);
      ctx.fillStyle = css(col);
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(c.p.x, c.p.y); ctx.lineTo(e.p.x, e.p.y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = css(col); ctx.lineWidth = 1.6; ctx.stroke();
    }
  }
}

function poly(ctx, pts, fill) {
  if (pts.some((p) => !p)) return false;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fill();
  return true;
}

export function drawRunway(ctx, cam, time) {
  const r = WORLD.runway;
  const fx = Math.sin(r.heading), fz = Math.cos(r.heading);
  const rx = fz, rz = -fx;
  const corner = (along, across, lift = 0.6) => project(cam,
    r.x + fx * along + rx * across, r.elevation + lift, r.z + fz * along + rz * across);
  const L = r.length / 2, W = r.width / 2;
  // Apron, asphalt, shoulders.
  poly(ctx, [corner(-L - 70, -W - 46), corner(-L - 70, W + 46), corner(L + 70, W + 46), corner(L + 70, -W - 46)], '#8d9299');
  poly(ctx, [corner(-L, -W), corner(-L, W), corner(L, W), corner(L, -W)], '#3c4148');
  // Threshold piano keys + touchdown marks at both ends.
  for (const end of [-1, 1]) {
    for (let k = -3; k <= 3; k++) {
      const a0 = end * (L - 8), a1 = end * (L - 62);
      poly(ctx, [corner(a0, k * 6 - 2), corner(a0, k * 6 + 2), corner(a1, k * 6 + 2), corner(a1, k * 6 - 2)], '#e8ecf0');
    }
  }
  // Centreline dashes.
  for (let a = -L + 90; a < L - 80; a += 64) {
    poly(ctx, [corner(a, -1.1), corner(a, 1.1), corner(a + 34, 1.1), corner(a + 34, -1.1)], '#f4f7fa');
  }
  // Edge lines.
  for (const side of [-1, 1]) {
    poly(ctx, [corner(-L, side * (W - 1.6)), corner(-L, side * W), corner(L, side * W), corner(L, side * (W - 1.6))], '#dfe6ec');
  }
  // Glowing edge + threshold lights.
  for (let a = -L; a <= L; a += 82) {
    for (const side of [-1, 1]) {
      const p = corner(a, side * (W + 3), 1.6);
      if (!p) continue;
      const s = Math.max(1.6, 3.2 * p.scale);
      ctx.fillStyle = 'rgba(255,214,120,0.35)';
      ctx.beginPath(); ctx.arc(p.x, p.y, s * 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Sequenced approach flashers running out from the near threshold.
  for (let k = 1; k <= 9; k++) {
    const p = corner(-L - k * 62, 0, 2.2);
    if (!p) continue;
    const flash = ((time * 2.2 - k * 0.16) % 1 + 1) % 1 < 0.22;
    const s = Math.max(1.8, 3.6 * p.scale);
    ctx.fillStyle = flash ? 'rgba(255,255,255,0.95)' : 'rgba(255,214,120,0.85)';
    ctx.beginPath(); ctx.arc(p.x, p.y, flash ? s * 1.7 : s, 0, Math.PI * 2); ctx.fill();
    if (flash) {
      ctx.fillStyle = 'rgba(255,240,200,0.35)';
      ctx.beginPath(); ctx.arc(p.x, p.y, s * 4.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  // PAPI lights beside the near threshold.
  for (let k = 0; k < 4; k++) {
    const p = corner(-L + 120, -W - 14 - k * 7, 2);
    if (!p) continue;
    ctx.fillStyle = k < 2 ? '#ff5a4e' : '#ffffff';
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, 3.4 * p.scale), 0, Math.PI * 2); ctx.fill();
  }
  // Hangars + control tower.
  drawBuilding(ctx, cam, r.x - rx * 150 - fx * 180, r.z - rz * 150 - fz * 180, r.elevation, 90, 60, 26, 210, time);
  drawBuilding(ctx, cam, r.x - rx * 150 + fx * 40, r.z - rz * 150 + fz * 40, r.elevation, 70, 54, 22, 24, time);
  const tx = r.x - rx * 170 + fx * 300, tz = r.z - rz * 170 + fz * 300;
  drawBuilding(ctx, cam, tx, tz, r.elevation, 20, 20, 64, 200, time);
  const cab = project(cam, tx, r.elevation + 70, tz);
  if (cab) {
    ctx.fillStyle = '#bfe9ff';
    const s = Math.max(3, 15 * cab.scale);
    ctx.fillRect(cab.x - s, cab.y - s * 0.55, s * 2, s * 1.1);
  }
}

function drawBuilding(ctx, cam, x, z, baseH, w, d, tall, hue, time) {
  const c = [
    [x - w / 2, z - d / 2], [x + w / 2, z - d / 2],
    [x + w / 2, z + d / 2], [x - w / 2, z + d / 2],
  ];
  const bot = c.map(([bx, bz]) => project(cam, bx, baseH, bz));
  const top = c.map(([bx, bz]) => project(cam, bx, baseH + tall, bz));
  if (bot.some((p) => !p) || top.some((p) => !p)) return;
  const order = [0, 1, 2, 3].sort((i, j) =>
    ((bot[j].depth + bot[(j + 1) % 4].depth) - (bot[i].depth + bot[(i + 1) % 4].depth)));
  for (const i of order.slice(0, 2)) {
    const j = (i + 1) % 4;
    const lit = i === 1 || i === 2;
    poly(ctx, [bot[i], bot[j], top[j], top[i]],
      `hsl(${hue},${lit ? 34 : 26}%,${lit ? 62 : 46}%)`);
    // Lit windows on the two visible faces.
    const cols = Math.max(2, Math.floor(w / 13)), rows = Math.max(2, Math.floor(tall / 13));
    for (let wy = 0; wy < rows; wy++) {
      for (let wx = 0; wx < cols; wx++) {
        const u = (wx + 0.5) / cols, v = (wy + 0.5) / rows;
        const px = bot[i].x + (bot[j].x - bot[i].x) * u + (top[i].x - bot[i].x) * v;
        const py = bot[i].y + (bot[j].y - bot[i].y) * u + (top[i].y - bot[i].y) * v;
        const s = Math.max(1, 2.6 * bot[i].scale);
        if (s < 1.1) continue;
        ctx.fillStyle = ((wx * 7 + wy * 13 + i) % 3 === 0) ? 'rgba(255,226,150,0.95)' : 'rgba(40,70,96,0.85)';
        ctx.fillRect(px - s / 2, py - s / 2, s, s * 1.25);
      }
    }
  }
  poly(ctx, top, `hsl(${hue},30%,38%)`);
}

export function drawTownAndNature(ctx, cam, plane, time) {
  const items = [];
  for (const b of BUILDINGS) {
    const d = Math.hypot(b.x - plane.x, b.z - plane.z);
    if (d < 4200) items.push({ d, draw: () => drawBuilding(ctx, cam, b.x, b.z, b.h, b.w, b.d, b.tall, b.hue, time) });
  }
  for (const t of TREES) {
    const d = Math.hypot(t.x - plane.x, t.z - plane.z);
    if (d < 2400) items.push({ d, draw: () => drawTree(ctx, cam, t) });
  }
  for (const r of ROCKS) {
    const d = Math.hypot(r.x - plane.x, r.z - plane.z);
    if (d < 3200) items.push({ d, draw: () => drawRock(ctx, cam, r) });
  }
  for (const b of BOATS) {
    const d = Math.hypot(b.x - plane.x, b.z - plane.z);
    if (d < 4200) items.push({ d, draw: () => drawBoat(ctx, cam, b, time) });
  }
  for (const t of TURBINES) {
    const d = Math.hypot(t.x - plane.x, t.z - plane.z);
    if (d < 5200) items.push({ d, draw: () => drawTurbine(ctx, cam, t, time) });
  }
  const lh = WORLD.lighthouse;
  const lhd = Math.hypot(lh.x - plane.x, lh.z - plane.z);
  if (lhd < 7000) items.push({ d: lhd, draw: () => drawLighthouse(ctx, cam, time) });
  items.sort((a, b) => b.d - a.d);
  for (const it of items) it.draw();
}

function drawTree(ctx, cam, t) {
  const base = project(cam, t.x, t.h, t.z);
  const top = project(cam, t.x, t.h + 23 * t.s, t.z);
  if (!base || !top) return;
  const w = Math.max(1.2, 10 * t.s * base.scale);
  if (w < 1.3) return;
  ctx.fillStyle = t.tone > 0.5 ? '#2e6b34' : '#3c7d3a';
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(base.x - w, base.y); ctx.lineTo(base.x + w, base.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(90,160,80,0.8)';
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(base.x - w * 0.45, base.y - (base.y - top.y) * 0.35);
  ctx.lineTo(base.x + w * 0.2, base.y - (base.y - top.y) * 0.35);
  ctx.closePath(); ctx.fill();
}
function drawRock(ctx, cam, r) {
  const base = project(cam, r.x, r.h, r.z);
  if (!base) return;
  const w = Math.max(2, 26 * r.s * base.scale), h = w * 0.72;
  if (w < 2.2) return;
  ctx.fillStyle = '#7d7468';
  ctx.beginPath();
  ctx.moveTo(base.x - w, base.y); ctx.lineTo(base.x - w * 0.3, base.y - h);
  ctx.lineTo(base.x + w * 0.45, base.y - h * 0.8); ctx.lineTo(base.x + w, base.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(base.x - w * 0.3, base.y - h); ctx.lineTo(base.x + w * 0.45, base.y - h * 0.8);
  ctx.lineTo(base.x + w * 0.1, base.y - h * 0.35); ctx.closePath(); ctx.fill();
}
function drawBoat(ctx, cam, b, time) {
  const bob = Math.sin(time * 0.9 + b.x * 0.01) * 0.7;
  const p = project(cam, b.x, bob + 2, b.z);
  if (!p) return;
  const s = Math.max(1.5, 15 * b.s * p.scale);
  if (s < 2) return;
  ctx.fillStyle = '#f2f5f7';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - s * 1.7); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x + s * 0.95, p.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c8452c';
  ctx.beginPath();
  ctx.moveTo(p.x - s * 0.8, p.y + s * 0.12); ctx.lineTo(p.x + s * 1.05, p.y + s * 0.12);
  ctx.lineTo(p.x + s * 0.7, p.y + s * 0.42); ctx.lineTo(p.x - s * 0.45, p.y + s * 0.42);
  ctx.closePath(); ctx.fill();
}
function drawTurbine(ctx, cam, t, time) {
  const base = project(cam, t.x, t.h, t.z);
  const hub = project(cam, t.x, t.h + 88, t.z);
  if (!base || !hub) return;
  ctx.strokeStyle = '#eef2f4';
  ctx.lineWidth = Math.max(1, 3.2 * base.scale);
  ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(hub.x, hub.y); ctx.stroke();
  const r = Math.max(3, 42 * hub.scale);
  ctx.lineWidth = Math.max(1, 2.6 * hub.scale);
  for (let k = 0; k < 3; k++) {
    const a = time * 0.85 + k * (Math.PI * 2 / 3) + t.x * 0.001;
    ctx.beginPath();
    ctx.moveTo(hub.x, hub.y);
    ctx.lineTo(hub.x + Math.cos(a) * r, hub.y + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(hub.x, hub.y, Math.max(1.4, 3 * hub.scale), 0, Math.PI * 2); ctx.fill();
}
function drawLighthouse(ctx, cam, time) {
  const lh = WORLD.lighthouse;
  const baseH = Math.max(terrainHeight(lh.x, lh.z), 4);
  const bands = ['#d64541', '#f4f1ea', '#d64541', '#f4f1ea', '#d64541'];
  let prev = null;
  for (let i = 0; i <= bands.length; i++) {
    const y = baseH + i * 15;
    const w = 13 - i * 1.3;
    const l = project(cam, lh.x - w, y, lh.z), r = project(cam, lh.x + w, y, lh.z);
    if (l && r && prev) poly(ctx, [prev.l, prev.r, r, l], bands[i - 1]);
    prev = { l, r };
  }
  const lamp = project(cam, lh.x, baseH + 82, lh.z);
  if (lamp) {
    const sweep = Math.sin(time * 0.7) * 0.9;
    const beam = ctx.createLinearGradient(lamp.x, lamp.y, lamp.x + Math.cos(sweep) * 420, lamp.y + Math.sin(sweep) * 60);
    beam.addColorStop(0, 'rgba(255,240,180,0.5)');
    beam.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(lamp.x, lamp.y);
    ctx.lineTo(lamp.x + Math.cos(sweep) * 420, lamp.y + Math.sin(sweep) * 60 - 26);
    ctx.lineTo(lamp.x + Math.cos(sweep) * 420, lamp.y + Math.sin(sweep) * 60 + 26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y, Math.max(2.4, 6 * lamp.scale), 0, Math.PI * 2); ctx.fill();
  }
}

// A rally ring: a glowing torus of light standing across the course.
export function drawRing(ctx, cam, ring, state, time) {
  const fx = Math.sin(ring.heading), fz = Math.cos(ring.heading);
  const rx = fz, rz = -fx;
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const lx = Math.cos(a) * ring.radius, ly = Math.sin(a) * ring.radius;
    const p = project(cam, ring.x + rx * lx, ring.y + ly, ring.z + rz * lx);
    if (!p) return;
    pts.push(p);
  }
  const centre = project(cam, ring.x, ring.y, ring.z);
  if (!centre) return;
  const next = state === 'next';
  const done = state === 'done';
  const pulse = next ? 1 + Math.sin(time * 5) * 0.16 : 1;
  // Light pillar to the ground so the next gate is findable from anywhere.
  if (next) {
    const foot = project(cam, ring.x, Math.max(terrainHeight(ring.x, ring.z), 0), ring.z);
    if (foot) {
      const g = ctx.createLinearGradient(0, centre.y, 0, foot.y);
      g.addColorStop(0, 'rgba(255,196,64,0.34)');
      g.addColorStop(1, 'rgba(255,196,64,0.02)');
      ctx.fillStyle = g;
      const w = Math.max(3, ring.radius * 0.34 * centre.scale);
      ctx.fillRect(centre.x - w / 2, centre.y, w, foot.y - centre.y);
    }
  }
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  ctx.strokeStyle = done ? 'rgba(110,230,160,0.20)' : next ? 'rgba(255,176,32,0.38)' : 'rgba(64,200,255,0.30)';
  ctx.lineWidth = Math.max(3, 15 * centre.scale * pulse);
  trace(); ctx.stroke();
  ctx.strokeStyle = done ? 'rgba(140,240,180,0.55)' : next ? '#ffc233' : '#57d7ff';
  ctx.lineWidth = Math.max(1.6, 6.5 * centre.scale * pulse);
  trace(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = Math.max(1, 2.2 * centre.scale);
  trace(); ctx.stroke();
  // Chevrons on the rim pointing the way through.
  if (!done) {
    ctx.fillStyle = next ? '#ffd76a' : '#aee9ff';
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + time * (next ? 0.9 : 0.35);
      const lx = Math.cos(a) * ring.radius, ly = Math.sin(a) * ring.radius;
      const p = project(cam, ring.x + rx * lx, ring.y + ly, ring.z + rz * lx);
      if (!p) continue;
      const s = Math.max(2, 7 * p.scale);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(-a);
      ctx.beginPath();
      ctx.moveTo(s, 0); ctx.lineTo(-s * 0.6, -s * 0.7); ctx.lineTo(-s * 0.6, s * 0.7);
      ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
  void fx; void fz;
}

export function drawDropZone(ctx, cam, zone, time) {
  const pts = [];
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const x = zone.x + Math.cos(a) * zone.radius;
    const z = zone.z + Math.sin(a) * zone.radius;
    const p = project(cam, x, Math.max(terrainHeight(x, z), 0) + 2, z);
    if (!p) return;
    pts.push(p);
  }
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,120,60,0.20)';
  ctx.fill();
  ctx.strokeStyle = '#ff8a3d';
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 10]);
  ctx.lineDashOffset = -time * 60;
  ctx.stroke();
  ctx.setLineDash([]);
  const c = project(cam, zone.x, Math.max(terrainHeight(zone.x, zone.z), 0) + 3, zone.z);
  if (c) {
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${Math.max(11, 26 * c.scale)}px system-ui,sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('DROP', c.x, c.y);
  }
}
