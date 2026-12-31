// Shot physics for Button Kings: a delivered stone slides down the sheet,
// curls harder as it slows, loses speed to pebble friction, and trades
// momentum granite-on-granite when it meets another stone. Sweeping in front
// of the stone warms the ice: friction drops and the curl straightens, so a
// swept stone travels farther and holds its line.
//
// World coordinates are metres on the sheet. x runs from the hack (delivery
// end, negative) toward the house; the tee (button centre) is x = 0. y is
// sideways, positive toward the bottom of the screen. This module is pure:
// no DOM, no network, no clock. The match engine, the AI skip and the
// headless playtests all drive the same code the browser game renders.

export const SHEET = {
  releaseX: -11.0, // where the stone leaves the deliverer's hand
  hogLineX: -6.4, // a stone must fully cross this line to stay in play
  teeX: 0,
  backLineX: 1.83, // stones finishing past this line are removed
  halfWidth: 2.375, // sheet is 4.75 m wide
  houseRadius: 1.83, // the 12-foot ring
  stoneRadius: 0.145,
};

export const BASE_ICE = {
  friction: 0.085, // m/s^2 of pebble drag on keen championship ice
  curl: 0.009, // lateral acceleration scale from the stone's rotation
  name: 'Keen',
  note: 'fast, honest curl',
};

// Ice moods rotate between ends so weight learned in one end must be
// re-read in the next, exactly like a real sheet changing under the lights.
export const ICE_MOODS = [
  { friction: 0.085, curl: 0.009, name: 'Keen', note: 'fast, honest curl' },
  { friction: 0.094, curl: 0.0125, name: 'Heavy', note: 'slow, late curl' },
  { friction: 0.078, curl: 0.0085, name: 'Slick', note: 'greasy fast sheet' },
  { friction: 0.09, curl: 0.0145, name: 'Frosty', note: 'big finish curl' },
  { friction: 0.082, curl: 0.0098, name: 'Polished', note: 'worn middle path' },
];

export function speedForDistance(distance, ice = BASE_ICE) {
  return Math.sqrt(2 * ice.friction * Math.max(0, distance));
}

export function stoppingDistance(speed, ice = BASE_ICE) {
  return (speed * speed) / (2 * ice.friction);
}

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team, // 'red' | 'yellow'
    x, y,
    vx: 0, vy: 0,
    spin: 0, // +1 curls toward +y, -1 toward -y, 0 is a dead handle
    angle: 0, // handle orientation, for rendering rotation
    inPlay: true,
    moving: false,
    delivered: false,
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y);
}

export function isInHouse(stone) {
  return stone.inPlay && distanceToButton(stone) <= SHEET.houseRadius + SHEET.stoneRadius;
}

export function isGuard(stone) {
  // A guard sits between the hog line and the house, protecting stones
  // behind it. Guards get free-guard protection early in an end.
  return (
    stone.inPlay &&
    stone.x > SHEET.hogLineX &&
    stone.x < SHEET.teeX &&
    !isInHouse(stone)
  );
}

const SWEEP_FRICTION_FACTOR = 0.85;
const SWEEP_CURL_FACTOR = 0.6;
const RESTITUTION = 0.93; // granite is lively; a hit stone keeps most speed
const STOP_SPEED = 0.018;

