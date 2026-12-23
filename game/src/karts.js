// Kart bodies: arcade physics with a real drift, and the top-down kart art.
// A kart's velocity is split into forward and sideways parts; grip eats the
// sideways part. Holding drift lowers grip and sharpens steering, charging
// a boost that fires when the drift is released — drift with intent.

import { nearestSample, surfaceAt, pointAt, N, START_INDEX } from './track.js';

export const RACERS = [
  { name: 'YOU',   body: '#e63946', suit: '#f8f4e8', helmet: '#ffd65a', skill: 1.0 },
  { name: 'Sinta', body: '#4361ee', suit: '#ffd65a', helmet: '#f8f4e8', skill: 0.985 },
  { name: 'Bimo',  body: '#2a9d8f', suit: '#123524', helmet: '#e63946', skill: 0.975 },
  { name: 'Laras', body: '#ef476f', suit: '#f8f4e8', helmet: '#4361ee', skill: 0.99 },
  { name: 'Joko',  body: '#f77f00', suit: '#14532d', helmet: '#f8f4e8', skill: 0.965 },
  { name: 'Dewi',  body: '#8338ec', suit: '#ffd65a', helmet: '#2a9d8f', skill: 0.98 },
  { name: 'Raka',  body: '#06d6a0', suit: '#7a2e0e', helmet: '#ffd65a', skill: 0.97 },
  { name: 'Maya',  body: '#ffbe0b', suit: '#4361ee', helmet: '#e63946', skill: 0.995 },
];

export function makeKart(i, gridSlot) {
  // Two columns behind the start line, staggered like a real grid.
  const row = Math.floor(gridSlot / 2), col = gridSlot % 2;
  const back = 70 + row * 78;
  const lane = col === 0 ? -42 : 42;
  const p = pointAt(START_INDEX - back / 9, lane);
  return {
    id: i, ...RACERS[i], isPlayer: i === 0,
    x: p.x, y: p.y, angle: p.angle, vx: 0, vy: 0,
    sample: ((Math.round(START_INDEX - back / 9) % N) + N) % N, progress: -back, lap: 1,
    lapStart: 0, bestLap: Infinity, finished: false, finishTime: 0, place: gridSlot + 1,
    item: null, itemRoll: 0, shield: 0, boost: 0, spin: 0, invuln: 0, slow: 0,
    drifting: false, driftDir: 0, driftCharge: 0, offroad: false,
    laneBias: (i % 3 - 1) * 30, wobble: i * 1.7, aiItemTimer: 3 + i,
    trail: [], wrongWay: 0,
  };
}

const MAX_SPEED = 430;      // world units per second on tarmac
const ACCEL = 340;
const BRAKE = 520;

export function driveKart(k, input, dt, raceTime) {
  const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
  let fwd = k.vx * fx + k.vy * fy;
  let side = -k.vx * fy + k.vy * fx;

  const near = nearestSample(k.x, k.y, k.sample);
  const surface = surfaceAt(k.x, k.y, near);
  k.offroad = surface === 'grass';
  const surfaceTop = surface === 'road' ? 1 : surface === 'dirt' ? 0.86 : 0.52;
  const surfaceGrip = surface === 'grass' ? 3.2 : 7.5;

  if (k.spin > 0) {
    k.spin -= dt;
    k.angle += dt * 11 * (k.spinDir || 1);
    fwd *= Math.max(0, 1 - dt * 2.6); side *= Math.max(0, 1 - dt * 2.6);
    input = { steer: 0, throttle: 0, brake: 0, drift: false };
  }

  // Steering authority grows with speed, then eases off at the very top.
  const speedRatio = Math.min(1, Math.abs(fwd) / 180);
  const wantDrift = input.drift && Math.abs(fwd) > 150 && input.steer !== 0 && k.spin <= 0;
  if (wantDrift && !k.drifting) { k.drifting = true; k.driftDir = input.steer; k.driftCharge = 0; }
  if (k.drifting) {
    if (!input.drift || Math.abs(fwd) < 90) {
      // Release: a charged drift pays out as boost, in two tiers.
      if (k.driftCharge > 1.5) k.boost = Math.max(k.boost, 1.15);
      else if (k.driftCharge > 0.7) k.boost = Math.max(k.boost, 0.6);
      k.drifting = false; k.driftCharge = 0;
    } else {
      k.driftCharge += dt * (input.steer === k.driftDir ? 1.15 : 0.7);
    }
  }
  const steerRate = (k.drifting ? 2.55 : 1.95) * speedRatio * (fwd < 0 ? -1 : 1);
  const steerInput = k.drifting ? k.driftDir * 0.72 + input.steer * 0.45 : input.steer;
  k.angle += steerInput * steerRate * dt;

  const boosting = k.boost > 0;
  if (boosting) k.boost -= dt;
  const top = MAX_SPEED * surfaceTop * (boosting ? 1.42 : 1) * (k.slow > 0 ? 0.55 : 1) * (k.skill || 1);
  if (k.slow > 0) k.slow -= dt;
  if (input.throttle > 0) fwd += ACCEL * input.throttle * dt * (boosting ? 1.5 : 1);
  if (input.brake > 0) fwd -= (fwd > 20 ? BRAKE : ACCEL * 0.55) * input.brake * dt;
  // Drag toward the surface top speed; coasting decays gently.
  const drag = input.throttle > 0 ? 0.55 : 0.9;
  if (fwd > top) fwd = Math.max(top, fwd - (fwd - top) * Math.min(1, dt * 2.2));
  fwd -= fwd * drag * dt * (Math.abs(fwd) > top * 0.92 ? 0.4 : 0.12);
  if (!input.throttle && !input.brake && Math.abs(fwd) < 6) fwd = 0;
  fwd = Math.max(-130, fwd);

  // Grip: sideways velocity bleeds away; drifting keeps the slide alive.
  const grip = k.drifting ? 1.6 : surfaceGrip;
  side *= Math.exp(-grip * dt);
  if (k.drifting) side += -k.driftDir * 130 * dt;

  const nfx = Math.cos(k.angle), nfy = Math.sin(k.angle);
  k.vx = nfx * fwd - nfy * side;
  k.vy = nfy * fwd + nfx * side;
  k.x += k.vx * dt; k.y += k.vy * dt;
  k.speed = fwd;

  // Progress along the centreline, unwrapped so laps and places are honest
  // even when a kart cuts the shortcut (it rejoins ahead, and that counts).
  const now = nearestSample(k.x, k.y, k.sample);
  let delta = now.index - k.sample;
  if (delta > N / 2) delta -= N;
  if (delta < -N / 2) delta += N;
  // Only trust big jumps when actually near the road (shortcut rejoin).
  if (Math.abs(delta) > 90 && now.dist > 130) delta = Math.sign(delta) * 2;
  k.sample = now.index;
  k.progress += delta * 9.2;
  k.wrongWay = fwd > 60 && delta < -1 ? k.wrongWay + dt : Math.max(0, k.wrongWay - dt * 2);
  if (k.shield > 0) k.shield -= dt;
  if (k.invuln > 0) k.invuln -= dt;
  return surface;
}

