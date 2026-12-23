// Coconut Coast Circuit: a closed spline track with a bamboo shortcut.
// The centreline is sampled once; every kart asks this module where the
// road is, how far along it sits, and what surface is under its wheels.

export const WORLD = { w: 2600, h: 1900 };
export const ROAD_HALF = 86;

// Control points of the racing loop (world units). The start/finish straight
// runs along the bottom; a hairpin in the north-west hides the shortcut.
const CONTROL = [
  [520, 1580], [1050, 1620], [1620, 1560], [2080, 1420], [2280, 1080],
  [2140, 720], [1780, 560], [1760, 300], [1420, 190], [1080, 330],
  [760, 250], [470, 420], [560, 760], [380, 1050], [420, 1360],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export const SAMPLES = [];
{
  const per = 48;
  for (let i = 0; i < CONTROL.length; i++) {
    const p0 = CONTROL[(i - 1 + CONTROL.length) % CONTROL.length];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % CONTROL.length];
    const p3 = CONTROL[(i + 2) % CONTROL.length];
    for (let j = 0; j < per; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / per);
      SAMPLES.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0, dist: 0 });
    }
  }
  let total = 0;
  for (let i = 0; i < SAMPLES.length; i++) {
    const a = SAMPLES[i], b = SAMPLES[(i + 1) % SAMPLES.length];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    a.tx = dx / len; a.ty = dy / len; a.nx = -a.ty; a.ny = a.tx;
    a.dist = total; total += len;
  }
  SAMPLES.totalLength = total;
}
export const TRACK_LENGTH = SAMPLES.totalLength;
export const N = SAMPLES.length;
// Start/finish sits on the long bottom straight, so the grid lines up
// in two clean columns with the grandstand behind it.
export const START_INDEX = 54;

// The bamboo shortcut: a dirt chord cutting the north-west hairpin.
// Riding it is legal, a little slower than tarmac, and skips real distance.
export const SHORTCUT = { ax: 620, ay: 690, bx: 500, by: 470, half: 46 };

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

// Nearest centreline sample near a hint index (karts move smoothly, so a
// local window search is both fast and immune to the track folding near
// itself). Falls back to a full scan when the kart teleports to the grid.
export function nearestSample(x, y, hint = -1) {
  let best = 0, bestD = Infinity;
  const scan = (i) => {
    const s = SAMPLES[((i % N) + N) % N];
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bestD) { bestD = d; best = ((i % N) + N) % N; }
  };
  if (hint < 0) { for (let i = 0; i < N; i += 2) scan(i); for (let i = -3; i <= 3; i++) scan(best + i); }
  else { for (let i = -40; i <= 70; i++) scan(hint + i); }
  return { index: best, dist: Math.sqrt(bestD), sample: SAMPLES[best] };
}

export function surfaceAt(x, y, near) {
  if (near.dist <= ROAD_HALF) return 'road';
  if (distToSegment(x, y, SHORTCUT.ax, SHORTCUT.ay, SHORTCUT.bx, SHORTCUT.by) <= SHORTCUT.half) return 'dirt';
  return 'grass';
}

export function pointAt(indexFloat, lane = 0) {
  const i = ((Math.floor(indexFloat) % N) + N) % N;
  const f = indexFloat - Math.floor(indexFloat);
  const a = SAMPLES[i], b = SAMPLES[(i + 1) % N];
  return {
    x: a.x + (b.x - a.x) * f + a.nx * lane,
    y: a.y + (b.y - a.y) * f + a.ny * lane,
    angle: Math.atan2(a.ty, a.tx),
  };
}

// Item boxes and boost pads sit at fixed centreline fractions, in lanes.
export const ITEM_BOX_SPOTS = [];
for (const frac of [0.10, 0.30, 0.52, 0.74, 0.92]) {
  for (const lane of [-48, 0, 48]) ITEM_BOX_SPOTS.push({ at: START_INDEX + frac * N, lane });
}
ITEM_BOX_SPOTS.push({ at: -1, lane: 0, x: 560, y: 580 }); // shortcut reward
export const BOOST_PADS = [0.20, 0.44, 0.66, 0.86].map((frac) => ({ at: START_INDEX + frac * N, lane: frac % 0.4 < 0.2 ? -34 : 34 }));

// Deterministic decoration so every load (and screenshot) looks the same.
function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const DECOR = [];
{
  const rnd = mulberry(20261223);
  let tries = 0;
  while (DECOR.length < 240 && tries++ < 4000) {
    const x = 60 + rnd() * (WORLD.w - 120), y = 60 + rnd() * (WORLD.h - 120);
    const near = nearestSample(x, y);
    if (near.dist < ROAD_HALF + 55) continue;
    if (distToSegment(x, y, SHORTCUT.ax, SHORTCUT.ay, SHORTCUT.bx, SHORTCUT.by) < 80) continue;
    const kind = rnd();
    DECOR.push({ x, y, r: 16 + rnd() * 26, kind: kind < 0.62 ? 'palm' : kind < 0.82 ? 'tree' : kind < 0.93 ? 'rock' : 'flowers', hue: rnd() });
  }
}

