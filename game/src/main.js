// Rimba Kart GP — race director. Owns the state machine (title → countdown
// → racing → finish), lap and place bookkeeping, item pickups, boost pads,
// camera work and the fixed-step update loop.

import { paintTrack, BOOST_PADS, pointAt, TRACK_LENGTH, WORLD } from './track.js';
import { makeKart, driveKart, bumpKarts, RACERS } from './karts.js';
import { makeItemBoxes, rollItem, useItem, updateHazards, ITEM_INFO } from './items.js';
import { aiInput, aiWantsItem } from './ai.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import {
  VIEW, Particles, drawWorld, drawHud, drawTitle, drawCountdown,
  drawFinish, drawPause, BUTTONS,
} from './render.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const input = new Input(canvas);
const sound = new SoundBank();
const trackCanvas = paintTrack();
const particles = new Particles();

const race = {
  state: 'title', // title | countdown | racing | paused | finished
  laps: 3, demo: false, time: 0, countdown: 0, lastCount: 4,
  karts: [], boxes: [], hazards: [], standings: [],
  camera: { x: 900, y: 1500 }, message: '', messageUntil: 0, messageColor: '#ffd65a',
  monsoonFx: 0, playerProgress: 0, finishAt: 0,
};

function shuffledGrid() {
  // Player starts mid-pack; rivals shuffle around them every race.
  const rivals = RACERS.map((_, i) => i).filter((i) => i !== 0);
  for (let i = rivals.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rivals[i], rivals[j]] = [rivals[j], rivals[i]];
  }
  const order = [...rivals.slice(0, 3), 0, ...rivals.slice(3)];
  return order.map((racerIdx, slot) => makeKart(racerIdx, slot))
    .sort((a, b) => a.id - b.id);
}

function resetRace(demo) {
  race.demo = demo;
  race.karts = shuffledGrid();
  race.boxes = makeItemBoxes();
  race.hazards = [];
  race.standings = [];
  race.time = 0; race.monsoonFx = 0; race.message = '';
  race.countdown = 3.6; race.lastCount = 4;
  race.rocketArmed = true; // holding throttle as GO lands earns a rocket start
  race.state = 'countdown';
  const p = race.karts[0];
  race.camera.x = p.x; race.camera.y = p.y;
  updatePlaces();
}

function say(message, color = '#ffd65a', seconds = 2.2) {
  race.message = message;
  race.messageColor = color;
  race.messageUntil = performance.now() / 1000 + seconds;
}

function updatePlaces() {
  const sorted = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((k, i) => { k.place = i + 1; });
  race.standings = sorted;
  race.playerProgress = race.karts[0].progress;
}

function handleEvents(events) {
  for (const ev of events) {
    const k = ev.kart;
    if (ev.type === 'boost') {
      particles.burst(k.x, k.y, '#ffb703', 18, 220);
      if (k.isPlayer) sound.boost();
    } else if (ev.type === 'shield') {
      particles.burst(k.x, k.y, '#78e6ff', 14, 150);
      if (k.isPlayer) sound.blocked();
    } else if (ev.type === 'throw' || ev.type === 'drop') {
      if (k.isPlayer) sound.throwItem();
    } else if (ev.type === 'monsoon') {
      race.monsoonFx = 3.2;
      say('🌧 MONSOON! Rivals slowed!', '#9fd8ff');
      sound.noise(1.1, 0.2, 700);
    } else if (ev.type === 'blocked') {
      particles.burst(k.x, k.y, '#78e6ff', 16, 200);
      if (k.isPlayer) { say('🛡 Shield blocked it!', '#78e6ff'); sound.blocked(); }
    } else if (ev.type === 'hit') {
      particles.burst(k.x, k.y, '#ffd65a', 20, 240);
      if (k.isPlayer) { say('💥 SPUN OUT!', '#ff5964'); sound.hit(); }
      else if (ev.by === 0) { say(`🥥 You spun ${k.name}!`, '#7bf1a8'); sound.hit(); }
    }
  }
}

