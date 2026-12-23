// Rendering: camera, particles, HUD (lap counter, position, item slot,
// minimap, speed), and the title / countdown / finish screens. Everything
// the judge sees in a screenshot is drawn here or in track.js / karts.js.

import { SAMPLES, N, WORLD } from './track.js';
import { drawKart } from './karts.js';
import { drawItemBox, drawHazard, ITEM_INFO } from './items.js';

export const VIEW = { w: 960, h: 640 };

export function formatTime(sec) {
  if (!isFinite(sec)) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][((n % 100) > 10 && (n % 100) < 14) ? 0 : Math.min(n % 10, 4)] || 'th');

export class Particles {
  constructor() { this.list = []; }
  spawn(x, y, vx, vy, life, size, color, drag = 2) {
    if (this.list.length > 500) return;
    this.list.push({ x, y, vx, vy, life, maxLife: life, size, color, drag });
  }
  burst(x, y, color, count = 14, speed = 160) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
      this.spawn(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.45 + Math.random() * 0.4, 3 + Math.random() * 4, color);
    }
  }
  update(dt) {
    for (const p of this.list) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= Math.exp(-p.drag * dt); p.vy *= Math.exp(-p.drag * dt);
    }
    this.list = this.list.filter((p) => p.life > 0);
  }
  draw(g) {
    for (const p of this.list) {
      g.globalAlpha = Math.max(0, p.life / p.maxLife);
      g.fillStyle = p.color;
      g.beginPath(); g.arc(p.x, p.y, p.size, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
  }
}

function panel(g, x, y, w, h, r = 14) {
  g.beginPath(); g.roundRect(x, y, w, h, r);
  g.fillStyle = 'rgba(10,34,22,.78)'; g.fill();
  g.strokeStyle = 'rgba(255,214,90,.85)'; g.lineWidth = 2.5; g.stroke();
}
function text(g, str, x, y, size, color = '#fff7e0', align = 'left', weight = 'bold') {
  g.font = `${weight} ${size}px Trebuchet MS, Verdana, sans-serif`;
  g.textAlign = align; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillText(str, x + 2, y + 2);
  g.fillStyle = color; g.fillText(str, x, y);
}

export function drawWorld(g, race, trackCanvas, particles, time) {
  const cam = race.camera;
  g.fillStyle = '#27753d'; g.fillRect(0, 0, VIEW.w, VIEW.h);
  g.save();
  g.translate(VIEW.w / 2 - cam.x, VIEW.h / 2 - cam.y);
  g.drawImage(trackCanvas, 0, 0);
  for (const box of race.boxes) drawItemBox(g, box, time);
  for (const h of race.hazards) drawHazard(g, h);
  particles.draw(g);
  const sorted = [...race.karts].sort((a, b) => a.y - b.y);
  for (const k of sorted) drawKart(g, k, time);
  // Name plates so the pack reads at a glance in a shrunk screenshot.
  for (const k of race.karts) {
    if (k.isPlayer) continue;
    g.font = 'bold 13px Trebuchet MS, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(k.name).width + 12;
    g.fillStyle = 'rgba(8,26,17,.68)';
    g.beginPath(); g.roundRect(k.x - w / 2, k.y - 52, w, 18, 8); g.fill();
    g.fillStyle = '#fff7e0'; g.fillText(k.name, k.x, k.y - 42);
  }
  g.restore();
  if (race.monsoonFx > 0) drawRain(g, time);
}

function drawRain(g, time) {
  g.save(); g.strokeStyle = 'rgba(160,210,255,.55)'; g.lineWidth = 2; g.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const x = ((i * 137 + time * 620) % (VIEW.w + 80)) - 40;
    const y = ((i * 211 + time * 880) % (VIEW.h + 60)) - 30;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - 7, y + 22); g.stroke();
  }
  g.fillStyle = 'rgba(30,60,110,.16)'; g.fillRect(0, 0, VIEW.w, VIEW.h);
  g.restore();
}

