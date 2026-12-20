// The Kestrel K-2, drawn as layered vector shapes in chase view: tapered
// wings that flex with G, a spinning prop disc, glass canopy with a sun
// glint, blinking nav lights and a striped tail. In cockpit view the same
// aircraft becomes the nose, prop arc and canopy frame around the panel.
import { project, VIEW } from './render.js';
import { terrainHeight } from './world.js';

export function drawShadow(ctx, cam, plane) {
  const groundH = Math.max(terrainHeight(plane.x, plane.z), 0);
  const agl = plane.y - groundH;
  if (agl > 900) return;
  const p = project(cam, plane.x + agl * 0.22, groundH + 1.5, plane.z - agl * 0.1);
  if (!p) return;
  const w = Math.max(6, 15 * p.scale);
  const alpha = Math.max(0.05, 0.42 - agl / 1600);
  ctx.fillStyle = `rgba(10,26,18,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, w, w * 0.30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, w * 0.34, w * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
}

function wingShape(ctx, side, flex, colour, stripe) {
  // One tapered wing from root to tip, flexed upward under load.
  const tipY = -34 - flex * 26;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(side * 26, 6);
  ctx.quadraticCurveTo(side * 150, -12 - flex * 12, side * 252, tipY);
  ctx.quadraticCurveTo(side * 258, tipY + 9, side * 246, tipY + 15);
  ctx.quadraticCurveTo(side * 140, 16, side * 30, 30);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = stripe;
  ctx.beginPath();
  ctx.moveTo(side * 196, tipY + 12 + flex * 8);
  ctx.quadraticCurveTo(side * 226, tipY + 6, side * 252, tipY + 2);
  ctx.quadraticCurveTo(side * 254, tipY + 12, side * 242, tipY + 16);
  ctx.quadraticCurveTo(side * 218, tipY + 18, side * 196, tipY + 22);
  ctx.closePath(); ctx.fill();
  // Aileron hinge line.
  ctx.strokeStyle = 'rgba(20,40,60,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(side * 120, 8 - flex * 6);
  ctx.quadraticCurveTo(side * 190, tipY + 22, side * 240, tipY + 14);
  ctx.stroke();
}

export function drawAircraft(ctx, plane, time, shake = 0) {
  const cx = VIEW.w / 2 + plane.roll * -26 + (shake ? (Math.sin(time * 61) * shake) : 0);
  const cy = VIEW.h * 0.60 - plane.pitch * 120 + (shake ? Math.cos(time * 53) * shake : 0);
  const flex = Math.max(-0.4, Math.min(1.4, (plane.gLoad - 1) * 0.55));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll * 0.82);
  const s = 0.88;
  ctx.scale(s, s * 0.84);

  // Tailplane + fin first (behind the fuselage from this angle).
  ctx.fillStyle = '#dfe7ee';
  ctx.beginPath();
  ctx.moveTo(-96, 66); ctx.quadraticCurveTo(-40, 52, -14, 58);
  ctx.lineTo(-12, 72); ctx.quadraticCurveTo(-52, 78, -92, 80);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(96, 66); ctx.quadraticCurveTo(40, 52, 14, 58);
  ctx.lineTo(12, 72); ctx.quadraticCurveTo(52, 78, 92, 80);
  ctx.closePath(); ctx.fill();
  const fin = ctx.createLinearGradient(0, -6, 0, 78);
  fin.addColorStop(0, '#ff7a3d'); fin.addColorStop(1, '#d64a24');
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-7, 74); ctx.quadraticCurveTo(-9, 6, 2, -14);
  ctx.quadraticCurveTo(13, 4, 11, 74); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 17px system-ui,sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('K2', 2, 34);

  // Wings.
  wingShape(ctx, -1, flex, '#e9eff5', '#ff7a3d');
  wingShape(ctx, 1, flex, '#f4f8fb', '#ff7a3d');

  // Fuselage: a teardrop from tail (near camera) to the engine cowling.
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, '#b9c9d6'); body.addColorStop(0.32, '#ffffff');
  body.addColorStop(0.62, '#eef4f9'); body.addColorStop(1, '#9fb4c4');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.quadraticCurveTo(40, -104, 44, -38);
  ctx.quadraticCurveTo(46, 34, 26, 78);
  ctx.quadraticCurveTo(12, 96, 0, 96);
  ctx.quadraticCurveTo(-12, 96, -26, 78);
  ctx.quadraticCurveTo(-46, 34, -44, -38);
  ctx.quadraticCurveTo(-40, -104, 0, -118);
  ctx.closePath(); ctx.fill();
  // Cheatline stripe along the flank.
  ctx.fillStyle = '#ff7a3d';
  ctx.beginPath();
  ctx.moveTo(-44, -6); ctx.quadraticCurveTo(0, 8, 44, -6);
  ctx.lineTo(43, 12); ctx.quadraticCurveTo(0, 26, -43, 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#17557f';
  ctx.beginPath();
  ctx.moveTo(-43, 14); ctx.quadraticCurveTo(0, 28, 43, 14);
  ctx.lineTo(42, 22); ctx.quadraticCurveTo(0, 36, -42, 22);
  ctx.closePath(); ctx.fill();

  // Canopy glass with frame and a travelling sun glint.
  const glass = ctx.createLinearGradient(-30, -96, 30, -18);
  glass.addColorStop(0, '#9fdcff'); glass.addColorStop(0.45, '#2e7fb8');
  glass.addColorStop(1, '#123f63');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, -100);
  ctx.quadraticCurveTo(31, -92, 33, -52);
  ctx.quadraticCurveTo(32, -22, 0, -16);
  ctx.quadraticCurveTo(-32, -22, -33, -52);
  ctx.quadraticCurveTo(-31, -92, 0, -100);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(16,44,68,0.85)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -100); ctx.quadraticCurveTo(2, -58, 0, -16);
  ctx.stroke();
  const glintX = -16 + Math.sin(time * 0.7 + plane.roll * 2) * 9;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(glintX, -72, 7, 20, 0.35, 0, Math.PI * 2);
  ctx.fill();
  // Pilot helmet silhouette inside the glass.
  ctx.fillStyle = 'rgba(18,38,58,0.75)';
  ctx.beginPath(); ctx.arc(0, -46, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(0, -50, 13, Math.PI, Math.PI * 2); ctx.fill();

  // Engine cowling + spinning prop disc at the nose.
  ctx.fillStyle = '#274b66';
  ctx.beginPath(); ctx.ellipse(0, -112, 27, 15, 0, 0, Math.PI * 2); ctx.fill();
  const rpm = 0.25 + plane.throttle * 0.75;
  ctx.save();
  ctx.translate(0, -118);
  ctx.fillStyle = `rgba(210,228,240,${0.10 + rpm * 0.13})`;
  ctx.beginPath(); ctx.ellipse(0, 0, 96, 30, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(240,248,255,${0.25 + rpm * 0.4})`;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, 96, 30, 0, 0, Math.PI * 2); ctx.stroke();
  const bladeA = time * (14 + rpm * 46);
  ctx.strokeStyle = 'rgba(30,44,58,0.75)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  for (const off of [0, Math.PI]) {
    ctx.beginPath();
    ctx.moveTo(Math.cos(bladeA + off) * -88, Math.sin(bladeA + off) * -27);
    ctx.lineTo(Math.cos(bladeA + off) * 88, Math.sin(bladeA + off) * 27);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffb03a';
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Nav lights: red port, green starboard, white tail strobe.
  const blink = (time % 1.4) < 0.09;
  const light = (x, y, colour, on) => {
    if (on) {
      ctx.fillStyle = colour.replace('A', '0.35');
      ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = colour.replace('A', on ? '1' : '0.55');
    ctx.beginPath(); ctx.arc(x, y, 4.6, 0, Math.PI * 2); ctx.fill();
  };
  light(-252, -34 - flex * 26, 'rgba(255,64,64,A)', true);
  light(252, -34 - flex * 26, 'rgba(64,255,140,A)', true);
  light(0, 94, 'rgba(255,255,255,A)', blink);

  // Landing gear when lowered.
  if (plane.gear > 0.05) {
    ctx.strokeStyle = '#33424f';
    ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const gy = 44 + plane.gear * 42;
      ctx.beginPath(); ctx.moveTo(side * 58, 30); ctx.lineTo(side * 74, gy); ctx.stroke();
      ctx.fillStyle = '#1c262f';
      ctx.beginPath(); ctx.ellipse(side * 74, gy + 9, 10, 14, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c8d4de';
      ctx.beginPath(); ctx.arc(side * 74, gy + 9, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

export function drawCockpitFrame(ctx, plane, time) {
  // Canopy pillars + glareshield; the instrument panel itself is in hud.js.
  ctx.save();
  ctx.translate(VIEW.w / 2, VIEW.h / 2);
  ctx.rotate(-plane.roll * 0.06);
  ctx.translate(-VIEW.w / 2, -VIEW.h / 2);
  const frame = '#16222e';
  ctx.fillStyle = frame;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(150, 0); ctx.lineTo(330, VIEW.h); ctx.lineTo(0, VIEW.h);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(VIEW.w, 0); ctx.lineTo(VIEW.w - 150, 0);
  ctx.lineTo(VIEW.w - 330, VIEW.h); ctx.lineTo(VIEW.w, VIEW.h);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, VIEW.w, 46);
  ctx.fillStyle = 'rgba(140,200,240,0.10)';
  ctx.beginPath();
  ctx.moveTo(190, 46); ctx.lineTo(430, 46); ctx.lineTo(560, VIEW.h - 190); ctx.lineTo(360, VIEW.h - 190);
  ctx.closePath(); ctx.fill();
  // Nose + prop arc below the sight line.
  const nose = ctx.createLinearGradient(0, VIEW.h - 300, 0, VIEW.h - 150);
  nose.addColorStop(0, '#f4f8fb'); nose.addColorStop(1, '#a9bfcf');
  ctx.fillStyle = nose;
  ctx.beginPath();
  ctx.moveTo(VIEW.w / 2 - 120, VIEW.h - 168);
  ctx.quadraticCurveTo(VIEW.w / 2, VIEW.h - 318, VIEW.w / 2 + 120, VIEW.h - 168);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff7a3d';
  ctx.beginPath();
  ctx.moveTo(VIEW.w / 2 - 120, VIEW.h - 196);
  ctx.quadraticCurveTo(VIEW.w / 2, VIEW.h - 252, VIEW.w / 2 + 120, VIEW.h - 196);
  ctx.lineTo(VIEW.w / 2 + 112, VIEW.h - 176);
  ctx.quadraticCurveTo(VIEW.w / 2, VIEW.h - 228, VIEW.w / 2 - 112, VIEW.h - 176);
  ctx.closePath(); ctx.fill();
  const rpm = 0.25 + plane.throttle * 0.75;
  ctx.strokeStyle = `rgba(235,246,255,${0.18 + rpm * 0.3})`;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(VIEW.w / 2, VIEW.h - 292, 330, 74, 0, Math.PI * 1.04, Math.PI * 1.96);
  ctx.stroke();
  const a = time * (16 + rpm * 44);
  ctx.strokeStyle = 'rgba(28,42,56,0.5)';
  ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(VIEW.w / 2 - Math.cos(a) * 322, VIEW.h - 292 - Math.abs(Math.sin(a)) * 66);
  ctx.lineTo(VIEW.w / 2 + Math.cos(a) * 322, VIEW.h - 292 - Math.abs(Math.sin(a)) * 66);
  ctx.stroke();
  ctx.restore();
}