function updateKart(k, dt) {
  let ctrl;
  if (k.finished) {
    ctrl = aiInput(k, race, dt); // victory lap at cruising pace
    ctrl.throttle = Math.abs(k.speed || 0) < 220 ? 0.7 : 0;
  } else if (k.isPlayer && !race.demo) {
    ctrl = input.drive();
  } else {
    ctrl = aiInput(k, race, dt);
  }
  const surface = driveKart(k, ctrl, dt, race.time);

  // Exhaust, drift smoke and off-road dust tell the speed story.
  const backX = k.x - Math.cos(k.angle) * 30, backY = k.y - Math.sin(k.angle) * 30;
  if (k.boost > 0) {
    particles.spawn(backX, backY, -Math.cos(k.angle) * 260, -Math.sin(k.angle) * 260,
      0.32, 7 + Math.random() * 5, Math.random() < 0.5 ? '#ffb703' : '#ff7b00', 1);
  } else if (k.drifting && Math.abs(k.speed) > 140) {
    particles.spawn(backX, backY, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60,
      0.55, 6 + Math.random() * 5, k.driftCharge > 0.7 ? '#ffb703' : 'rgba(240,240,240,.9)', 2.5);
  } else if (surface === 'grass' && Math.abs(k.speed) > 120) {
    particles.spawn(backX, backY, (Math.random() - 0.5) * 90, (Math.random() - 0.5) * 90,
      0.5, 5 + Math.random() * 4, '#7fae4c', 2.5);
  }

  // Boost pads
  if (!k.finished) {
    for (const pad of BOOST_PADS) {
      const p = pointAt(pad.at, pad.lane);
      if (Math.hypot(k.x - p.x, k.y - p.y) < 52 && Math.abs(k.speed) > 60) {
        if (k.boost < 0.55) {
          k.boost = 0.85;
          if (k.isPlayer) sound.boost();
          particles.burst(k.x, k.y, '#ffd65a', 10, 170);
        }
      }
    }
  }

  // Item boxes: touch one empty-handed and the roulette starts.
  if (!k.item && k.itemRoll <= 0 && !k.finished) {
    for (const box of race.boxes) {
      if (box.taken > 0) continue;
      if (Math.hypot(k.x - box.x, k.y - box.y) < 40) {
        box.taken = 6;
        k.itemRoll = 0.9;
        particles.burst(box.x, box.y, '#ffe66d', 14, 180);
        if (k.isPlayer) sound.pickup();
        break;
      }
    }
  }
  if (k.itemRoll > 0) {
    k.itemRoll -= dt;
    if (k.itemRoll <= 0) {
      k.item = rollItem(k.place, race.karts.length);
      if (k.isPlayer) say(`${ITEM_INFO[k.item].icon} ${ITEM_INFO[k.item].label}!`, '#ffe66d', 1.5);
    }
  }

  // Lap bookkeeping from unwrapped progress.
  const lapNow = Math.floor(k.progress / TRACK_LENGTH) + 1;
  if (!k.finished && lapNow > k.lap) {
    const lapTime = race.time - k.lapStart;
    if (k.lap >= 1 && lapTime > 5) k.bestLap = Math.min(k.bestLap, lapTime);
    k.lapStart = race.time;
    k.lap = lapNow;
    if (lapNow > race.laps) {
      k.finished = true;
      k.finishTime = race.time;
      if (k.isPlayer) finishRace();
      else if (race.state === 'finished') { /* standings keep filling in */ }
    } else if (k.isPlayer) {
      say(lapNow === race.laps ? '🏁 FINAL LAP!' : `LAP ${lapNow}/${race.laps}`, '#7bf1a8');
      sound.lap();
    }
  }
}

function finishRace() {
  race.state = 'finished';
  race.finishAt = race.time;
  updatePlaces();
  const p = race.karts[0];
  if (p.place === 1) {
    sound.fanfare();
    for (let i = 0; i < 5; i++) {
      particles.burst(p.x + (Math.random() - 0.5) * 300, p.y + (Math.random() - 0.5) * 200,
        ['#ffd65a', '#ef476f', '#2a9d8f', '#4361ee'][i % 4], 26, 260);
    }
  } else {
    sound.lap();
  }
}

function stepRace(dt) {
  race.time += dt;
  if (race.monsoonFx > 0) race.monsoonFx -= dt;
  const events = [];

  // Player item use: Space, E, or a mouse click while racing.
  const player = race.karts[0];
  if (!race.demo && race.state === 'racing' &&
      (input.justPressed(' ', 'e') || input.mouse.clicked)) {
    useItem(player, race.karts, race.hazards, events);
  }
  for (const k of race.karts) {
    if ((!k.isPlayer || race.demo) && !k.finished && aiWantsItem(k, race.karts, dt)) {
      useItem(k, race.karts, race.hazards, events);
    }
  }
  for (const box of race.boxes) if (box.taken > 0) box.taken -= dt;
  for (const k of race.karts) updateKart(k, dt);
  bumpKarts(race.karts);
  race.hazards = updateHazards(race.hazards, race.karts, dt, events);
  handleEvents(events);
  updatePlaces();

  // Camera: follow with lookahead toward the kart's nose, clamped to world.
  const focus = player;
  const tx = focus.x + Math.cos(focus.angle) * 90;
  const ty = focus.y + Math.sin(focus.angle) * 90;
  const ease = 1 - Math.exp(-4.2 * dt);
  race.camera.x += (tx - race.camera.x) * ease;
  race.camera.y += (ty - race.camera.y) * ease;
  race.camera.x = Math.max(VIEW.w / 2 - 120, Math.min(WORLD.w - VIEW.w / 2 + 120, race.camera.x));
  race.camera.y = Math.max(VIEW.h / 2 - 120, Math.min(WORLD.h - VIEW.h / 2 + 120, race.camera.y));
}

