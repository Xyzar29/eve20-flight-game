// Procedural sound: engine note from throttle, wind from airspeed, chimes
// for gates and a soft thump for touchdowns. No audio files, no network.
let ctx = null, engineOsc = null, engineGain = null, windGain = null, master = null;

export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  const engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 420;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0.0;
  engineOsc.connect(engineFilter).connect(engineGain).connect(master);
  engineOsc.start();
  // Wind: looped filtered noise.
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer; noise.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
  windGain = ctx.createGain(); windGain.gain.value = 0.0;
  noise.connect(windFilter).connect(windGain).connect(master);
  noise.start();
}

export function updateAudio(plane, running) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const rpm = running ? 52 + plane.throttle * 88 : 0;
  engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
  engineGain.gain.setTargetAtTime(running ? 0.028 + plane.throttle * 0.05 : 0, t, 0.1);
  windGain.gain.setTargetAtTime(running ? Math.min(0.11, plane.speed / 900) : 0, t, 0.15);
}

function tone(freq, at, dur, type = 'sine', gain = 0.16) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type; osc.frequency.value = freq;
  const t0 = ctx.currentTime + at;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}
export function chimeGate(perfect) {
  tone(perfect ? 1180 : 880, 0, 0.35);
  tone(perfect ? 1560 : 1174, 0.09, 0.45);
  if (perfect) tone(2093, 0.18, 0.55);
}
export function thump(hard) {
  tone(hard ? 58 : 74, 0, 0.4, 'sine', hard ? 0.5 : 0.3);
}
export function fanfare() {
  [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.13, 0.6, 'triangle', 0.18));
}
export function stallHorn(on) {
  if (on) tone(392, 0, 0.16, 'square', 0.045);
}
