// The island of Ternwater: one analytic heightfield shared by the renderer,
// the physics and the minimap, so what you see is exactly what you can hit.
// Coordinates are metres: x east, z north, y up. Heading 0 faces north (+z).

export const WORLD = {
  seaLevel: 0,
  islandRadius: 5200,
  runway: { x: -350, z: -2600, heading: 0.32, length: 980, width: 46, elevation: 14 },
  town: { x: 520, z: -2350 },
  lighthouse: { x: 3050, z: 1450 },
};

// Deterministic value-noise so every visit (and every screenshot) sees the
// same island. No Math.random anywhere in world generation.
function hash(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}
function smoothNoise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
function fbm(x, z) {
  return smoothNoise(x, z, 1500) * 0.55 + smoothNoise(x + 900, z - 400, 720) * 0.28
       + smoothNoise(x - 300, z + 700, 340) * 0.12 + smoothNoise(x, z, 150) * 0.05;
}

// Named peaks give the skyline its recognisable silhouette.
const PEAKS = [
  { x: -2100, z: 1900, h: 640, r: 1500 },  // Mount Vesper, snow-capped
  { x: -900,  z: 2600, h: 470, r: 1200 },
  { x: 1500,  z: 2300, h: 520, r: 1350 },  // the Sisters
  { x: 2400,  z: 700,  h: 330, r: 1000 },
  { x: -2600, z: -200, h: 380, r: 1150 },
  { x: 900,   z: -900, h: 210, r: 900 },
  { x: -1500, z: -1500, h: 180, r: 850 },
];

// The River Liss winds from the northern peaks down past the town to the sea.
export function riverCentreX(z) {
  return 350 + Math.sin(z * 0.00055) * 650 + Math.sin(z * 0.0016 + 1.7) * 180;
}
export function riverDistance(x, z) {
  return Math.abs(x - riverCentreX(z));
}

function runwayFlatten(x, z) {
  const r = WORLD.runway;
  const dx = x - r.x, dz = z - r.z;
  const along = dx * Math.sin(r.heading) + dz * Math.cos(r.heading);
  const across = dx * Math.cos(r.heading) - dz * Math.sin(r.heading);
  const la = Math.abs(along) / (r.length * 0.72);
  const lb = Math.abs(across) / 260;
  const d = Math.max(la, lb);
  if (d >= 1) return null;
  const t = d * d * (3 - 2 * d);
  return { t, along, across };
}

export function terrainHeight(x, z) {
  const dist = Math.hypot(x, z * 0.92);
  const coast = Math.max(0, 1 - dist / WORLD.islandRadius);
  let h = Math.pow(coast, 1.35) * 300 * (0.35 + fbm(x, z));
  for (const p of PEAKS) {
    const d = Math.hypot(x - p.x, z - p.z) / p.r;
    if (d < 1.6) h += p.h * Math.exp(-d * d * 2.1);
  }
  // Carve the river valley so the water reads as a real feature.
  const rd = riverDistance(x, z);
  if (h > 4 && rd < 260) {
    const carve = Math.exp(-(rd / 95) * (rd / 95));
    h = h * (1 - carve * 0.88) + 3 * carve;
  }
  // Flatten the airfield plateau.
  const flat = runwayFlatten(x, z);
  if (flat) h = WORLD.runway.elevation + (h - WORLD.runway.elevation) * flat.t;
  if (dist > WORLD.islandRadius * 1.08) h = Math.min(h, -14);
  return h;
}

export function isOverRunway(x, z, margin = 0) {
  const r = WORLD.runway;
  const dx = x - r.x, dz = z - r.z;
  const along = dx * Math.sin(r.heading) + dz * Math.cos(r.heading);
  const across = dx * Math.cos(r.heading) - dz * Math.sin(r.heading);
  return Math.abs(along) <= r.length / 2 + margin && Math.abs(across) <= r.width / 2 + margin;
}
export function runwayLocal(x, z) {
  const r = WORLD.runway;
  const dx = x - r.x, dz = z - r.z;
  return {
    along: dx * Math.sin(r.heading) + dz * Math.cos(r.heading),
    across: dx * Math.cos(r.heading) - dz * Math.sin(r.heading),
  };
}

// Scattered set dressing, generated once from the same deterministic hash.
function scatter(count, accept) {
  const out = [];
  let i = 0, guard = 0;
  while (out.length < count && guard++ < count * 40) {
    const x = (hash(i, 7717) - 0.5) * 9800;
    const z = (hash(31337, i) - 0.5) * 9800;
    i++;
    const h = terrainHeight(x, z);
    if (accept(x, z, h)) out.push({ x, z, h, s: 0.7 + hash(i, 99) * 0.8, tone: hash(i, 55) });
  }
  return out;
}
export const TREES = scatter(900, (x, z, h) =>
  h > 6 && h < 300 && riverDistance(x, z) > 70 && !isOverRunway(x, z, 130)
  && Math.hypot(x - WORLD.town.x, z - WORLD.town.z) > 420);
export const ROCKS = scatter(160, (x, z, h) => h > 120 && h < 700);
export const BOATS = scatter(26, (x, z, h) => h < -6 && Math.hypot(x, z) < 7200);

// Port Sable: a little harbour town of pastel blocks beside the airfield.
export const BUILDINGS = (() => {
  const out = [];
  for (let i = 0; i < 130; i++) {
    const a = hash(i, 4242) * Math.PI * 2;
    const r = Math.pow(hash(4242, i), 0.6) * 430;
    const x = WORLD.town.x + Math.cos(a) * r;
    const z = WORLD.town.z + Math.sin(a) * r * 0.8;
    const h = terrainHeight(x, z);
    if (h < 3 || isOverRunway(x, z, 90)) continue;
    out.push({
      x, z, h,
      w: 22 + hash(i, 7) * 30, d: 22 + hash(i, 8) * 30,
      tall: 16 + Math.pow(hash(i, 9), 2) * 78,
      hue: [28, 42, 12, 195, 350, 160][i % 6],
      lit: hash(i, 10),
    });
  }
  return out;
})();

// Wind turbines on the western ridge — their slow rotors sell the scale.
export const TURBINES = [
  { x: -2450, z: 350 }, { x: -2280, z: 780 }, { x: -2620, z: -80 },
  { x: 2050, z: 1500 }, { x: 2280, z: 1150 },
].map((t) => ({ ...t, h: terrainHeight(t.x, t.z) }));

export function compassName(deg) {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return names[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}
