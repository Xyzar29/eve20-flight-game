// Title, pause and debrief screens, drawn over the live island so the menu
// itself shows the game: the Kestrel on autopilot above Port Sable.
import { VIEW } from './render.js';
import { MISSIONS } from './missions.js';

function text(ctx, s, x, y, size, colour, weight = 700, align = 'center') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui,sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(s, x, y);
}
function card(ctx, x, y, w, h, selected) {
  ctx.fillStyle = selected ? 'rgba(16,52,84,0.88)' : 'rgba(8,28,46,0.78)';
  ctx.strokeStyle = selected ? '#ffc233' : 'rgba(120,200,245,0.5)';
  ctx.lineWidth = selected ? 3 : 1.6;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill(); ctx.stroke();
}

export function drawTitle(ctx, selected, time, best) {
  // Soft vignette so type stays readable over the bright island.
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, 'rgba(6,24,42,0.42)');
  g.addColorStop(0.5, 'rgba(6,24,42,0.10)');
  g.addColorStop(1, 'rgba(6,24,42,0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  text(ctx, 'SKYLINE RUNNER', VIEW.w / 2, 104, 74, '#ffffff', 900);
  text(ctx, 'A R C H I P E L A G O   A I R   R A L L Y', VIEW.w / 2, 140, 21, '#ffc233', 800);
  text(ctx, 'One island. One little aeroplane. Three sorties before dusk.',
    VIEW.w / 2, 172, 19, '#dff2ff', 600);

  const cardW = 372, cardH = 148, gap = 26;
  const x0 = VIEW.w / 2 - (cardW * 3 + gap * 2) / 2;
  MISSIONS.forEach((m, i) => {
    const x = x0 + i * (cardW + gap), y = 428;
    card(ctx, x, y, cardW, cardH, i === selected);
    text(ctx, m.name, x + cardW / 2, y + 40, 25, i === selected ? '#ffc233' : '#ffffff', 900);
    text(ctx, m.tag, x + cardW / 2, y + 72, 16.5, '#dff2ff', 600);
    // Wrap the detail line by hand to two lines.
    const words = m.detail.split(' ');
    let line = '', lines = [];
    for (const w of words) {
      if ((line + ' ' + w).length > 42) { lines.push(line); line = w; }
      else line = line ? line + ' ' + w : w;
    }
    lines.push(line);
    lines.slice(0, 2).forEach((l, k) =>
      text(ctx, l, x + cardW / 2, y + 100 + k * 22, 14.5, 'rgba(190,220,240,0.9)', 500));
    if (best[m.id]) text(ctx, `BEST ${best[m.id]}`, x + cardW / 2, y + cardH - 12, 13, '#8dff9a', 800);
  });

  const pulse = 0.75 + Math.sin(time * 3.2) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, '← → choose sortie · ENTER to fly · click a card', VIEW.w / 2, 626, 21, '#ffffff', 800);
  ctx.globalAlpha = 1;
  text(ctx, 'W/S throttle · ←→↑↓ or mouse steer · SHIFT boost · G gear · F flaps · SPACE drop · C camera · P pause',
    VIEW.w / 2, 662, 16, 'rgba(220,240,255,0.92)', 600);
  text(ctx, 'Watch fuel, hull and the stall horn — Ternwater forgives tourists, not show-offs.',
    VIEW.w / 2, 690, 15, 'rgba(190,220,240,0.85)', 500);
  return { x0, cardW, cardH, gap, y: 428 };
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(6,20,36,0.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  text(ctx, 'PAUSED', VIEW.w / 2, 300, 58, '#ffffff', 900);
  text(ctx, 'P or ENTER — back in the air', VIEW.w / 2, 352, 21, '#dff2ff', 600);
  text(ctx, 'ESC — abandon sortie and return to the title', VIEW.w / 2, 388, 21, '#dff2ff', 600);
  text(ctx, 'W/S throttle · arrows / mouse steer · SHIFT boost · G gear · F flaps · SPACE drop cargo · C camera',
    VIEW.w / 2, 452, 17, 'rgba(190,220,240,0.9)', 500);
}

export function drawDebrief(ctx, game, grade) {
  ctx.fillStyle = 'rgba(6,20,36,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const w = 620, h = 420, x = VIEW.w / 2 - w / 2, y = 140;
  card(ctx, x, y, w, h, true);
  text(ctx, game.crashed ? 'SORTIE OVER — THE HARD WAY' : 'SORTIE COMPLETE',
    VIEW.w / 2, y + 64, 34, game.crashed ? '#ff8a7a' : '#ffffff', 900);
  text(ctx, grade, VIEW.w / 2, y + 122, 30, '#ffc233', 900);
  const rows = [
    ['Final score', String(game.score).padStart(6, '0')],
    ['Time flown', `${Math.floor(game.elapsed / 60)}:${String(Math.floor(game.elapsed % 60)).padStart(2, '0')}`],
    ['Fuel remaining', `${Math.round(game.fuel * 100)}%`],
    ['Hull integrity', `${Math.round((1 - game.damage) * 100)}%`],
    [game.summaryLabel, game.summaryValue],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, x + 90, y + 182 + i * 40, 19, 'rgba(190,220,240,0.95)', 600, 'left');
    text(ctx, v, x + w - 90, y + 182 + i * 40, 21, '#ffffff', 800, 'right');
  });
  text(ctx, 'ENTER — fly it again · ESC — title screen', VIEW.w / 2, y + h - 30, 19, '#dff2ff', 700);
}
