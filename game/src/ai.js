// Rival drivers. Each aims at a point on the racing line ahead of its kart,
// with a personal lane bias that wanders, braking for tight curvature and
// drifting the long sweepers. A gentle rubber band keeps the pack honest:
// far behind earns a little pace, far ahead gives a little back.

import { pointAt, SAMPLES, N } from './track.js';

function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Curvature ahead: how much the centreline direction turns over the next
// stretch. High curvature means brake now, drift if it is a sweeper.
function curvatureAhead(sample, span) {
  const a = SAMPLES[sample % N], b = SAMPLES[(sample + span) % N];
  return Math.abs(angleWrap(Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx)));
}

export function aiInput(kart, race, dt) {
  const speed = Math.abs(kart.speed || 0);
  const lookAhead = 14 + speed * 0.055;
  kart.wobble += dt * 0.35;
  const lane = kart.laneBias + Math.sin(kart.wobble) * 26;
  const target = pointAt(kart.sample + lookAhead, lane);
  const toTarget = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = angleWrap(toTarget - kart.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  const curve = curvatureAhead(kart.sample, 26);
  const curveFar = curvatureAhead(kart.sample + 18, 30);
  let desired = 430 * kart.skill;
  if (curve > 0.85) desired = Math.min(desired, 235);
  else if (curve > 0.55) desired = Math.min(desired, 300);
  else if (curveFar > 0.9) desired = Math.min(desired, 330);

  // Rubber band against the player, capped so skill still tells.
  const gap = (race.playerProgress - kart.progress) / 1000;
  const band = Math.max(-0.045, Math.min(0.075, gap * 0.02));
  desired *= 1 + band;
  if (kart.boost > 0) desired *= 1.35;

  const throttle = speed < desired ? 1 : 0;
  const brake = speed > desired + 55 && Math.abs(diff) < 0.9 ? 0.8 : 0;
  // Drift long, fast corners; release on the straight for the boost.
  const drift = speed > 265 && curve > 0.42 && curve < 1.05 && Math.abs(steer) > 0.45;
  return { steer, throttle, brake, drift };
}

// When a rival fires its item: boosts on straights, coconuts when a target
// is lined up ahead, peels when chased, shields early, monsoon when behind.
export function aiWantsItem(kart, karts, dt) {
  if (!kart.item || kart.spin > 0) return false;
  kart.aiItemTimer -= dt;
  if (kart.aiItemTimer > 0) return false;
  kart.aiItemTimer = 1.2 + Math.random() * 2.4;
  const ahead = karts.some((o) => o !== kart && !o.finished &&
    o.progress > kart.progress && o.progress - kart.progress < 520);
  const behind = karts.some((o) => o !== kart && !o.finished &&
    kart.progress > o.progress && kart.progress - o.progress < 420);
  switch (kart.item) {
    case 'chili': return curvatureAhead(kart.sample, 22) < 0.35;
    case 'coconut': return ahead && Math.random() < 0.8;
    case 'peel': return behind || Math.random() < 0.35;
    case 'shield': return true;
    case 'monsoon': return kart.place >= 5;
    default: return false;
  }
}
