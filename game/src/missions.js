// Three sorties over Ternwater, sharing one aircraft and one island:
// the Ring Rally (timed gates), Cargo Drops (parachute deliveries) and
// the Dusk Landing (a scored approach onto runway 02 at sunset).
import { WORLD, terrainHeight } from './world.js';

export const MISSIONS = [
  {
    id: 'rally',
    name: '1 · RING RALLY',
    tag: 'Thread 12 glowing gates around the island',
    detail: 'Gold ring is next. Clean centres score more; every gate adds time.',
    time: 150,
  },
  {
    id: 'cargo',
    name: '2 · CARGO DROPS',
    tag: 'Parachute supplies to 4 island outposts',
    detail: 'Line up over the orange DROP zone and press SPACE. Lead your drop!',
    time: 210,
  },
  {
    id: 'landing',
    name: '3 · DUSK LANDING',
    tag: 'Bring her home onto runway 02 before dark',
    detail: 'Gear down (G), flaps (F), gentle sink rate. PAPI lights guide you in.',
    time: 240,
  },
];

// A course that tours the whole island: harbour, river, peaks, lighthouse.
const RING_SPOTS = [
  [-350, -1500, 210], [500, -900, 260], [1250, -250, 330], [2050, 650, 420],
  [2900, 1400, 360], [2150, 2150, 520], [1150, 2450, 600], [150, 2050, 480],
  [-950, 1500, 560], [-1950, 750, 520], [-2250, -350, 400], [-1350, -1250, 300],
];
export function makeRings() {
  return RING_SPOTS.map(([x, z, y], i) => {
    const [nx, nz] = RING_SPOTS[(i + 1) % RING_SPOTS.length];
    return {
      x, z, y: Math.max(y, terrainHeight(x, z) + 130),
      radius: 62,
      heading: Math.atan2(nx - x, nz - z),
      done: false,
    };
  });
}

export const DROP_ZONES = [
  { x: 520, z: -2350, name: 'Port Sable clinic', radius: 150, done: false },
  { x: -2100, z: 1150, name: 'Vesper weather hut', radius: 150, done: false },
  { x: 2900, z: 1450, name: 'Lighthouse keepers', radius: 150, done: false },
  { x: 1500, z: 2050, name: 'Sisters rescue camp', radius: 150, done: false },
].map((z) => ({ ...z, ground: Math.max(terrainHeight(z.x, z.z), 0) }));

export function startPose(missionId) {
  const r = WORLD.runway;
  if (missionId === 'landing') {
    // 4.2 km out on final for runway 02, a little high and fast on purpose.
    const back = 4200;
    return {
      x: r.x - Math.sin(r.heading) * back, z: r.z - Math.cos(r.heading) * back,
      y: 430, heading: r.heading, speed: 62, throttle: 0.42,
    };
  }
  if (missionId === 'cargo') {
    return { x: -350, z: -3300, y: 320, heading: 0.32, speed: 58, throttle: 0.62 };
  }
  return { x: -420, z: -2650, y: 240, heading: 0.10, speed: 64, throttle: 0.72 };
}

// Landing grade from touchdown quality: sink rate, alignment, centreline.
export function gradeLanding({ sinkRate, headingErrorDeg, centrelineM, speedKt }) {
  let score = 1000;
  score -= Math.max(0, sinkRate - 1.2) * 260;
  score -= headingErrorDeg * 22;
  score -= Math.abs(centrelineM) * 9;
  score -= Math.max(0, speedKt - 78) * 14;
  score = Math.max(60, Math.round(score));
  const grade = score >= 880 ? 'S — GREASED IT' : score >= 720 ? 'A — SILK'
    : score >= 540 ? 'B — FIRM BUT FAIR' : score >= 340 ? 'C — ARRIVED, TECHNICALLY'
    : 'D — THE GEAR SURVIVED. BARELY.';
  return { score, grade };
}

export function gradeSortie(missionId, game) {
  if (missionId === 'rally') {
    const done = game.rings.filter((r) => r.done).length;
    if (done === game.rings.length) {
      return game.timeLeft > 45 ? 'S — ISLAND CHAMPION' : game.timeLeft > 15 ? 'A — RALLY ACE' : 'B — JUST IN TIME';
    }
    return done >= 8 ? 'C — STRONG TOUR' : done >= 4 ? 'D — SCENIC ROUTE' : 'E — THE ISLAND WINS';
  }
  if (missionId === 'cargo') {
    const done = game.zones.filter((z) => z.done).length;
    return done === 4 ? 'S — EVERY OUTPOST FED' : done === 3 ? 'A — ONE HUNGRY HUT'
      : done === 2 ? 'B — HALF THE ISLAND' : done === 1 ? 'C — A START' : 'E — CARGO STILL ABOARD';
  }
  return game.landingGrade ?? '—';
}