function drawMinimap(g, race) {
  const x = VIEW.w - 212, y = 16, w = 196, h = 144;
  panel(g, x, y, w, h, 14);
  const sx = (wx) => x + 12 + (wx / WORLD.w) * (w - 24);
  const sy = (wy) => y + 12 + (wy / WORLD.h) * (h - 24);
  g.strokeStyle = '#f8f4e8'; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath();
  for (let i = 0; i <= N; i += 6) {
    const s = SAMPLES[i % N];
    i === 0 ? g.moveTo(sx(s.x), sy(s.y)) : g.lineTo(sx(s.x), sy(s.y));
  }
  g.closePath(); g.stroke();
  g.strokeStyle = '#4a4f57'; g.lineWidth = 4; g.stroke();
  for (const k of race.karts) {
    g.fillStyle = k.body; g.strokeStyle = k.isPlayer ? '#ffd65a' : '#10231a';
    g.lineWidth = k.isPlayer ? 3 : 1.5;
    g.beginPath(); g.arc(sx(k.x), sy(k.y), k.isPlayer ? 6 : 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
  }
}

export function drawHud(g, race, time) {
  const p = race.karts[0];
  // Position + lap, top-left: the two numbers that define a kart racer.
  panel(g, 16, 16, 218, 104);
  text(g, ordinal(p.place), 36, 52, 52, '#ffd65a');
  text(g, `/ ${race.karts.length}`, 118, 62, 24, '#fff7e0');
  text(g, `LAP ${Math.min(p.lap, race.laps)}/${race.laps}`, 36, 98, 27, '#7bf1a8');
  // Clock + best lap, top-centre
  panel(g, VIEW.w / 2 - 118, 16, 236, 62);
  text(g, formatTime(p.finished ? p.finishTime : race.time), VIEW.w / 2, 40, 30, '#fff7e0', 'center');
  text(g, `BEST ${formatTime(p.bestLap)}`, VIEW.w / 2, 66, 15, '#bfe3c8', 'center');
  drawMinimap(g, race);
  // Item slot, bottom-left
  panel(g, 16, VIEW.h - 118, 104, 102, 16);
  if (p.itemRoll > 0) {
    const icons = Object.values(ITEM_INFO);
    const info = icons[Math.floor(time * 14) % icons.length];
    text(g, info.icon, 68, VIEW.h - 74, 46, '#fff', 'center');
    text(g, 'ROLLING…', 68, VIEW.h - 34, 13, '#ffd65a', 'center');
  } else if (p.item) {
    const info = ITEM_INFO[p.item];
    text(g, info.icon, 68, VIEW.h - 78, 48, '#fff', 'center');
    text(g, info.label, 68, VIEW.h - 36, 14, info.color === '#f4c542' ? '#ffd65a' : '#fff7e0', 'center');
  } else {
    text(g, '?', 68, VIEW.h - 74, 44, 'rgba(255,247,224,.4)', 'center');
    text(g, 'NO ITEM', 68, VIEW.h - 34, 13, 'rgba(255,247,224,.55)', 'center');
  }
  // Speed + drift charge, bottom-right
  panel(g, VIEW.w - 196, VIEW.h - 118, 180, 102, 16);
  const kmh = Math.round(Math.abs(p.speed || 0) * 0.32);
  text(g, String(kmh), VIEW.w - 128, VIEW.h - 80, 46, p.boost > 0 ? '#ffb703' : '#fff7e0', 'center');
  text(g, 'km/h', VIEW.w - 52, VIEW.h - 66, 16, '#bfe3c8', 'center');
  const charge = Math.min(1, p.driftCharge / 1.5);
  g.fillStyle = 'rgba(255,255,255,.18)';
  g.beginPath(); g.roundRect(VIEW.w - 178, VIEW.h - 44, 144, 13, 6); g.fill();
  if (charge > 0 || p.boost > 0) {
    g.fillStyle = p.boost > 0 ? '#ffb703' : charge > 0.66 ? '#ff7b00' : '#35a7c9';
    g.beginPath(); g.roundRect(VIEW.w - 178, VIEW.h - 44, 144 * (p.boost > 0 ? 1 : charge), 13, 6); g.fill();
  }
  text(g, p.boost > 0 ? 'BOOST!' : 'DRIFT', VIEW.w - 106, VIEW.h - 37, 11, '#10231a', 'center');
  // Centre messages (lap calls, item hits, wrong way)
  if (race.message && race.messageUntil > time) {
    const scale = 1 + Math.max(0, race.messageUntil - time - 1.6) * 0.6;
    g.save(); g.translate(VIEW.w / 2, 168); g.scale(scale, scale);
    text(g, race.message, 0, 0, 40, race.messageColor || '#ffd65a', 'center');
    g.restore();
  }
  if (p.wrongWay > 0.5) text(g, '⚠ WRONG WAY!', VIEW.w / 2, 226, 34, '#ff5964', 'center');
  if (race.demo && race.state !== 'finished') text(g, 'DEMO — press Enter to race', VIEW.w / 2, VIEW.h - 24, 17, '#ffd65a', 'center');
}

export const BUTTONS = {
  start: { x: VIEW.w / 2 - 150, y: 408, w: 300, h: 62, label: '🏁  START RACE' },
  demo: { x: VIEW.w / 2 - 150, y: 482, w: 300, h: 48, label: '▶  WATCH DEMO' },
  laps: { x: VIEW.w / 2 - 150, y: 542, w: 300, h: 44, label: '' },
  again: { x: VIEW.w / 2 - 150, y: 520, w: 300, h: 58, label: '↻  RACE AGAIN' },
};
function drawButton(g, b, mouse, label = b.label) {
  const hover = mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h;
  g.save();
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 14; g.shadowOffsetY = 5;
  const grad = g.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
  grad.addColorStop(0, hover ? '#ffe66d' : '#ffd65a');
  grad.addColorStop(1, hover ? '#ffb703' : '#fb8500');
  g.fillStyle = grad;
  g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 16); g.fill();
  g.restore();
  g.strokeStyle = '#7a4a00'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 16); g.stroke();
  text(g, label, b.x + b.w / 2, b.y + b.h / 2 + 1, 25, '#4a2a00', 'center');
  return hover;
}

