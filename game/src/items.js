// Item boxes and the five Rimba items. What you draw depends on where you
// sit in the race: leaders get defence, the back of the pack gets comebacks.
//   chili   — instant boost flame
//   coconut — fired forward, spins the first kart it meets
//   peel    — dropped behind, spins whoever runs over it
//   shield  — starfruit bubble that eats one hit
//   monsoon — rain gust that slows every rival for a few seconds

import { ITEM_BOX_SPOTS, pointAt } from './track.js';

export const ITEM_INFO = {
  chili:   { label: 'CHILI BOOST', icon: '🌶', color: '#e63946' },
  coconut: { label: 'COCONUT',     icon: '🥥', color: '#8d5a2b' },
  peel:    { label: 'PEEL',        icon: '🍌', color: '#f4c542' },
  shield:  { label: 'SHIELD',      icon: '⭐', color: '#35a7c9' },
  monsoon: { label: 'MONSOON',     icon: '🌧', color: '#4361ee' },
};

export function makeItemBoxes() {
  return ITEM_BOX_SPOTS.map((spot) => {
    const p = spot.at >= 0 ? pointAt(spot.at, spot.lane) : { x: spot.x, y: spot.y };
    return { x: p.x, y: p.y, taken: 0, spin: Math.random() * Math.PI * 2 };
  });
}

export function rollItem(place, fieldSize) {
  const back = fieldSize <= 1 ? 0 : (place - 1) / (fieldSize - 1); // 0 leader → 1 last
  const table = [
    ['peel', 0.30 - back * 0.18],
    ['shield', 0.26 - back * 0.12],
    ['coconut', 0.24 + back * 0.05],
    ['chili', 0.16 + back * 0.34],
    ['monsoon', back > 0.55 ? 0.13 : 0.0],
  ];
  let total = 0; for (const [, w] of table) total += Math.max(0, w);
  let r = Math.random() * total;
  for (const [name, w] of table) { r -= Math.max(0, w); if (r <= 0) return name; }
  return 'chili';
}

// Projectiles and dropped peels share one list of hazards.
export function useItem(kart, karts, hazards, events) {
  const item = kart.item;
  if (!item || kart.spin > 0) return false;
  kart.item = null;
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  if (item === 'chili') {
    kart.boost = Math.max(kart.boost, 1.5);
    events.push({ type: 'boost', kart });
  } else if (item === 'shield') {
    kart.shield = 9;
    events.push({ type: 'shield', kart });
  } else if (item === 'coconut') {
    hazards.push({
      kind: 'coconut', owner: kart.id, life: 6, arm: 0.25,
      x: kart.x + fx * 42, y: kart.y + fy * 42,
      vx: fx * 640 + kart.vx * 0.35, vy: fy * 640 + kart.vy * 0.35, rot: 0,
    });
    events.push({ type: 'throw', kart });
  } else if (item === 'peel') {
    hazards.push({
      kind: 'peel', owner: kart.id, life: 25, arm: 0.6,
      x: kart.x - fx * 44, y: kart.y - fy * 44, vx: 0, vy: 0, rot: kart.angle,
    });
    events.push({ type: 'drop', kart });
  } else if (item === 'monsoon') {
    for (const other of karts) {
      if (other === kart || other.finished) continue;
      if (other.shield > 0) { other.shield = 0; continue; }
      other.slow = Math.max(other.slow, 3.2);
    }
    events.push({ type: 'monsoon', kart });
  }
  return true;
}

export function updateHazards(hazards, karts, dt, events) {
  for (const h of hazards) {
    h.life -= dt; h.arm -= dt; h.rot += dt * 9;
    h.x += h.vx * dt; h.y += h.vy * dt;
    if (h.kind === 'coconut') { h.vx *= Math.exp(-0.25 * dt); h.vy *= Math.exp(-0.25 * dt); }
    if (h.arm > 0) continue;
    for (const k of karts) {
      if (k.finished || k.invuln > 0 || k.spin > 0) continue;
      if (h.owner === k.id && h.kind === 'coconut') continue;
      const d = Math.hypot(k.x - h.x, k.y - h.y);
      if (d > 34) continue;
      h.life = 0;
      if (k.shield > 0) {
        k.shield = 0; k.invuln = 1;
        events.push({ type: 'blocked', kart: k });
      } else {
        // Exactly one spin, then brief mercy invulnerability.
        k.spin = 1.15; k.spinDir = Math.random() < 0.5 ? -1 : 1;
        k.invuln = 2.2; k.boost = 0; k.drifting = false; k.driftCharge = 0;
        events.push({ type: 'hit', kart: k, by: h.owner });
      }
      break;
    }
  }
  return hazards.filter((h) => h.life > 0);
}

export function drawItemBox(g, box, time) {
  if (box.taken > 0) return;
  const bob = Math.sin(time * 3.4 + box.spin) * 4;
  g.save(); g.translate(box.x, box.y + bob); g.rotate(Math.sin(time * 2 + box.spin) * 0.18);
  g.fillStyle = 'rgba(0,0,0,.22)';
  g.beginPath(); g.ellipse(0, 16 - bob, 18, 7, 0, 0, Math.PI * 2); g.fill();
  const grad = g.createLinearGradient(-18, -18, 18, 18);
  grad.addColorStop(0, '#ffe66d'); grad.addColorStop(0.55, '#ffb703'); grad.addColorStop(1, '#fb8500');
  g.fillStyle = grad; g.strokeStyle = '#7a4a00'; g.lineWidth = 2.5;
  g.beginPath(); g.roundRect(-18, -18, 36, 36, 9); g.fill(); g.stroke();
  g.fillStyle = '#7a2e0e'; g.font = 'bold 26px Trebuchet MS, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('?', 0, 2);
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.beginPath(); g.arc(-10, -11, 4, 0, Math.PI * 2); g.fill();
  g.restore();
}

export function drawHazard(g, h) {
  g.save(); g.translate(h.x, h.y);
  g.fillStyle = 'rgba(0,0,0,.25)';
  g.beginPath(); g.ellipse(2, 6, 14, 7, 0, 0, Math.PI * 2); g.fill();
  if (h.kind === 'coconut') {
    g.rotate(h.rot);
    g.fillStyle = '#6b4423'; g.beginPath(); g.arc(0, 0, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8d5a2b'; g.beginPath(); g.arc(-3, -3, 8, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3d2712';
    for (const [x, y] of [[-4, -2], [4, -2], [0, 4]]) { g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill(); }
  } else {
    g.rotate(h.rot);
    g.strokeStyle = '#f4c542'; g.lineWidth = 7; g.lineCap = 'round';
    for (const a of [-0.9, -0.3, 0.3, 0.9]) {
      g.beginPath(); g.moveTo(0, 0);
      g.quadraticCurveTo(Math.cos(a) * 12, Math.sin(a) * 12, Math.cos(a) * 17, Math.sin(a) * 17 + 6);
      g.stroke();
    }
    g.fillStyle = '#7a4a00'; g.beginPath(); g.arc(0, 0, 4, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}