function inButton(b) {
  const m = input.mouse;
  return m.x >= b.x && m.x <= b.x + b.w && m.y >= b.y && m.y <= b.y + b.h;
}

function handleMenus() {
  if (input.justPressed('m')) { sound.muted = !sound.muted; }
  if (race.state === 'title') {
    if (input.justPressed('1')) race.laps = 1;
    if (input.justPressed('2')) race.laps = 3;
    if (input.justPressed('3')) race.laps = 5;
    if (input.justPressed('enter')) { sound.unlock(); sound.click(); resetRace(false); }
    else if (input.mouse.clicked && inButton(BUTTONS.start)) { sound.unlock(); sound.click(); resetRace(false); }
    else if (input.mouse.clicked && inButton(BUTTONS.demo)) { sound.unlock(); sound.click(); resetRace(true); }
    else if (input.mouse.clicked && inButton(BUTTONS.laps)) {
      sound.unlock(); sound.click();
      race.laps = race.laps === 1 ? 3 : race.laps === 3 ? 5 : 1;
    }
  } else if (race.state === 'racing' || race.state === 'countdown') {
    if (input.justPressed('p', 'escape') && !race.demo) race.state = 'paused';
    if (input.justPressed('r')) resetRace(race.demo);
    if (race.demo && input.justPressed('enter')) resetRace(false);
  } else if (race.state === 'paused') {
    if (input.justPressed('p', 'escape', 'enter')) race.state = 'racing';
    if (input.justPressed('r')) resetRace(false);
  } else if (race.state === 'finished') {
    if (input.justPressed('enter', 'r')) resetRace(false);
    else if (input.mouse.clicked && inButton(BUTTONS.again)) { sound.click(); resetRace(false); }
  }
}

// Attract mode behind the title: the grid sits ready on the start straight.
resetRace(false);
race.state = 'title';
race.camera.x = race.karts[0].x + 60;
race.camera.y = race.karts[0].y - 40;

let last = performance.now();
let accumulator = 0;
function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  let dt = Math.min(0.1, now - last / 1000);
  last = nowMs;
  handleMenus();

  if (race.state === 'countdown') {
    race.countdown -= dt;
    const n = Math.ceil(race.countdown);
    if (n !== race.lastCount && n >= 0) { race.lastCount = n; sound.countBeep(n === 0); }
    if (race.countdown <= -0.55) race.state = 'racing';
    // Karts may rev but not move until GO (countdown <= 0.15 shows GO!).
    // Feathering the throttle into the GO window earns a rocket start;
    // flooring it from the first beep just spins the wheels.
    if (race.countdown <= 0.15 && race.rocketArmed) {
      race.rocketArmed = false;
      const p = race.karts[0];
      if (!race.demo && input.down('arrowup', 'w')) {
        p.boost = 0.9;
        say('🚀 ROCKET START!', '#ffb703', 1.6);
        sound.boost();
        particles.burst(p.x, p.y, '#ffb703', 22, 240);
      }
      for (const k of race.karts) if (!k.isPlayer && Math.random() < 0.45) k.boost = 0.7;
    }
    if (race.countdown <= 0.15) stepRace(Math.min(dt, 1 / 30));
  } else if (race.state === 'racing' || race.state === 'finished') {
    accumulator += dt;
    const step = 1 / 120;
    let guard = 0;
    while (accumulator >= step && guard++ < 24) { stepRace(step); accumulator -= step; }
  }
  particles.update(dt);
  const player = race.karts[0];
  sound.setEngine(Math.min(1, Math.abs(player.speed || 0) / 430), player.boost > 0,
    race.state === 'racing' || race.state === 'countdown');
  sound.updateMusic(dt, race.state === 'racing');

  drawWorld(g, race, trackCanvas, particles, now);
  if (race.state === 'title') drawTitle(g, race, input.mouse, now);
  else {
    drawHud(g, race, now);
    if (race.state === 'countdown') drawCountdown(g, race);
    if (race.state === 'paused') drawPause(g);
    if (race.state === 'finished') drawFinish(g, race, input.mouse);
  }
  input.endFrame();
}
requestAnimationFrame(frame);