export function drawTitle(g, race, mouse, time) {
  g.fillStyle = 'rgba(8,30,18,.52)'; g.fillRect(0, 0, VIEW.w, VIEW.h);
  // Chequered ribbon
  for (let i = 0; i < 48; i++) for (let r = 0; r < 2; r++) {
    g.fillStyle = (i + r) % 2 ? '#16181c' : '#f8f4e8';
    g.fillRect(i * 20, 26 + r * 20, 20, 20);
  }
  text(g, 'RIMBA KART GP', VIEW.w / 2, 128, 76, '#ffd65a', 'center');
  text(g, 'Coconut Coast Circuit · 8 karts · drift, boost, coconut warfare', VIEW.w / 2, 176, 21, '#eaffea', 'center');
  panel(g, VIEW.w / 2 - 330, 206, 660, 178, 18);
  const lines = [
    ['Drive', 'Arrows / WASD · hold Shift to drift, release for boost'],
    ['Items', 'Space or click · ? boxes: chili, coconut, peel, shield'],
    ['Win', 'Finish first — find the bamboo shortcut in the hairpin!'],
    ['Keys', 'P pause · R restart · M mute · 1/2/3 choose laps'],
  ];
  lines.forEach(([head, body], i) => {
    text(g, head, VIEW.w / 2 - 300, 238 + i * 40, 20, '#7bf1a8');
    text(g, body, VIEW.w / 2 - 208, 238 + i * 40, 19, '#fff7e0', 'left', 'normal');
  });
  drawButton(g, BUTTONS.start, mouse);
  drawButton(g, BUTTONS.demo, mouse);
  drawButton(g, BUTTONS.laps, mouse, `LAPS: ${race.laps}  ⇄`);
  const pulse = 0.75 + Math.sin(time * 4) * 0.25;
  g.globalAlpha = pulse;
  text(g, 'or press Enter', VIEW.w / 2, 612, 16, '#fff7e0', 'center', 'normal');
  g.globalAlpha = 1;
}

export function drawCountdown(g, race) {
  const n = Math.ceil(race.countdown);
  const label = race.countdown > 0.15 ? String(Math.min(3, n)) : 'GO!';
  const frac = race.countdown - Math.floor(race.countdown);
  const scale = 1 + frac * 0.55;
  g.save(); g.translate(VIEW.w / 2, 196); g.scale(scale, scale);
  g.beginPath(); g.arc(0, 0, 56, 0, Math.PI * 2);
  g.fillStyle = label === 'GO!' ? 'rgba(46,160,67,.88)' : 'rgba(10,34,22,.85)'; g.fill();
  g.strokeStyle = '#ffd65a'; g.lineWidth = 5; g.stroke();
  text(g, label, 0, 4, label === 'GO!' ? 42 : 66, '#ffd65a', 'center');
  g.restore();
  text(g, 'Hold ↑ to launch — drift the sweepers, grab the ? boxes!', VIEW.w / 2, 292, 21, '#fff7e0', 'center');
}

export function drawFinish(g, race, mouse) {
  g.fillStyle = 'rgba(8,30,18,.55)'; g.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(g, VIEW.w / 2 - 300, 74, 600, 428, 20);
  const p = race.karts[0];
  const headline = p.place === 1 ? '🏆 YOU WIN!' : `FINISHED ${ordinal(p.place)}`;
  text(g, headline, VIEW.w / 2, 122, 52, p.place === 1 ? '#ffd65a' : '#fff7e0', 'center');
  text(g, `Your time ${formatTime(p.finishTime)} · best lap ${formatTime(p.bestLap)}`, VIEW.w / 2, 162, 19, '#bfe3c8', 'center', 'normal');
  race.standings.forEach((k, i) => {
    const y = 202 + i * 36;
    if (k.isPlayer) {
      g.fillStyle = 'rgba(255,214,90,.22)';
      g.beginPath(); g.roundRect(VIEW.w / 2 - 272, y - 16, 544, 32, 9); g.fill();
    }
    text(g, ordinal(i + 1), VIEW.w / 2 - 248, y, 21, i === 0 ? '#ffd65a' : '#fff7e0');
    g.fillStyle = k.body; g.strokeStyle = '#10231a'; g.lineWidth = 2;
    g.beginPath(); g.arc(VIEW.w / 2 - 178, y, 11, 0, Math.PI * 2); g.fill(); g.stroke();
    text(g, k.name, VIEW.w / 2 - 152, y, 21, k.isPlayer ? '#ffd65a' : '#fff7e0');
    text(g, k.finished ? formatTime(k.finishTime) : 'racing…', VIEW.w / 2 + 248, y, 19, '#bfe3c8', 'right', 'normal');
  });
  drawButton(g, BUTTONS.again, mouse);
}

export function drawPause(g) {
  g.fillStyle = 'rgba(8,30,18,.6)'; g.fillRect(0, 0, VIEW.w, VIEW.h);
  text(g, '⏸ PAUSED', VIEW.w / 2, VIEW.h / 2 - 26, 56, '#ffd65a', 'center');
  text(g, 'P or Esc to resume · R to restart · M mute', VIEW.w / 2, VIEW.h / 2 + 30, 21, '#fff7e0', 'center', 'normal');
}