// Kart-to-kart bumps: soft circles, momentum shared, nobody tunnels.
export function bumpKarts(karts) {
  for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
    const a = karts[i], b = karts[j];
    const dx = b.x - a.x, dy = b.y - a.y;
    const d2 = dx * dx + dy * dy, min = 44;
    if (d2 > min * min || d2 === 0) continue;
    const d = Math.sqrt(d2), push = (min - d) / 2, ux = dx / d, uy = dy / d;
    a.x -= ux * push; a.y -= uy * push;
    b.x += ux * push; b.y += uy * push;
    const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
    if (rel < 0) {
      const impulse = -rel * 0.62;
      a.vx -= ux * impulse; a.vy -= uy * impulse;
      b.vx += ux * impulse; b.vy += uy * impulse;
    }
  }
}

export function drawKart(g, k, time) {
  g.save(); g.translate(k.x, k.y);
  // Soft shadow
  g.fillStyle = 'rgba(0,0,0,.28)';
  g.beginPath(); g.ellipse(4, 7, 27, 17, k.angle, 0, Math.PI * 2); g.fill();
  g.rotate(k.angle);
  const squash = k.boost > 0 ? 1.06 : 1;
  g.scale(squash, 2 - squash > 1 ? 1 : 0.96);

  // Wheels (front pair steers visually via drift lean)
  g.fillStyle = '#191b1f';
  const wheel = (x, y) => { g.beginPath(); g.roundRect(x - 8, y - 5, 16, 10, 4); g.fill(); };
  wheel(15, -17); wheel(15, 17); wheel(-16, -18); wheel(-16, 18);
  g.fillStyle = '#c9ced6';
  for (const [x, y] of [[15, -17], [15, 17], [-16, -18], [-16, 18]]) {
    g.beginPath(); g.arc(x, y, 3.4, 0, Math.PI * 2); g.fill();
  }
  // Chassis + nose cone
  g.fillStyle = k.body;
  g.beginPath(); g.roundRect(-24, -15, 48, 30, 11); g.fill();
  g.beginPath(); g.moveTo(20, -11); g.lineTo(34, 0); g.lineTo(20, 11); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.beginPath(); g.roundRect(-6, -15, 9, 30, 4); g.fill(); // racing stripe
  // Rear wing + exhausts
  g.fillStyle = '#22252b'; g.beginPath(); g.roundRect(-30, -19, 8, 38, 3); g.fill();
  g.fillStyle = '#9aa1ab';
  g.beginPath(); g.arc(-27, -7, 3.4, 0, Math.PI * 2); g.arc(-27, 7, 3.4, 0, Math.PI * 2); g.fill();
  // Driver: suit, arms to the wheel, helmet with visor
  g.fillStyle = k.suit;
  g.beginPath(); g.ellipse(-4, 0, 12, 10.5, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = k.suit; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(2, -8); g.lineTo(13, -6); g.moveTo(2, 8); g.lineTo(13, 6); g.stroke();
  g.strokeStyle = '#22252b'; g.lineWidth = 3.5;
  g.beginPath(); g.arc(14, 0, 7, -1.2, 1.2); g.stroke();
  g.fillStyle = k.helmet;
  g.beginPath(); g.arc(-3, 0, 9.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1b2a3a';
  g.beginPath(); g.ellipse(3.5, 0, 5.5, 7.5, 0, -Math.PI / 2, Math.PI / 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,.75)';
  g.beginPath(); g.ellipse(-6, -4, 3.6, 2.2, -0.6, 0, Math.PI * 2); g.fill();
  g.restore();

  // Shield bubble and player marker live in world space, unrotated.
  if (k.shield > 0) {
    g.save(); g.translate(k.x, k.y);
    g.strokeStyle = `rgba(120,230,255,${0.65 + Math.sin(time * 9) * 0.25})`;
    g.fillStyle = 'rgba(120,230,255,.14)'; g.lineWidth = 3;
    g.beginPath(); g.arc(0, 0, 36, 0, Math.PI * 2); g.fill(); g.stroke();
    g.restore();
  }
  if (k.isPlayer) {
    const bob = Math.sin(time * 5) * 3;
    g.save(); g.translate(k.x, k.y - 46 + bob);
    g.fillStyle = '#ffd65a'; g.strokeStyle = '#7a4a00'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 12); g.lineTo(-10, -4); g.lineTo(10, -4); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
}