// Paint the whole circuit once onto an offscreen canvas; the race then
// blits the visible slice each frame, which keeps 60 fps easy.
export function paintTrack() {
  const c = document.createElement('canvas');
  c.width = WORLD.w; c.height = WORLD.h;
  const g = c.getContext('2d');

  const grass = g.createLinearGradient(0, 0, WORLD.w, WORLD.h);
  grass.addColorStop(0, '#3f9e57'); grass.addColorStop(0.55, '#2e8547'); grass.addColorStop(1, '#27753d');
  g.fillStyle = grass; g.fillRect(0, 0, WORLD.w, WORLD.h);
  // Mown stripes
  g.save(); g.globalAlpha = 0.08; g.fillStyle = '#ffffff';
  for (let x = -WORLD.h; x < WORLD.w; x += 180) {
    g.beginPath(); g.moveTo(x, WORLD.h); g.lineTo(x + 90, WORLD.h);
    g.lineTo(x + 90 + WORLD.h * 0.4, 0); g.lineTo(x + WORLD.h * 0.4, 0); g.closePath(); g.fill();
  }
  g.restore();
  // A pond in the infield and sand at its shore
  g.fillStyle = '#e8d28a'; blob(g, 1320, 980, 330, 210);
  g.fillStyle = '#35a7c9'; blob(g, 1320, 980, 290, 175);
  g.fillStyle = 'rgba(255,255,255,.35)'; blob(g, 1220, 920, 130, 55);

  // Dirt shortcut under the road edges
  g.strokeStyle = '#b98a52'; g.lineWidth = SHORTCUT.half * 2; g.lineCap = 'round';
  g.beginPath(); g.moveTo(SHORTCUT.ax, SHORTCUT.ay); g.lineTo(SHORTCUT.bx, SHORTCUT.by); g.stroke();
  g.strokeStyle = 'rgba(90,60,30,.35)'; g.lineWidth = 6; g.setLineDash([26, 30]);
  g.beginPath(); g.moveTo(SHORTCUT.ax, SHORTCUT.ay); g.lineTo(SHORTCUT.bx, SHORTCUT.by); g.stroke();
  g.setLineDash([]);

  // Kerbs: alternate red/white segments just outside the tarmac
  for (let i = 0; i < N; i += 4) {
    const a = SAMPLES[i], b = SAMPLES[(i + 4) % N];
    g.strokeStyle = (i / 4) % 2 ? '#f5f0e6' : '#d93b3b';
    g.lineWidth = ROAD_HALF * 2 + 26; g.lineCap = 'butt';
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
  }
  // Tarmac
  g.strokeStyle = '#4a4f57'; g.lineWidth = ROAD_HALF * 2; g.lineJoin = 'round';
  pathCentreline(g); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = ROAD_HALF * 2 - 30;
  pathCentreline(g); g.stroke();
  // Edge lines + dashed centre line
  for (const side of [-1, 1]) {
    g.strokeStyle = '#f8f4e8'; g.lineWidth = 5; g.beginPath();
    for (let i = 0; i <= N; i++) {
      const s = SAMPLES[i % N];
      const x = s.x + s.nx * side * (ROAD_HALF - 7), y = s.y + s.ny * side * (ROAD_HALF - 7);
      i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.stroke();
  }
  g.strokeStyle = 'rgba(255,214,90,.85)'; g.lineWidth = 6; g.setLineDash([34, 42]);
  pathCentreline(g); g.stroke(); g.setLineDash([]);

  paintStartLine(g);
  paintBoostPads(g);
  paintGrandstand(g);
  for (const d of DECOR) paintDecor(g, d);
  return c;
}

function blob(g, x, y, rx, ry) {
  g.beginPath(); g.ellipse(x, y, rx, ry, -0.25, 0, Math.PI * 2); g.fill();
}
function pathCentreline(g) {
  g.beginPath();
  for (let i = 0; i <= N; i++) {
    const s = SAMPLES[i % N];
    i === 0 ? g.moveTo(s.x, s.y) : g.lineTo(s.x, s.y);
  }
  g.closePath();
}
function paintStartLine(g) {
  const s = SAMPLES[START_INDEX];
  g.save(); g.translate(s.x, s.y); g.rotate(Math.atan2(s.ty, s.tx));
  const cell = 17;
  for (let row = 0; row < 2; row++) for (let col = 0; col < 10; col++) {
    g.fillStyle = (row + col) % 2 ? '#16181c' : '#f8f4e8';
    g.fillRect(row * cell - cell, -ROAD_HALF + col * cell + 1, cell, cell);
  }
  g.restore();
  // Start gantry posts + banner
  g.save(); g.translate(s.x, s.y); g.rotate(Math.atan2(s.ty, s.tx));
  g.fillStyle = '#7a4a21';
  g.fillRect(-8, -ROAD_HALF - 34, 14, 34); g.fillRect(-8, ROAD_HALF, 14, 34);
  g.fillStyle = '#14532d'; g.fillRect(-10, -ROAD_HALF - 40, 18, ROAD_HALF * 2 + 80);
  g.fillStyle = '#ffd65a'; g.font = 'bold 30px Trebuchet MS, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.rotate(Math.PI / 2); g.fillText('RIMBA KART GP', 0, 0); g.restore();
  g.restore();
}
function paintBoostPads(g) {
  for (const pad of BOOST_PADS) {
    const p = pointAt(pad.at, pad.lane);
    g.save(); g.translate(p.x, p.y); g.rotate(p.angle);
    g.fillStyle = '#ffb703';
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(-26 + i * 22, -26); g.lineTo(-6 + i * 22, 0); g.lineTo(-26 + i * 22, 26);
      g.lineTo(-14 + i * 22, 0); g.closePath(); g.fill();
    }
    g.restore();
  }
}
function paintGrandstand(g) {
  const x = 980, y = 1760;
  g.fillStyle = '#8d5a2b'; g.fillRect(x, y, 560, 92);
  const cols = ['#e63946', '#f4c542', '#2a9d8f', '#4361ee', '#f8f4e8', '#ef476f'];
  for (let r = 0; r < 4; r++) for (let i = 0; i < 46; i++) {
    g.fillStyle = cols[(i * 7 + r * 3) % cols.length];
    g.beginPath(); g.arc(x + 16 + i * 12, y + 18 + r * 19, 5, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#14532d'; g.fillRect(x - 8, y - 26, 576, 24);
  g.fillStyle = '#ffd65a'; g.font = 'bold 19px Trebuchet MS, sans-serif'; g.textAlign = 'center';
  g.fillText('COCONUT COAST CIRCUIT', x + 280, y - 8);
}
function paintDecor(g, d) {
  g.save(); g.translate(d.x, d.y);
  g.fillStyle = 'rgba(0,0,0,.18)';
  g.beginPath(); g.ellipse(6, 8, d.r, d.r * 0.55, 0, 0, Math.PI * 2); g.fill();
  if (d.kind === 'palm') {
    g.strokeStyle = '#8d5a2b'; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, 10); g.quadraticCurveTo(6, -d.r * 0.5, 12, -d.r); g.stroke();
    g.strokeStyle = '#1e7a3c'; g.lineWidth = 6;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + d.hue;
      g.beginPath(); g.moveTo(12, -d.r);
      g.quadraticCurveTo(12 + Math.cos(a) * d.r * 0.8, -d.r + Math.sin(a) * d.r * 0.5 - 8,
        12 + Math.cos(a) * d.r * 1.25, -d.r + Math.sin(a) * d.r * 0.75 + 10);
      g.stroke();
    }
    g.fillStyle = '#6b4423';
    g.beginPath(); g.arc(8, -d.r + 4, 6, 0, Math.PI * 2); g.arc(17, -d.r + 5, 6, 0, Math.PI * 2); g.fill();
  } else if (d.kind === 'tree') {
    g.fillStyle = '#7a4a21'; g.fillRect(-4, -4, 8, 18);
    g.fillStyle = d.hue < 0.5 ? '#1e7a3c' : '#2a9d4f';
    for (const [ox, oy, r] of [[0, -d.r * 0.7, d.r * 0.85], [-d.r * 0.55, -d.r * 0.3, d.r * 0.6], [d.r * 0.55, -d.r * 0.3, d.r * 0.6]]) {
      g.beginPath(); g.arc(ox, oy, r, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,.16)';
    g.beginPath(); g.arc(-d.r * 0.3, -d.r * 0.95, d.r * 0.4, 0, Math.PI * 2); g.fill();
  } else if (d.kind === 'rock') {
    g.fillStyle = '#8a8f98';
    g.beginPath();
    g.moveTo(-d.r, d.r * 0.5); g.lineTo(-d.r * 0.4, -d.r * 0.7); g.lineTo(d.r * 0.5, -d.r * 0.45);
    g.lineTo(d.r, d.r * 0.5); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.25)';
    g.beginPath(); g.moveTo(-d.r * 0.4, -d.r * 0.7); g.lineTo(d.r * 0.5, -d.r * 0.45); g.lineTo(0, d.r * 0.2); g.closePath(); g.fill();
  } else {
    const cols = ['#ef476f', '#ffd166', '#f8f4e8', '#c77dff'];
    for (let i = 0; i < 9; i++) {
      g.fillStyle = cols[i % cols.length];
      g.beginPath(); g.arc(Math.cos(i * 2.4) * d.r * 0.7, Math.sin(i * 2.4) * d.r * 0.45, 4.5, 0, Math.PI * 2); g.fill();
    }
  }
  g.restore();
}