// Advance every moving stone by dt seconds. `sweeping` applies to the stone
// named by `sweptStoneId` (the one the sweepers are working on). Returns the
// collision events that happened during this step so the caller can play
// sound, shake the crowd meter and write commentary.
export function stepPhysics(stones, dt, ice, sweeping, sweptStoneId) {
  const events = [];
  for (const stone of stones) {
    if (!stone.inPlay || !stone.moving) continue;
    const speed = stoneSpeed(stone);
    if (speed <= STOP_SPEED) {
      stone.vx = 0; stone.vy = 0; stone.moving = false;
      continue;
    }
    const swept = sweeping && stone.id === sweptStoneId;
    const friction = ice.friction * (swept ? SWEEP_FRICTION_FACTOR : 1);
    // Curl grows as the stone slows: the rotating running band grips more
    // when forward speed fades, which is why draws bend late.
    const curlAccel = Math.min(
      0.085,
      (Math.abs(stone.spin) * ice.curl * (swept ? SWEEP_CURL_FACTOR : 1)) /
        Math.max(speed, 0.24),
    );
    const ux = stone.vx / speed;
    const uy = stone.vy / speed;
    // Perpendicular to travel, on the side the spin curls toward.
    const px = -uy * Math.sign(stone.spin || 1);
    const py = ux * Math.sign(stone.spin || 1);
    stone.vx += (px * curlAccel - ux * friction) * dt;
    stone.vy += (py * curlAccel - uy * friction) * dt;
    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    stone.angle += stone.spin * dt * 0.9;
    if (stoneSpeed(stone) <= STOP_SPEED) {
      stone.vx = 0; stone.vy = 0; stone.moving = false;
    }
  }

  // Granite-on-granite: equal masses, near-elastic, with a whisper of
  // tangential drag so a thin hit still sheds a little speed sideways.
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.inPlay || !a.moving) continue;
    for (let j = 0; j < stones.length; j++) {
      if (j === i) continue;
      const b = stones[j];
      if (!b.inPlay) continue;
      if (b.moving && j < i) continue; // pair already handled this step
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = SHEET.stoneRadius * 2;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDist * minDist || distSq === 0) continue;
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      // Separate the overlap first so stones never fuse together.
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const relNormal = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relNormal >= 0) continue; // already parting
      const impulse = (-(1 + RESTITUTION) * relNormal) / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      // A struck stone picks up a hint of the hitter's rotation.
      b.spin = clamp(b.spin + a.spin * 0.25, -1, 1);
      a.spin = clamp(a.spin * 0.7, -1, 1);
      a.moving = stoneSpeed(a) > STOP_SPEED;
      b.moving = stoneSpeed(b) > STOP_SPEED;
      events.push({
        type: 'collision',
        hitterId: a.moving || Math.abs(relNormal) > 0 ? a.id : b.id,
        hitId: b.id,
        otherId: a.id,
        impact: Math.abs(relNormal),
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
      });
    }
  }

  // Stones that leave the sheet are out of play immediately.
  for (const stone of stones) {
    if (!stone.inPlay) continue;
    if (
      stone.x > SHEET.backLineX + SHEET.stoneRadius ||
      Math.abs(stone.y) > SHEET.halfWidth ||
      stone.x < SHEET.releaseX - 1.5
    ) {
      stone.inPlay = false;
      stone.moving = false;
      stone.vx = 0; stone.vy = 0;
      events.push({ type: 'out-of-play', stoneId: stone.id, team: stone.team, x: stone.x, y: stone.y });
    }
  }
  return events;
}

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

// Simulate one delivered shot to rest on a cloned stone list. The caller's
// stones are never touched, which is what lets the AI skip trial dozens of
// candidate shots and lets the aiming display draw a predicted path.
// sweepPolicy(timeSeconds, thrownStone) decides sweeping moment by moment;
// onFrame(timeSeconds, stones, sweeping) can record a trail for rendering.
export function simulateShot(stones, shot, ice, options = {}) {
  const sim = cloneStones(stones);
  const thrown = makeStone(shot.team, SHEET.releaseX, shot.releaseY ?? 0);
  thrown.vx = Math.cos(shot.angle) * shot.speed;
  thrown.vy = Math.sin(shot.angle) * shot.speed;
  thrown.spin = shot.spin;
  thrown.moving = true;
  thrown.delivered = true;
  sim.push(thrown);

  const dt = options.dt ?? 1 / 180;
  const sweepPolicy = options.sweepPolicy ?? (() => false);
  const trail = [];
  const events = [];
  let time = 0;
  let sweptDistance = 0;
  let lastX = thrown.x;
  let lastY = thrown.y;
  while (sim.some((s) => s.inPlay && s.moving) && time < 40) {
    const sweeping = thrown.inPlay && thrown.moving && sweepPolicy(time, thrown);
    events.push(...stepPhysics(sim, dt, ice, sweeping, thrown.id));
    time += dt;
    if (sweeping) sweptDistance += Math.hypot(thrown.x - lastX, thrown.y - lastY);
    lastX = thrown.x; lastY = thrown.y;
    if (options.recordTrail && Math.round(time / dt) % 4 === 0) {
      trail.push({ x: thrown.x, y: thrown.y, sweeping, speed: stoneSpeed(thrown) });
    }
    if (options.onFrame) options.onFrame(time, sim, sweeping);
  }
  return { stones: sim, thrown, trail, events, duration: time, sweptDistance };
}
